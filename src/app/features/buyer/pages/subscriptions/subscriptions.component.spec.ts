import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/auth/auth.service';
import { Product } from '../../../../shared/models/product.model';
import { RecurringOrder, describeSchedule } from '../../../../shared/models/recurring-order.model';
import { RecurringOrderFormComponent } from '../../components/recurring-order-form/recurring-order-form.component';
import { CartService } from '../../services/cart.service';
import { CheckoutComponent } from '../checkout/checkout.component';
import { SubscriptionsComponent } from './subscriptions.component';

const base = environment.apiUrl;
const schedule = (overrides: Partial<RecurringOrder> = {}): RecurringOrder => ({
  id: 'ro-1',
  productId: 'p-1',
  productName: 'Cải thìa',
  saleUnit: 'KG',
  vendorDisplayName: 'Nông trại A',
  quantity: 10,
  referenceUnitPriceVnd: 20000,
  currentUnitPriceVnd: 22000,
  weekdays: [4, 1],
  intervalWeeks: 1,
  startDate: '2026-12-28',
  endDate: '2027-03-28',
  nextDeliveryDate: '2026-12-31',
  status: 'ACTIVE',
  rejectionReason: null,
  deliveryProvince: 'Đà Nẵng',
  issue: null,
  createdAt: '2026-12-26T00:00:00.000Z',
  occurrences: [{ id: 'occ-1', deliveryDate: '2026-12-28', status: 'AWAITING_BUYER', orderNumber: null, orderStatus: null }],
  ...overrides,
});

describe('Đơn định kỳ', () => {
  let http: HttpTestingController;
  const loadCart = vi.fn();

  const setup = (queryParams: Record<string, string> = {}) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } },
        {
          provide: AuthService,
          useValue: {
            currentUser: () => ({
              fullName: 'Người mua A',
              phone: '0901234567',
              buyerProfile: {
                headquartersAddress: '1 Lê Duẩn, Phường Hải Châu',
                province: 'Đà Nẵng',
                district: 'Hải Châu',
              },
            }),
            getMyProfile: () => of({
              fullName: 'Người mua A',
              phone: '0901234567',
              buyerProfile: {
                headquartersAddress: '1 Lê Duẩn, Phường Hải Châu',
                province: 'Đà Nẵng',
                district: 'Hải Châu',
              },
            }),
            isAuthenticated: () => false,
          },
        },
        { provide: CartService, useValue: { items: () => [], loadCart } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  };

  beforeEach(() => loadCart.mockClear());
  afterEach(() => http.verify());

  it('mô tả lịch theo thứ tự trong tuần', () => {
    setup();
    expect(describeSchedule({ weekdays: [4, 1], intervalWeeks: 1 })).toBe('Thứ 2, Thứ 5 hằng tuần');
    expect(describeSchedule({ weekdays: [7], intervalWeeks: 2 })).toBe('Chủ nhật mỗi 2 tuần');
  });

  it('hiện kỳ chờ xác nhận với giá đã đổi và chuyển báo giá sang checkout', async () => {
    const navigate = setup();
    const fixture = TestBed.createComponent(SubscriptionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/recurring-orders`).flush({ data: { items: [schedule()] } });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Chờ bạn xác nhận (1)');
    expect(text).toContain('Giao 28/12/2026');
    expect(text).toContain('khi lập lịch');

    fixture.componentInstance.confirmOccurrence('occ-1');
    http.expectOne({ method: 'POST', url: `${base}/recurring-orders/occurrences/occ-1/quote` }).flush({ data: { id: 'quote-1' } });
    expect(navigate).toHaveBeenCalledWith(['/buyer/checkout'], { queryParams: { quoteId: 'quote-1' } });
  });

  it('khóa nút xác nhận khi kỳ giao chưa đặt được', () => {
    setup();
    const fixture = TestBed.createComponent(SubscriptionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/recurring-orders`).flush({ data: { items: [schedule({ issue: 'Không đủ tồn kho' })] } });
    fixture.detectChanges();

    const confirm = [...fixture.nativeElement.querySelectorAll('button')].find((button) => button.textContent.includes('Xác nhận và thanh toán'));
    expect(confirm.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Không đủ tồn kho');
  });

  it('kiểm tra form trước khi gửi rồi tạo lịch', () => {
    setup();
    const fixture = TestBed.createComponent(RecurringOrderFormComponent);
    fixture.componentRef.setInput('product', { id: 'p-1', name: 'Cải thìa', unit: 'kg', saleUnit: 'KG', minOrderQty: 5, basePrice: 20000 } as Product);
    fixture.detectChanges();
    http.expectOne(`${base}/checkout/delivery-areas`).flush({
      data: [{ province: 'Đà Nẵng', wards: ['Hải Châu'] }],
    });
    const form = fixture.componentInstance;
    expect(form.address).toMatchObject({
      recipientName: 'Người mua A',
      recipientPhone: '0901234567',
      province: 'Đà Nẵng',
      district: 'Hải Châu',
      ward: 'Phường Hải Châu',
      addressLine: '1 Lê Duẩn',
    });

    form.quantity = 4;
    form.submit();
    expect(form.error()).toContain('Đặt tối thiểu 5');
    form.quantity = 10;
    form.submit();
    expect(form.error()).toContain('ngày giao trong tuần');
    form.toggleWeekday(1);
    form.address = { recipientName: '', recipientPhone: '', province: '', district: '', ward: '', addressLine: '' };
    form.submit();
    expect(form.error()).toContain('địa chỉ');

    Object.assign(form.address, {
      recipientName: 'Người mua A',
      recipientPhone: '0901234567',
      province: 'Đà Nẵng',
      district: 'Hải Châu',
      ward: 'Phường Hải Châu',
      addressLine: '1 Lê Duẩn',
    });
    form.submit();
    const request = http.expectOne({ method: 'POST', url: `${base}/recurring-orders` });
    expect(request.request.body).toMatchObject({ productId: 'p-1', quantity: 10, weekdays: [1], intervalWeeks: 1 });
    request.flush({ data: schedule({ status: 'PENDING_VENDOR' }) });
    expect(form.saving()).toBe(false);
  });

  it('checkout mở thẳng báo giá của kỳ, không tải giỏ hàng, và quay về trang định kỳ', () => {
    const navigate = setup({ quoteId: 'quote-1' });
    const checkout = TestBed.createComponent(CheckoutComponent).componentInstance;
    checkout.ngOnInit();
    http.expectOne(`${base}/checkout/quotes/quote-1`).flush({
      data: { id: 'quote-1', expiresAt: new Date(Date.now() + 600_000).toISOString(), isExpired: false, isConsumed: false, deliveryAddress: {}, totalVnd: 250000, vendorGroups: [], items: [] },
    });
    expect(checkout.currentStep()).toBe('quote_review');
    expect(loadCart).not.toHaveBeenCalled();
    http.expectOne(`${base}/buyer/checkout/payment-options`).flush({ data: { checkoutQuoteId: 'quote-1', vendorGroups: [] } });

    checkout.backToForm();
    expect(navigate).toHaveBeenCalledWith(['/buyer/subscriptions']);
    checkout.ngOnDestroy();
  });
});

import { ChangeDetectorRef, Component, OnInit, PLATFORM_ID, inject, input, output, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { CheckoutApiService } from '../../../../core/services/checkout-api.service';
import { RecurringOrderApiService } from '../../../../core/services/recurring-order-api.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { SaleUnit } from '../../../../shared/models/cart.model';
import { DeliveryAddress, DeliveryArea } from '../../../../shared/models/checkout.model';
import { User } from '../../../../core/models/user.model';
import { Product } from '../../../../shared/models/product.model';
import { RecurringOrder, WEEKDAYS } from '../../../../shared/models/recurring-order.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { quantityError } from '../../../trade/trade.models';
import { extractApiError } from '../../utils/debt-labels';

/** Ngày theo lịch Việt Nam sau hôm nay `days` ngày, dạng YYYY-MM-DD. */
const vietnamDate = (days: number) => new Date(Date.now() + 7 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

@Component({
  selector: 'app-recurring-order-form',
  standalone: true,
  imports: [FormsModule, PricePipe],
  templateUrl: './recurring-order-form.component.html',
  host: { class: 'block' },
})
export class RecurringOrderFormComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly api = inject(RecurringOrderApiService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly product = input.required<Product>();
  readonly created = output<RecurringOrder>();
  readonly cancelled = output<void>();

  readonly weekdayOptions = WEEKDAYS;
  readonly minStartDate = vietnamDate(1);
  readonly weekdays = signal<number[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly isAddressFromProfile = signal(false);
  readonly deliveryAreas = signal<DeliveryArea[]>([]);
  private cachedProfileAddress: DeliveryAddress | null = null;

  quantity = 0;
  intervalWeeks = 1;
  startDate = vietnamDate(1);
  endDate = vietnamDate(91);
  address: DeliveryAddress = {
    recipientName: this.auth.currentUser()?.fullName ?? '',
    recipientPhone: '',
    province: '',
    district: '',
    ward: '',
    addressLine: '',
    deliveryNote: '',
  };

  ngOnInit(): void {
    this.quantity = this.product().minOrderQty;
    if (!this.isBrowser) return;
    this.loadDeliveryAreas();
    this.prefillDeliveryAddressFromProfile();
  }

  get wardOptions(): string[] {
    return this.deliveryAreas().find((area) => area.province === this.address.province)?.wards ?? [];
  }

  get unlistedProvince(): string {
    return this.deliveryAreas().some((area) => area.province === this.address.province) ? '' : this.address.province;
  }

  get unlistedWard(): string {
    return this.wardOptions.includes(this.address.ward) ? '' : this.address.ward;
  }

  onProvinceSelected(): void {
    this.address.district = '';
    this.address.ward = '';
    this.onAddressFieldChange();
  }

  onAddressFieldChange(): void {
    this.isAddressFromProfile.set(false);
  }

  restoreProfileAddress(): void {
    if (!this.cachedProfileAddress) return;
    this.address = {
      ...this.cachedProfileAddress,
      deliveryNote: this.address.deliveryNote || '',
    };
    this.isAddressFromProfile.set(true);
  }

  private loadDeliveryAreas(): void {
    this.checkoutApi.listDeliveryAreas().subscribe({
      next: (areas) => this.deliveryAreas.set(areas),
      error: () => {
        // Giữ ô nhập tay nếu danh sách địa bàn không tải được.
      },
    });
  }

  private prefillDeliveryAddressFromProfile(): void {
    const cached = this.auth.currentUser();
    if (cached) this.applyUserToDeliveryAddress(cached);

    this.auth.getMyProfile().subscribe({
      next: (user) => {
        this.applyUserToDeliveryAddress(user);
        this.cdr.markForCheck();
      },
      error: () => {
        // Giữ dữ liệu cache hoặc để người dùng nhập tay.
      },
    });
  }

  private applyUserToDeliveryAddress(user: User): void {
    const { addressLine, ward } = this.splitWardFromAddress(user.buyerProfile?.headquartersAddress || '');
    const profileAddress: DeliveryAddress = {
      recipientName: user.fullName || '',
      recipientPhone: user.phone || '',
      province: user.buyerProfile?.province || '',
      district: user.buyerProfile?.district || '',
      ward,
      addressLine,
      deliveryNote: this.address.deliveryNote || '',
    };
    this.cachedProfileAddress = profileAddress;

    let applied = false;
    const setIfEmpty = (key: Exclude<keyof DeliveryAddress, 'deliveryNote'>, value: string) => {
      if (value && !this.address[key]?.trim()) {
        this.address[key] = value;
        applied = true;
      }
    };

    setIfEmpty('recipientName', profileAddress.recipientName);
    setIfEmpty('recipientPhone', profileAddress.recipientPhone);
    setIfEmpty('province', profileAddress.province);
    setIfEmpty('district', profileAddress.district || '');
    setIfEmpty('ward', profileAddress.ward);
    setIfEmpty('addressLine', profileAddress.addressLine);

    if (applied) {
      this.address = { ...this.address };
      this.isAddressFromProfile.set(true);
    }
  }

  private splitWardFromAddress(rawAddress: string): { addressLine: string; ward: string } {
    const parts = rawAddress
      .trim()
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const wardIndex = parts.findIndex((part) => /^(phường|xã|thị trấn|p\.|x\.)\s+/i.test(part));
    if (wardIndex < 0) return { addressLine: rawAddress.trim(), ward: '' };
    return {
      ward: parts[wardIndex],
      addressLine: parts.filter((_, index) => index !== wardIndex).join(', '),
    };
  }

  toggleWeekday(day: number): void {
    this.weekdays.update((days) => (days.includes(day) ? days.filter((item) => item !== day) : [...days, day]));
  }

  submit(): void {
    if (this.saving()) return;
    const problem = this.validate();
    this.error.set(problem);
    if (problem) return;

    this.saving.set(true);
    this.api
      .create({
        productId: this.product().id,
        quantity: this.quantity,
        weekdays: this.weekdays(),
        intervalWeeks: Number(this.intervalWeeks),
        startDate: this.startDate,
        endDate: this.endDate,
        deliveryAddress: this.address,
      })
      .subscribe({
        next: (schedule) => {
          this.saving.set(false);
          this.toast.success('Lịch đã được gửi tới nhà cung cấp để xác nhận.', 'Đã tạo lịch định kỳ');
          this.created.emit(schedule);
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(extractApiError(err, 'Không tạo được lịch định kỳ.').message);
        },
      });
  }

  private validate(): string | null {
    const product = this.product();
    const saleUnit = (product.saleUnit ?? 'KG').toUpperCase() as SaleUnit;
    const quantityProblem = quantityError(Number(this.quantity), saleUnit, product.minOrderQty);
    if (quantityProblem) return quantityProblem;
    if (this.weekdays().length === 0) return 'Chọn ít nhất một ngày giao trong tuần.';
    if (!this.startDate || this.startDate < this.minStartDate) return 'Ngày bắt đầu phải từ ngày mai trở đi.';
    if (!this.endDate || this.endDate < this.startDate) return 'Ngày kết thúc phải sau ngày bắt đầu.';
    const { recipientName, recipientPhone, province, ward, addressLine } = this.address;
    if ([recipientName, recipientPhone, province, ward, addressLine].some((value) => !value.trim())) {
      return 'Điền đầy đủ người nhận, số điện thoại và địa chỉ giao hàng.';
    }
    return null;
  }
}

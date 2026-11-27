import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { BuyerDataService } from '../../services/buyer-data.service';
import { CheckoutApiService } from '../../../../core/services/checkout-api.service';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { PaymentService } from '../../../../core/services/payment.service';
import { OrderService } from '../../services/order.service';
import { CheckoutQuote, DeliveryAddress } from '../../../../shared/models/checkout.model';
import {
  CheckoutPaymentOptionItem,
  CheckoutPaymentOptionsResponse,
  DebtPaymentMode,
} from '../../../../shared/models/debt.model';
import { BuyerOrder, CreateOrderPayload, ParentOrder, PaymentMethod, PaymentMethodId } from '../../../../shared/models/order.model';
import { NumberDotPipe, PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  PAYMENT_MODE_LABELS,
  createIdempotencyKey,
  describeBlockedReason,
  extractApiError,
} from '../../utils/debt-labels';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.scss',
})
export class CheckoutComponent implements OnInit, OnDestroy {
  readonly cartService = inject(CartService);
  private readonly buyerData = inject(BuyerDataService);
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly debtApi = inject(DebtApiService);
  readonly paymentService = inject(PaymentService);
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);
  private readonly notification = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly modeLabels = PAYMENT_MODE_LABELS;
  readonly describeReason = describeBlockedReason;

  paymentMethods = signal<PaymentMethod[]>([]);
  selectedMethod = signal<PaymentMethodId>('vietqr');

  // Step state: 'form' | 'quote_review' | 'success'
  currentStep = signal<'form' | 'quote_review' | 'success'>('form');

  deliveryAddress: DeliveryAddress = {
    recipientName: 'Nguyễn Minh Anh',
    recipientPhone: '0901234567',
    province: 'Hồ Chí Minh',
    district: 'Quận Bình Tân',
    ward: 'Phường Bình Trị Đông B',
    addressLine: '128 Đường số 7',
    deliveryNote: 'Giao trước 06:00 sáng tại cửa kho lạnh số 2.',
  };

  companyName = 'HTX Bách Hóa Xanh';

  invoiceRequested = signal<boolean>(true);
  invoiceProfile = {
    companyName: 'HTX Bách Hóa Xanh',
    taxCode: '0312345678',
    billingAddress: '128 Đường số 7, Phường Bình Trị Đông B, Quận Bình Tân, TP. Hồ Chí Minh',
    invoiceEmail: 'hoadon@bachhoaxanh.example',
  };

  // Module 4 Checkout Quotes
  quotes = signal<CheckoutQuote[]>([]);
  selectedQuoteIndex = signal<number>(0);
  isLoadingQuotes = signal<boolean>(false);
  isCreatingOrder = signal<boolean>(false);

  // 4-Mode Debt Checkout Options
  paymentOptions = signal<CheckoutPaymentOptionsResponse | null>(null);
  isLoadingOptions = signal<boolean>(false);
  optionsError = signal<string | null>(null);
  selectedPaymentMode = signal<DebtPaymentMode>('FULL_PAYMENT');
  selectedUpfrontPct = signal<number>(100);

  // Order creation conflict / error state (409 QUOTE_EXPIRED / SNAPSHOT_CHANGED / CREDIT_LIMIT_EXCEEDED / OVERDUE_DEBT)
  checkoutConflictError = signal<{ code?: string; message: string } | null>(null);
  private orderIdempotencyKey: string | null = null;

  readonly totalQuotesAmount = computed<number>(() => {
    return this.quotes().reduce((sum, q) => sum + q.totalVnd, 0);
  });

  readonly activeQuote = computed<CheckoutQuote | null>(() => {
    const list = this.quotes();
    const idx = this.selectedQuoteIndex();
    return list[idx] || list[0] || null;
  });

  readonly selectedModeOption = computed<CheckoutPaymentOptionItem | null>(() => {
    const opts = this.paymentOptions()?.options || [];
    return opts.find((o) => o.mode === this.selectedPaymentMode()) || opts[0] || null;
  });

  readonly canAdjustUpfront = computed<boolean>(() => {
    const opt = this.selectedModeOption();
    if (!opt || !opt.eligible) return false;
    return (
      (opt.mode === 'DEPOSIT_ON_RECEIPT' || opt.mode === 'PARTIAL_CREDIT') &&
      opt.maxUpfrontBps > opt.minUpfrontBps
    );
  });

  readonly selectedUpfrontBps = computed<number>(() => {
    const opt = this.selectedModeOption();
    if (!opt) return 10000;
    if (!this.canAdjustUpfront()) return opt.defaultUpfrontBps;
    const raw = Math.round(Number(this.selectedUpfrontPct()) * 100);
    return Math.min(opt.maxUpfrontBps, Math.max(opt.minUpfrontBps, raw));
  });

  createdOrder = signal<ParentOrder | BuyerOrder | null>(null);

  timeLeftSeconds = signal<number>(15 * 60);
  private timerInterval: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.buyerData.getPaymentMethods().subscribe((methods) => {
      this.paymentMethods.set(methods);
    });

    if (this.cartService.items().length === 0) {
      this.cartService.loadCart();
    } else if (this.cartService.selectedItemIds().size === 0) {
      this.cartService.selectValidItems();
    }
  }

  get formattedTimeLeft(): string {
    const mins = Math.floor(this.timeLeftSeconds() / 60);
    const secs = this.timeLeftSeconds() % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  onCreatePreview(): void {
    if (
      !this.deliveryAddress.recipientName.trim() ||
      !this.deliveryAddress.recipientPhone.trim() ||
      !this.deliveryAddress.addressLine.trim()
    ) {
      this.notification.warning('Vui lòng điền đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.', 'Thiếu thông tin');
      return;
    }

    const selectedIds = this.cartService.getSelectedCartItemIds();
    if (selectedIds.length === 0) {
      this.notification.warning(
        'Vui lòng chọn ít nhất 1 sản phẩm hợp lệ trong giỏ hàng để tạo báo giá.',
        'Chưa chọn sản phẩm',
      );
      return;
    }

    this.isLoadingQuotes.set(true);
    this.checkoutConflictError.set(null);

    this.checkoutApi
      .createPreview({
        deliveryAddress: this.deliveryAddress,
        cartItemIds: selectedIds,
      })
      .subscribe({
        next: (res) => {
          this.isLoadingQuotes.set(false);
          this.quotes.set(res.quotes);
          this.selectedQuoteIndex.set(0);

          if (res.quotes.length > 0) {
            const firstQuote = res.quotes[0];
            this.resetCountdownForQuote(firstQuote);
            this.currentStep.set('quote_review');
            this.orderIdempotencyKey = createIdempotencyKey('create-order');
            this.loadPaymentOptions(firstQuote.id);

            if (res.quotes.length > 1) {
              this.notification.info(
                'Đơn hàng chứa cả sản phẩm có sẵn (IN_STOCK) và đặt trước (PREORDER). Hệ thống đã tự động tách thành 2 báo giá độc lập.',
                'Tách báo giá hỗn hợp',
              );
            } else {
              this.notification.success(
                'Báo giá xem trước thanh toán đã được tạo thành công từ server.',
                'Đã tạo báo giá',
              );
            }
          } else {
            this.notification.error('Không tạo được báo giá thanh toán từ sản phẩm đã chọn.', 'Lỗi');
          }
        },
        error: (err) => {
          this.isLoadingQuotes.set(false);
          const parsed = extractApiError(err, 'Không thể tạo báo giá xem trước');
          this.notification.error(parsed.message, 'Lỗi báo giá');
        },
      });
  }

  selectQuote(idx: number): void {
    const list = this.quotes();
    if (idx < 0 || idx >= list.length) return;
    this.selectedQuoteIndex.set(idx);
    this.checkoutConflictError.set(null);
    this.orderIdempotencyKey = createIdempotencyKey('create-order');
    const quote = list[idx];
    this.resetCountdownForQuote(quote);
    this.loadPaymentOptions(quote.id);
  }

  private resetCountdownForQuote(quote: CheckoutQuote): void {
    const exp = new Date(quote.expiresAt).getTime();
    const remainingSecs = Math.max(0, Math.floor((exp - Date.now()) / 1000));
    this.timeLeftSeconds.set(remainingSecs > 0 ? remainingSecs : 15 * 60);
    this.startTimer();
  }

  loadPaymentOptions(quoteId: string): void {
    this.isLoadingOptions.set(true);
    this.optionsError.set(null);
    this.debtApi.getCheckoutPaymentOptions(quoteId).subscribe({
      next: (res) => {
        this.paymentOptions.set(res);
        this.isLoadingOptions.set(false);

        const eligibleCurrent = res.options.find(
          (o) => o.mode === this.selectedPaymentMode() && o.eligible,
        );
        const fallback = eligibleCurrent || res.options.find((o) => o.eligible) || res.options[0];
        if (fallback) {
          this.selectPaymentMode(fallback);
        }
      },
      error: (err) => {
        this.isLoadingOptions.set(false);
        const parsed = extractApiError(err, 'Không thể tải các phương thức thanh toán công nợ.');
        this.optionsError.set(parsed.message);
      },
    });
  }

  selectPaymentMode(option: CheckoutPaymentOptionItem): void {
    if (!option.eligible) return;
    this.selectedPaymentMode.set(option.mode);
    this.selectedUpfrontPct.set(option.defaultUpfrontBps / 100);
    this.checkoutConflictError.set(null);
  }

  onUpfrontPctChange(pct: number): void {
    const opt = this.selectedModeOption();
    if (!opt) return;
    const minPct = opt.minUpfrontBps / 100;
    const maxPct = opt.maxUpfrontBps / 100;
    const clamped = Math.min(maxPct, Math.max(minPct, Math.round(Number(pct) || minPct)));
    this.selectedUpfrontPct.set(clamped);
  }

  onProceedToPayment(): void {
    const quote = this.activeQuote();
    if (!quote) {
      this.notification.warning('Chưa có báo giá thanh toán hợp lệ.', 'Thông báo');
      return;
    }

    if (quote.isExpired || this.timeLeftSeconds() <= 0) {
      this.checkoutConflictError.set({
        code: 'QUOTE_EXPIRED',
        message: 'Báo giá thanh toán này đã hết hạn hiệu lực 15 phút. Vui lòng làm mới báo giá.',
      });
      return;
    }

    const opt = this.selectedModeOption();
    if (opt && !opt.eligible) {
      this.notification.warning('Hình thức thanh toán đã chọn hiện không khả dụng.', 'Không hợp lệ');
      return;
    }

    const payload: CreateOrderPayload = {
      checkoutQuoteId: quote.id,
      paymentMode: this.selectedPaymentMode(),
      upfrontBps: opt ? this.selectedUpfrontBps() : undefined,
      policyVersionId: opt?.policyVersionId ?? undefined,
    };

    this.isCreatingOrder.set(true);
    this.checkoutConflictError.set(null);
    const idempKey = this.orderIdempotencyKey || createIdempotencyKey('create-order');
    this.orderIdempotencyKey = idempKey;

    this.orderService.createOrder(payload, idempKey).subscribe({
      next: (order) => {
        this.createdOrder.set(order);
        this.cartService.loadCart();

        // 1. FULL_CREDIT (0 upfront) -> FINANCIAL_AUTHORIZED
        if (order.status === 'FINANCIAL_AUTHORIZED') {
          this.isCreatingOrder.set(false);
          this.notification.success(
            'Đơn hàng đã xác nhận điều kiện thanh toán công nợ',
            'Xác nhận công nợ',
          );
          this.router.navigate(['/buyer/orders']);
          return;
        }

        // 2. PREORDER waiting for vendor confirmation
        if (order.status === 'AWAITING_VENDOR_CONFIRMATION') {
          this.isCreatingOrder.set(false);
          this.notification.info(
            `Đơn đặt trước #${order.orderNumber} đã gửi tới các Nhà cung cấp để xác nhận nguồn hàng (thời hạn 24h).`,
            'Đơn đặt trước',
          );
          this.router.navigate(['/buyer/orders']);
          return;
        }

        // 3. PENDING_PAYMENT -> PayOS for requiredUpfrontTotalVnd
        this.notification.info(
          'Đang kết nối cổng thanh toán PayOS (VietQR)...',
          'Chuyển hướng',
        );

        this.paymentService.createPayosCheckout(order.id).subscribe({
          next: (res) => {
            this.isCreatingOrder.set(false);
            if (res && res.checkoutUrl && this.isBrowser) {
              window.location.href = res.checkoutUrl;
            } else {
              this.notification.error('Không nhận được link thanh toán từ PayOS.', 'Lỗi PayOS');
              this.router.navigate(['/buyer/orders']);
            }
          },
          error: (err) => {
            this.isCreatingOrder.set(false);
            const parsed = extractApiError(err, 'Lỗi kết nối PayOS');
            this.notification.error(parsed.message, 'Lỗi PayOS');
            this.router.navigate(['/buyer/orders']);
          },
        });
      },
      error: (err) => {
        this.isCreatingOrder.set(false);
        this.orderIdempotencyKey = createIdempotencyKey('create-order');
        const parsed = extractApiError(err, 'Không thể tạo đơn hàng.');
        if (
          parsed.status === 409 ||
          ['QUOTE_EXPIRED', 'SNAPSHOT_CHANGED', 'CREDIT_LIMIT_EXCEEDED', 'OVERDUE_DEBT', 'PLATFORM_BUDGET_EXCEEDED', 'POLICY_NOT_ACCEPTED'].includes(
            parsed.code || '',
          )
        ) {
          this.checkoutConflictError.set({
            code: parsed.code,
            message: parsed.message,
          });
          // Reload options in case credit limit or debt state changed
          this.loadPaymentOptions(quote.id);
        }
      },
    });
  }

  startTimer(): void {
    this.clearTimer();
    if (!this.isBrowser) return;
    this.timerInterval = setInterval(() => {
      if (this.timeLeftSeconds() > 0) {
        this.timeLeftSeconds.update((t) => t - 1);
      } else {
        this.clearTimer();
        this.notification.error('Báo giá thanh toán đã hết hạn hiệu lực 15 phút.', 'Hết hạn');
      }
    }, 1000);
  }

  clearTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  backToForm(): void {
    this.currentStep.set('form');
    this.checkoutConflictError.set(null);
  }

  ngOnDestroy(): void {
    this.clearTimer();
  }
}

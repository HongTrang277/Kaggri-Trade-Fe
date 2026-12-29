import { ChangeDetectorRef, Component, OnDestroy, OnInit, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { AssistantApiService } from '../../../../core/services/assistant-api.service';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { CheckoutApiService } from '../../../../core/services/checkout-api.service';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { PaymentService } from '../../../../core/services/payment.service';
import { OrderService } from '../../services/order.service';
import { CheckoutQuote, DeliveryAddress, DeliveryArea } from '../../../../shared/models/checkout.model';
import {
  CheckoutPaymentOptionItem,
  CheckoutPaymentOptionsResponse,
  CheckoutVendorPaymentGroup,
} from '../../../../shared/models/debt.model';
import { BuyerOrder, CreateOrderPayload, ParentOrder } from '../../../../shared/models/order.model';
import { User } from '../../../../core/models/user.model';
import { NumberDotPipe, PricePipe } from '../../../../shared/pipes/price.pipe';
import { SaleUnitPipe } from '../../../../shared/pipes/sale-unit.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  PAYMENT_MODE_LABELS,
  createIdempotencyKey,
  describeBlockedReason,
  extractApiError,
} from '../../utils/debt-labels';

interface PaymentSelection {
  option: CheckoutPaymentOptionItem;
  upfrontBps: number;
}

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe, SaleUnitPipe],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.scss',
})
export class CheckoutComponent implements OnInit, OnDestroy {
  readonly cartService = inject(CartService);
  private readonly auth = inject(AuthService);
  private readonly checkoutApi = inject(CheckoutApiService);
  private readonly debtApi = inject(DebtApiService);
  readonly paymentService = inject(PaymentService);
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notification = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly modeLabels = PAYMENT_MODE_LABELS;
  readonly describeReason = describeBlockedReason;

  // Step state: 'form' | 'quote_review' | 'success'
  currentStep = signal<'form' | 'quote_review' | 'success'>('form');

  deliveryAddress: DeliveryAddress = {
    recipientName: '',
    recipientPhone: '',
    province: '',
    district: '',
    ward: '',
    addressLine: '',
    deliveryNote: '',
  };

  /** Rỗng khi chưa tải được danh sách; lúc đó người mua gõ tay tỉnh và phường/xã. */
  readonly deliveryAreas = signal<DeliveryArea[]>([]);

  readonly isAddressFromProfile = signal(false);
  private readonly profileAddressLoaded = signal(false);
  private cachedProfileAddress: DeliveryAddress | null = null;

  /** Báo giá mở từ một kỳ đơn định kỳ (?quoteId=): sản phẩm và địa chỉ lấy theo lịch, không qua giỏ hàng. */
  readonly recurringQuoteId = this.route.snapshot.queryParamMap.get('quoteId');

  // Module 4 Checkout Quotes
  quotes = signal<CheckoutQuote[]>([]);
  selectedQuoteIndex = signal<number>(0);
  isLoadingQuotes = signal<boolean>(false);
  isCreatingOrder = signal<boolean>(false);

  // 4-Mode Debt Checkout Options
  paymentOptions = signal<CheckoutPaymentOptionsResponse | null>(null);
  isLoadingOptions = signal<boolean>(false);
  optionsError = signal<string | null>(null);
  selections = signal<Partial<Record<string, PaymentSelection>>>({});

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
  private readonly assistant = inject(AssistantApiService);
  private readonly assistantQuoteContext = effect(() => {
    this.assistant.checkoutQuoteId.set(this.activeQuote()?.id);
  });

  openPaymentAssistant(): void {
    this.assistant.openCheckout();
  }

  readonly totalRemaining = computed(() => {
    const selections = this.selections();
    return this.paymentOptions()?.vendorGroups.reduce((total, group) => {
      const selection = selections[group.vendorGroupId];
      return total + (selection ? this.deferredTotal(group, selection) : 0);
    }, 0) ?? 0;
  });

  readonly totalPayNow = computed(() => {
    const quote = this.activeQuote();
    return quote ? Math.max(0, quote.totalVnd - this.totalRemaining()) : 0;
  });

  readonly requiresOnlinePayment = computed(() => this.totalPayNow() > 0);

  createdOrder = signal<ParentOrder | BuyerOrder | null>(null);

  timeLeftSeconds = signal<number>(15 * 60);
  private timerInterval: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    if (this.recurringQuoteId) {
      this.loadRecurringQuote(this.recurringQuoteId);
      return;
    }
    this.loadDeliveryAreas();
    this.prefillDeliveryAddressFromProfile();
    const buyNowItemId = this.route.snapshot.queryParamMap.get('buyNowItemId');
    if (this.cartService.items().length === 0) {
      this.cartService.loadCart(buyNowItemId);
    } else if (buyNowItemId) {
      this.cartService.selectOnlyItem(buyNowItemId);
    } else if (this.cartService.selectedItemIds().size === 0) {
      this.cartService.selectValidItems();
    }
  }

  private loadDeliveryAreas(): void {
    if (!this.isBrowser) return;
    this.checkoutApi.listDeliveryAreas().subscribe({
      next: (areas) => this.deliveryAreas.set(areas),
      error: () => {
        // Giữ ô nhập tay nếu không tải được danh sách.
      },
    });
  }

  get wardOptions(): string[] {
    return this.deliveryAreas().find((area) => area.province === this.deliveryAddress.province)?.wards ?? [];
  }

  /** Địa chỉ cũ trong hồ sơ có thể dùng tên không còn trong danh sách; vẫn giữ làm một lựa chọn. */
  get unlistedProvince(): string {
    const { province } = this.deliveryAddress;
    return this.deliveryAreas().some((area) => area.province === province) ? '' : province;
  }

  get unlistedWard(): string {
    const { ward } = this.deliveryAddress;
    return this.wardOptions.includes(ward) ? '' : ward;
  }

  onProvinceSelected(): void {
    this.deliveryAddress.district = '';
    this.deliveryAddress.ward = '';
    this.onAddressFieldChange();
  }

  private prefillDeliveryAddressFromProfile(): void {
    if (!this.isBrowser) return;
    const cached = this.auth.currentUser();
    if (cached) {
      this.applyUserToDeliveryAddress(cached, false);
    }
    this.auth.getMyProfile().subscribe({
      next: (user) => {
        this.applyUserToDeliveryAddress(user, false);
        this.cdr.markForCheck();
      },
      error: () => {
        // Giữ nguyên dữ liệu cache hoặc nhập tay nếu không tải được hồ sơ.
      },
    });
  }

  private splitWardFromAddress(rawAddress: string): { addressLine: string; ward: string } {
    const trimmed = rawAddress.trim();
    if (!trimmed) return { addressLine: '', ward: '' };
    const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
    const wardIndex = parts.findIndex((p) => /^(phường|xã|thị trấn|p\.|x\.)\s+/i.test(p));
    if (wardIndex >= 0) {
      const ward = parts[wardIndex];
      const addressLine = parts.filter((_, idx) => idx !== wardIndex).join(', ');
      return { addressLine, ward };
    }
    return { addressLine: trimmed, ward: '' };
  }

  private applyUserToDeliveryAddress(user: User, forceOverwrite: boolean): void {
    const bp = user.buyerProfile;
    const { addressLine, ward } = this.splitWardFromAddress(bp?.headquartersAddress || '');
    const fromProfile: DeliveryAddress = {
      recipientName: user.fullName || '',
      recipientPhone: user.phone || '',
      province: bp?.province || '',
      district: bp?.district || '',
      ward,
      addressLine,
      deliveryNote: this.deliveryAddress.deliveryNote || '',
    };
    this.cachedProfileAddress = fromProfile;

    let appliedAny = false;
    const setIfNeeded = (key: Exclude<keyof DeliveryAddress, 'deliveryNote'>, value: string) => {
      if (!value) return;
      if (forceOverwrite || !this.deliveryAddress[key]?.trim()) {
        this.deliveryAddress[key] = value;
        appliedAny = true;
      }
    };

    setIfNeeded('recipientName', fromProfile.recipientName);
    setIfNeeded('recipientPhone', fromProfile.recipientPhone);
    setIfNeeded('province', fromProfile.province);
    setIfNeeded('district', fromProfile.district || '');
    setIfNeeded('ward', fromProfile.ward);
    setIfNeeded('addressLine', fromProfile.addressLine);

    if (appliedAny || forceOverwrite) {
      this.deliveryAddress = { ...this.deliveryAddress };
      this.profileAddressLoaded.set(true);
      this.isAddressFromProfile.set(true);
      this.cdr.markForCheck();
    }
  }

  restoreProfileAddress(): void {
    if (this.cachedProfileAddress) {
      this.deliveryAddress = {
        ...this.cachedProfileAddress,
        deliveryNote: this.deliveryAddress.deliveryNote || '',
      };
      this.isAddressFromProfile.set(true);
      return;
    }
    const cached = this.auth.currentUser();
    if (cached) {
      this.applyUserToDeliveryAddress(cached, true);
    }
  }

  onAddressFieldChange(): void {
    this.isAddressFromProfile.set(false);
  }

  get formattedTimeLeft(): string {
    const mins = Math.floor(this.timeLeftSeconds() / 60);
    const secs = this.timeLeftSeconds() % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  private loadRecurringQuote(quoteId: string): void {
    this.isLoadingQuotes.set(true);
    this.checkoutApi.getQuote(quoteId).subscribe({
      next: (quote) => {
        this.isLoadingQuotes.set(false);
        if (quote.isConsumed || quote.isExpired) {
          this.notification.warning('Báo giá này không còn dùng được. Vui lòng xác nhận lại kỳ giao.');
          this.backToForm();
          return;
        }
        this.deliveryAddress = quote.deliveryAddress;
        this.openQuotes([quote]);
      },
      error: (err) => {
        this.isLoadingQuotes.set(false);
        this.notification.error(extractApiError(err, 'Không tải được báo giá.').message, 'Lỗi báo giá');
        this.backToForm();
      },
    });
  }

  private openQuotes(quotes: CheckoutQuote[]): void {
    this.quotes.set(quotes);
    this.selectedQuoteIndex.set(0);
    if (quotes.length === 0) return;
    this.resetCountdownForQuote(quotes[0]);
    this.currentStep.set('quote_review');
    this.orderIdempotencyKey = createIdempotencyKey('create-order');
    this.loadPaymentOptions(quotes[0].id);
  }

  onCreatePreview(): void {
    if (this.recurringQuoteId) {
      this.backToForm();
      return;
    }
    if (
      !this.deliveryAddress.recipientName.trim() ||
      !this.deliveryAddress.recipientPhone.trim() ||
      !this.deliveryAddress.province.trim() ||
      !this.deliveryAddress.ward.trim() ||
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
          this.openQuotes(res.quotes);

          if (res.quotes.length > 0) {
            if (res.quotes.length > 1) {
              this.notification.info(
                'Hàng có sẵn và hàng đặt trước được tách thành hai báo giá.',
                'Tách báo giá hỗn hợp',
              );
            } else {
              this.notification.success(
                'Báo giá đã sẵn sàng.',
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
    this.timeLeftSeconds.set(remainingSecs);
    this.startTimer();
  }

  loadPaymentOptions(quoteId: string): void {
    this.isLoadingOptions.set(true);
    this.optionsError.set(null);
    this.paymentOptions.set(null);
    this.debtApi.getCheckoutPaymentOptions(quoteId).subscribe({
      next: (res) => {
        if (this.activeQuote()?.id !== quoteId) return;
        this.paymentOptions.set(res);
        this.isLoadingOptions.set(false);
        const previous = this.selections();
        const selections: Record<string, PaymentSelection> = {};
        for (const group of res.vendorGroups) {
          const option = group.options.find((o) => o.mode === previous[group.vendorGroupId]?.option.mode && o.eligible)
            ?? group.options.find((o) => o.eligible);
          if (option) selections[group.vendorGroupId] = { option, upfrontBps: option.defaultUpfrontBps };
        }
        this.selections.set(selections);
      },
      error: (err) => {
        if (this.activeQuote()?.id !== quoteId) return;
        this.isLoadingOptions.set(false);
        const parsed = extractApiError(err, 'Không thể tải các phương thức thanh toán công nợ.');
        this.optionsError.set(parsed.message);
      },
    });
  }

  selectPaymentMode(groupId: string, option: CheckoutPaymentOptionItem): void {
    if (!option.eligible) return;
    this.selections.update((previous) => ({ ...previous, [groupId]: { option, upfrontBps: option.defaultUpfrontBps } }));
    this.checkoutConflictError.set(null);
  }

  onUpfrontPctChange(groupId: string, pct: number): void {
    const selection = this.selections()[groupId];
    if (!selection) return;
    const { defaultUpfrontBps, maxUpfrontBps } = selection.option;
    const upfrontBps = Math.min(maxUpfrontBps, Math.max(defaultUpfrontBps, Math.round(pct * 100)));
    this.selections.update((previous) => ({ ...previous, [groupId]: { ...selection, upfrontBps } }));
  }

  remainingGoods(group: CheckoutVendorPaymentGroup, selection: PaymentSelection): number {
    return group.goodsAmountVnd - Number(BigInt(group.goodsAmountVnd) * BigInt(selection.upfrontBps) / 10000n);
  }

  upfrontShipping(group: CheckoutVendorPaymentGroup, selection: PaymentSelection): number {
    return selection.option.mode === 'FULL_CREDIT' ? 0 : group.shippingFeeVnd;
  }

  deferredTotal(group: CheckoutVendorPaymentGroup, selection: PaymentSelection): number {
    return selection.option.mode === 'FULL_CREDIT'
      ? group.goodsAmountVnd + group.shippingFeeVnd
      : this.remainingGoods(group, selection);
  }

  onProceedToPayment(): void {
    if (this.isCreatingOrder()) return;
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

    const options = this.paymentOptions();
    if (!options || options.checkoutQuoteId !== quote.id) return;
    const vendorSelections: NonNullable<CreateOrderPayload['vendorSelections']> = [];
    for (const group of options.vendorGroups) {
      const selection = this.selections()[group.vendorGroupId];
      if (!selection?.option.eligible) return;
      vendorSelections.push({
        vendorGroupId: group.vendorGroupId,
        paymentMode: selection.option.mode,
        upfrontBps: selection.upfrontBps,
        policyVersionId: selection.option.policyVersionId ?? undefined,
        policyFingerprint: selection.option.policyFingerprint,
      });
    }

    if (!options.payosEnabled && !options.mockEnabled && this.requiresOnlinePayment()) {
      this.notification.warning('Cổng thanh toán chưa sẵn sàng. Vui lòng thử lại sau.', 'Chưa tạo đơn');
      return;
    }
    const payload: CreateOrderPayload = {
      checkoutQuoteId: quote.id,
      vendorSelections,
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
            `Đơn đặt trước #${order.orderNumber} đã gửi tới các Nhà cung cấp để xác nhận nguồn hàng (thời hạn 2 ngày).`,
            'Đơn đặt trước',
          );
          this.router.navigate(['/buyer/orders']);
          return;
        }

        if (!options.payosEnabled && options.mockEnabled) {
          this.paymentService.initiatePayment(order.id, idempKey).subscribe((attempt) => {
            if (!attempt) {
              this.finishSandboxPayment(false);
              return;
            }
            this.paymentService.resolveMockPayment(attempt.attemptId).subscribe((result) => {
              this.finishSandboxPayment(result?.orderPaymentStatus === 'SUCCEEDED');
            });
          });
          return;
        }

        this.notification.info(
          'Đang mở trang thanh toán PayOS...',
          'Chuyển hướng',
        );

        this.paymentService.createPayosCheckout(order.id).subscribe({
          next: (res) => {
            this.isCreatingOrder.set(false);
            if (res && res.checkoutUrl && this.isBrowser) {
              window.location.href = res.checkoutUrl;
            } else {
              this.notification.error('Không mở được trang thanh toán PayOS.', 'Lỗi PayOS');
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
        const parsed = extractApiError(err, 'Không thể tạo đơn hàng.');
        this.checkoutConflictError.set({ code: parsed.code, message: parsed.message });
        if (parsed.status === 409) {
          this.orderIdempotencyKey = createIdempotencyKey('create-order');
          this.loadPaymentOptions(quote.id);
        }
      },
    });
  }

  private finishSandboxPayment(success: boolean): void {
    this.isCreatingOrder.set(false);
    if (success) this.notification.success('Khoản trả trước của đơn thử đã được xác nhận.');
    else this.notification.warning('Khoản trả trước chưa được xác nhận. Vui lòng kiểm tra trạng thái đơn.');
    void this.router.navigate(['/buyer/orders']);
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
    if (this.recurringQuoteId) {
      void this.router.navigate(['/buyer/subscriptions']);
      return;
    }
    this.currentStep.set('form');
    this.checkoutConflictError.set(null);
  }

  ngOnDestroy(): void {
    this.clearTimer();
    this.assistant.checkoutQuoteId.set(undefined);
  }
}

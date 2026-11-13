import { Component, inject, signal, computed, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { BuyerDataService } from '../../services/buyer-data.service';
import { CheckoutApiService } from '../../../../core/services/checkout-api.service';
import { PaymentService } from '../../../../core/services/payment.service';
import { OrderService } from '../../services/order.service';
import { CheckoutQuote, DeliveryAddress } from '../../../../shared/models/checkout.model';
import { PaymentMethod, PaymentMethodId, BuyerOrder, ParentOrder } from '../../../../shared/models/order.model';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.scss'
})
export class CheckoutComponent implements OnInit, OnDestroy {
  readonly cartService = inject(CartService);
  private readonly buyerData = inject(BuyerDataService);
  private readonly checkoutApi = inject(CheckoutApiService);
  readonly paymentService = inject(PaymentService);
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);
  private readonly notification = inject(ToastService);

  paymentMethods = signal<PaymentMethod[]>([]);
  selectedMethod = signal<PaymentMethodId>('vietqr');
  
  // Step state: 'form' | 'quote_review' | 'payment_processing' | 'success'
  currentStep = signal<'form' | 'quote_review' | 'payment_processing' | 'success'>('form');

  // Delivery Address adhering to Module 4 DeliveryAddressDto
  deliveryAddress: DeliveryAddress = {
    recipientName: 'Nguyễn Minh Anh',
    recipientPhone: '0901234567',
    province: 'Hồ Chí Minh',
    district: 'Quận Bình Tân',
    ward: 'Phường Bình Trị Đông B',
    addressLine: '128 Đường số 7',
    deliveryNote: 'Giao trước 06:00 sáng tại cửa kho lạnh số 2.'
  };

  companyName = 'HTX Bách Hóa Xanh';

  // VAT Invoice Options
  invoiceRequested = signal<boolean>(true);
  invoiceProfile = {
    companyName: 'HTX Bách Hóa Xanh',
    taxCode: '0312345678',
    billingAddress: '128 Đường số 7, Phường Bình Trị Đông B, Quận Bình Tân, TP. Hồ Chí Minh',
    invoiceEmail: 'hoadon@bachhoaxanh.example'
  };

  // Module 4 Checkout Quotes (supports automatic mixed IN_STOCK and PREORDER split)
  quotes = signal<CheckoutQuote[]>([]);
  selectedQuoteIndex = signal<number>(0);
  isLoadingQuotes = signal<boolean>(false);
  isCreatingOrder = signal<boolean>(false);

  // Total amount across all quotes generated
  readonly totalQuotesAmount = computed<number>(() => {
    return this.quotes().reduce((sum, q) => sum + q.totalVnd, 0);
  });

  // Current active quote being reviewed or paid
  readonly activeQuote = computed<CheckoutQuote | null>(() => {
    const list = this.quotes();
    const idx = this.selectedQuoteIndex();
    return list[idx] || list[0] || null;
  });

  // SePay VietQR States
  paymentReference = signal<string>('');
  sepayQrUrl = signal<string>('');
  bankName = signal<string>('VietinBank');
  accountNumber = signal<string>('0934853814');
  accountName = signal<string>('VO HOANG VU');
  copiedField = signal<string | null>(null);
  isCheckingPayment = signal<boolean>(false);
  currentPaymentId = signal<string>('');
  currentAttemptId = signal<string>('');

  // Order created (if bridged)
  createdOrder = signal<ParentOrder | BuyerOrder | null>(null);

  // TTL Countdown timer for Quote (15 minutes as configured in BE)
  timeLeftSeconds = signal<number>(15 * 60);
  private timerInterval: any = null;
  private pollInterval: any = null;

  ngOnInit(): void {
    this.buyerData.getPaymentMethods().subscribe(methods => {
      this.paymentMethods.set(methods);
    });

    // If cart is empty, notify; if items exist but none selected, select valid ones
    if (this.cartService.items().length === 0) {
      this.cartService.loadCart();
    } else if (this.cartService.selectedItemIds().size === 0) {
      this.cartService.selectValidItems();
    }
  }

  // Format countdown mm:ss
  get formattedTimeLeft(): string {
    const mins = Math.floor(this.timeLeftSeconds() / 60);
    const secs = this.timeLeftSeconds() % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Tạo báo giá thanh toán xem trước (POST /api/v1/checkout/preview)
   */
  onCreatePreview(): void {
    if (!this.deliveryAddress.recipientName.trim() || !this.deliveryAddress.recipientPhone.trim() || !this.deliveryAddress.addressLine.trim()) {
      this.notification.warning('Vui lòng điền đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.', 'Thiếu thông tin');
      return;
    }

    const selectedIds = this.cartService.getSelectedCartItemIds();
    if (selectedIds.length === 0) {
      this.notification.warning('Vui lòng chọn ít nhất 1 sản phẩm hợp lệ trong giỏ hàng để tạo báo giá.', 'Chưa chọn sản phẩm');
      return;
    }
    const cartItemIds = selectedIds;

    this.isLoadingQuotes.set(true);
    this.checkoutApi.createPreview({
      deliveryAddress: this.deliveryAddress,
      cartItemIds
    }).subscribe({
      next: (res) => {
        this.isLoadingQuotes.set(false);
        this.quotes.set(res.quotes);
        this.selectedQuoteIndex.set(0);

        if (res.quotes.length > 0) {
          // Initialize countdown based on first quote's expiresAt
          const firstExp = new Date(res.quotes[0].expiresAt).getTime();
          const remainingSecs = Math.max(0, Math.floor((firstExp - Date.now()) / 1000));
          this.timeLeftSeconds.set(remainingSecs > 0 ? remainingSecs : 15 * 60);
          this.startTimer();
          this.currentStep.set('quote_review');

          if (res.quotes.length > 1) {
            this.notification.info(
              'Đơn hàng chứa cả sản phẩm có sẵn (IN_STOCK) và đặt trước (PREORDER). Hệ thống đã tự động tách thành 2 báo giá độc lập.',
              'Tách báo giá hỗn hợp'
            );
          } else {
            this.notification.success('Báo giá xem trước thanh toán đã được tạo thành công từ server.', 'Đã tạo báo giá');
          }
        } else {
          this.notification.error('Không tạo được báo giá thanh toán từ sản phẩm đã chọn.', 'Lỗi');
        }
      },
      error: (err) => {
        this.isLoadingQuotes.set(false);
        const msg = err.error?.error?.message || err.message || 'Không thể tạo báo giá xem trước';
        this.notification.error(msg, 'Lỗi báo giá');
      }
    });
  }

  /**
   * Tiến hành tạo đơn hàng (Module 5 POST /api/v1/orders) & kích hoạt thanh toán SePay VietQR
   */
  onProceedToPayment(): void {
    const quote = this.activeQuote();
    if (!quote) {
      this.notification.warning('Chưa có báo giá thanh toán hợp lệ.', 'Thông báo');
      return;
    }

    if (quote.isExpired) {
      this.notification.error('Báo giá thanh toán này đã hết hạn hiệu lực 15 phút. Vui lòng tạo lại báo giá mới.', 'Hết hạn báo giá');
      return;
    }

    this.isCreatingOrder.set(true);
    // Gọi Module 5 Backend tạo ParentOrder từ quote
    this.orderService.createOrder(quote.id).subscribe({
      next: (order) => {
        this.createdOrder.set(order);

        // Trường hợp đơn PREORDER chờ NCC xác nhận nguồn cung (quy tắc 24h All-or-Nothing)
        if (order.status === 'AWAITING_VENDOR_CONFIRMATION') {
          this.isCreatingOrder.set(false);
          this.currentStep.set('success');
          this.notification.info(
            `Đơn đặt trước #${order.orderNumber} đã gửi tới các Nhà cung cấp để xác nhận nguồn hàng (thời hạn 24h).`,
            'Đơn đặt trước'
          );
          return;
        }

        // Cập nhật lại giỏ hàng vì sản phẩm đã mua đã được xóa khỏi giỏ
        this.cartService.loadCart();

        // Kích hoạt ngay liên kết thanh toán PayOS (VietQR) và chuyển thẳng tới trang PayOS
        this.notification.info('Đang kết nối cổng thanh toán PayOS (VietQR)...', 'Chuyển hướng');

        this.paymentService.createPayosCheckout(order.id).subscribe({
          next: (res) => {
            this.isCreatingOrder.set(false);
            if (res && res.checkoutUrl) {
              window.location.href = res.checkoutUrl;
            } else {
              this.notification.error('Không nhận được link thanh toán từ PayOS.', 'Lỗi PayOS');
              this.router.navigate(['/buyer/orders']);
            }
          },
          error: (err) => {
            this.isCreatingOrder.set(false);
            const msg = err.error?.error?.message || err.message || 'Lỗi kết nối PayOS';
            this.notification.error(msg, 'Lỗi PayOS');
            this.router.navigate(['/buyer/orders']);
          }
        });
      },
      error: (err) => {
        this.isCreatingOrder.set(false);
        this.notification.error(err?.error?.message || 'Không thể tạo đơn hàng.', 'Lỗi tạo đơn');
      }
    });
  }

  startTimer(): void {
    this.clearTimer();
    this.timerInterval = setInterval(() => {
      if (this.timeLeftSeconds() > 0) {
        this.timeLeftSeconds.update(t => t - 1);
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

  startPaymentPolling(orderId: string): void {
    this.clearPolling();
    this.pollInterval = setInterval(() => {
      this.paymentService.getOrderPaymentStatus(orderId).subscribe(res => {
        if (res && res.status === 'PAID') {
          this.confirmPaymentReceived(true);
        }
      });
    }, 3000);
  }

  clearPolling(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  copyToClipboard(text: string, fieldName: string): void {
    if (!navigator.clipboard) {
      this.notification.info(`Sao chép: ${text}`, 'Thông báo');
      return;
    }
    navigator.clipboard.writeText(text).then(() => {
      this.copiedField.set(fieldName);
      this.notification.success(`Đã sao chép ${fieldName}!`, 'Sao chép');
      setTimeout(() => this.copiedField.set(null), 2500);
    }).catch(() => {
      this.notification.info(`Sao chép: ${text}`, 'Thông báo');
    });
  }

  checkPaymentNow(): void {
    const orderId = this.createdOrder()?.id;
    if (!orderId) return;
    this.isCheckingPayment.set(true);

    this.paymentService.getOrderPaymentStatus(orderId).subscribe(res => {
      this.isCheckingPayment.set(false);
      if (res && res.status === 'PAID') {
        this.confirmPaymentReceived(true);
      } else {
        this.notification.info(
          'Đang chờ giao dịch từ SePay... Nếu bạn vừa chuyển khoản, vui lòng đợi 5-10 giây để hệ thống nhận diện.',
          'Đang kiểm tra'
        );
      }
    });
  }

  payWithPayos(): void {
    const orderId = this.createdOrder()?.id;
    if (!orderId) {
      this.notification.info('Đang chờ khởi tạo đơn hàng...', 'Thông báo');
      return;
    }

    this.isCheckingPayment.set(true);
    this.paymentService.createPayosCheckout(orderId).subscribe({
      next: (res) => {
        this.isCheckingPayment.set(false);
        if (res && res.checkoutUrl) {
          this.notification.info('Đang chuyển hướng sang cổng thanh toán PayOS...', 'Chuyển hướng');
          window.location.href = res.checkoutUrl;
        } else {
          this.notification.error('Không nhận được link thanh toán từ PayOS', 'Lỗi');
        }
      },
      error: (err) => {
        this.isCheckingPayment.set(false);
        const msg = err.error?.error?.message || err.message || 'Lỗi kết nối PayOS';
        this.notification.error(msg, 'Lỗi PayOS');
      }
    });
  }

  simulateDevPayment(): void {
    this.confirmPaymentReceived(false);
  }

  cancelPayment(): void {
    this.clearPolling();
    this.currentStep.set('quote_review');
    this.notification.info('Đã quay lại xem xét báo giá thanh toán.', 'Thông báo');
  }

  backToForm(): void {
    this.currentStep.set('form');
  }

  confirmPaymentReceived(fromWebhook = false): void {
    if (fromWebhook) {
      this.clearTimer();
      this.clearPolling();
      this.currentStep.set('success');
      this.cartService.loadCart();
      this.notification.success('SePay đã xác nhận thanh toán báo giá thành công!', 'Giao dịch hoàn tất');
      return;
    }

    const ref = this.paymentReference();
    const amount = this.activeQuote()?.totalVnd || 0;
    if (!ref || !amount) {
      this.notification.info('Đang chờ khởi tạo thông tin thanh toán...', 'Thông báo');
      return;
    }

    this.isCheckingPayment.set(true);
    this.paymentService.simulateSepayWebhook(ref, amount).subscribe({
      next: () => {
        this.isCheckingPayment.set(false);
        this.clearTimer();
        this.clearPolling();
        this.currentStep.set('success');
        this.cartService.loadCart();
        this.notification.success('Hệ thống đã tự động duyệt thanh toán đơn hàng thành công!', 'Giao dịch hoàn tất');
      },
      error: (err) => {
        this.isCheckingPayment.set(false);
        this.notification.error('Không thể xác nhận thanh toán tự động: ' + (err.message || 'Lỗi server'), 'Lỗi');
      }
    });
  }

  ngOnDestroy(): void {
    this.clearTimer();
    this.clearPolling();
  }
}

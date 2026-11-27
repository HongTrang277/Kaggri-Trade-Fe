import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { OrderService } from '../../services/order.service';
import { PaymentService } from '../../../../core/services/payment.service';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { PaymentApiService } from '../../../../core/services/payment-api.service';
import {
  AcceptDeliveryPayload,
  OrderStatusHistory,
  ParentOrder,
  ParentOrderStatus,
  VendorOrder,
} from '../../../../shared/models/order.model';
import { DebtPaymentItem, ReceivableItem } from '../../../../shared/models/debt.model';
import { NumberDotPipe, PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  FINANCIAL_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  createIdempotencyKey,
  extractApiError,
} from '../../utils/debt-labels';

export type OrderFilterType =
  | 'all'
  | 'pending'
  | 'preorder_awaiting'
  | 'paid'
  | 'shipping'
  | 'completed'
  | 'cancelled';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, PricePipe, NumberDotPipe],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.scss',
})
export class OrdersComponent implements OnInit {
  readonly orderService = inject(OrderService);
  readonly paymentService = inject(PaymentService);
  private readonly debtApi = inject(DebtApiService);
  private readonly paymentApi = inject(PaymentApiService);
  private readonly notification = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly modeLabels = PAYMENT_MODE_LABELS;
  readonly financialStatusLabels = FINANCIAL_STATUS_LABELS;

  readonly orders = this.orderService.orders;
  selectedOrder = signal<ParentOrder | null>(null);

  searchQuery = signal<string>('');
  activeFilter = signal<OrderFilterType>('all');
  activeDetailTab = signal<'overview' | 'vendors' | 'payment' | 'history'>('overview');

  orderHistory = signal<OrderStatusHistory[]>([]);
  isLoadingHistory = signal<boolean>(false);
  isChecking = signal<boolean>(false);

  // Open Receivables indexed by vendorOrderId (for DEPOSIT_ON_RECEIPT remaining balance CTA)
  receivablesByVendorOrderId = signal<Record<string, ReceivableItem>>({});

  // Cancel order modal
  cancelModalOpen = signal<boolean>(false);
  cancelOrderTarget = signal<ParentOrder | null>(null);
  cancelReason = signal<string>('Thay đổi kế hoạch thu mua');

  // Accept Delivery Modal (per VendorOrder)
  acceptModalOpen = signal<boolean>(false);
  acceptTargetOrder = signal<ParentOrder | null>(null);
  acceptTargetVendorOrder = signal<VendorOrder | null>(null);
  acceptFullDelivery = signal<boolean>(true);
  acceptGoodsAmountVnd = signal<number>(0);
  acceptRef = signal<string>('');
  acceptNote = signal<string>('');
  acceptError = signal<string | null>(null);
  isSubmittingAccept = signal<boolean>(false);

  // Remaining Deposit Payment Modal (RECEIPT_BALANCE)
  receiptPayModalOpen = signal<boolean>(false);
  receiptPayTargetAr = signal<ReceivableItem | null>(null);
  receiptPayError = signal<string | null>(null);
  isSubmittingReceiptPay = signal<boolean>(false);
  pendingReceiptPayment = signal<DebtPaymentItem | null>(null);
  private receiptPayIdempKey: string | null = null;

  ngOnInit(): void {
    this.orderService.loadBuyerOrders();
    this.loadOpenReceivables();

    this.route.queryParams.subscribe((params) => {
      if (params['payment'] === 'success') {
        const isPartial = params['mode'] && params['mode'] !== 'FULL_PAYMENT';
        this.notification.success(
          isPartial
            ? 'Thanh toán khoản trả trước / đặt cọc qua PayOS thành công! Đơn hàng đã được xác nhận.'
            : 'Thanh toán qua PayOS thành công! Khoản thanh toán (toàn bộ / trả trước) đã được ghi nhận.',
          'Thanh toán thành công',
        );
        this.orderService.loadBuyerOrders();
        this.loadOpenReceivables();
      } else if (params['payment'] === 'error') {
        this.notification.error(
          'Có lỗi xảy ra khi xác nhận giao dịch từ PayOS.',
          'Lỗi thanh toán',
        );
      } else if (params['payment'] === 'pending') {
        this.notification.info(
          'Giao dịch chưa hoàn tất hoặc đang chờ xử lý từ ngân hàng.',
          'Thông báo',
        );
      } else if (params['cancelled'] === 'true' || params['cancel'] === 'true') {
        this.notification.info(
          'Bạn đã hủy giao dịch thanh toán trên PayOS.',
          'Đã hủy giao dịch',
        );
        this.orderService.loadBuyerOrders();
      }
    });
  }

  loadOpenReceivables(): void {
    this.debtApi.listBuyerDebts({ status: 'OPEN', limit: 100 }).subscribe({
      next: (res) => {
        const map: Record<string, ReceivableItem> = {};
        for (const ar of res.items || []) {
          if (ar.vendorOrderId && ar.collectableAmountVnd > 0) {
            map[ar.vendorOrderId] = ar;
          }
        }
        this.receivablesByVendorOrderId.set(map);
      },
      error: () => {
        // Ignore silently if buyer has no credit account yet
      },
    });
  }

  filteredOrders = computed(() => {
    let list = this.orders();
    const filter = this.activeFilter();
    const q = this.searchQuery().toLowerCase().trim();

    if (filter !== 'all') {
      list = list.filter((ord) => {
        if (filter === 'pending')
          return ord.status === 'PENDING_PAYMENT' || ord.status === 'READY_FOR_PAYMENT';
        if (filter === 'preorder_awaiting') return ord.status === 'AWAITING_VENDOR_CONFIRMATION';
        if (filter === 'paid')
          return (
            ord.status === 'PAID' ||
            ord.status === 'PROCESSING' ||
            ord.status === 'FINANCIAL_AUTHORIZED'
          );
        if (filter === 'shipping')
          return ord.status === 'READY_TO_SHIP' || ord.status === 'SHIPPED';
        if (filter === 'completed')
          return ord.status === 'DELIVERED' || ord.status === 'COMPLETED';
        if (filter === 'cancelled')
          return (
            ord.status === 'CANCELLED' ||
            ord.status === 'PAYMENT_EXPIRED' ||
            ord.status === 'CONFIRMATION_EXPIRED'
          );
        return true;
      });
    }

    if (q) {
      list = list.filter((ord) => {
        const matchNumber =
          ord.orderNumber.toLowerCase().includes(q) || ord.id.toLowerCase().includes(q);
        const matchVendor = (ord.vendorOrders || []).some((s) =>
          s.vendorDisplayName.toLowerCase().includes(q),
        );
        const matchProduct = (ord.vendorOrders || []).some((s) =>
          (s.items || []).some((i) => i.productNameSnapshot.toLowerCase().includes(q)),
        );
        return matchNumber || matchVendor || matchProduct;
      });
    }

    return list;
  });

  selectOrder(order: ParentOrder): void {
    this.selectedOrder.set(order);
    this.activeDetailTab.set('overview');
    this.loadHistory(order.id);
    if (this.isBrowser) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  backToList(): void {
    this.selectedOrder.set(null);
  }

  setFilter(filter: OrderFilterType): void {
    this.activeFilter.set(filter);
  }

  loadHistory(orderId: string): void {
    this.isLoadingHistory.set(true);
    this.orderService.getOrderHistory(orderId).subscribe({
      next: (hist) => {
        this.orderHistory.set(hist);
        this.isLoadingHistory.set(false);
      },
      error: () => {
        this.isLoadingHistory.set(false);
      },
    });
  }

  getOrderStatusInfo(status: ParentOrderStatus): { label: string; class: string } {
    switch (status) {
      case 'PENDING_PAYMENT':
        return { label: 'Chờ thanh toán', class: 'bg-[#fef9c3] text-[#854d0e] border-[#fef08a]' };
      case 'AWAITING_VENDOR_CONFIRMATION':
        return {
          label: 'Chờ NCC xác nhận (24h)',
          class: 'bg-blue-50 text-blue-800 border-blue-200',
        };
      case 'READY_FOR_PAYMENT':
        return {
          label: 'NCC đã xác nhận · Chờ thanh toán',
          class: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        };
      case 'FINANCIAL_AUTHORIZED':
        return {
          label: 'Đã xác nhận thanh toán công nợ',
          class: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        };
      case 'PAID':
        return {
          label: 'Đã thanh toán Escrow',
          class: 'bg-emerald-100 text-emerald-900 border-emerald-300',
        };
      case 'PROCESSING':
        return { label: 'Đang xử lý đơn', class: 'bg-teal-50 text-teal-800 border-teal-200' };
      case 'READY_TO_SHIP':
        return {
          label: 'Đã đóng gói · Chờ giao',
          class: 'bg-amber-50 text-amber-800 border-amber-200',
        };
      case 'SHIPPED':
        return { label: 'Đang vận chuyển xe lạnh', class: 'bg-sky-50 text-sky-800 border-sky-200' };
      case 'DELIVERED':
        return {
          label: 'Đã giao tới kho',
          class: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      case 'COMPLETED':
        return {
          label: 'Đã hoàn tất nghiệm thu',
          class: 'bg-[#eaf4ee] text-[#0d623b] border-[#c2e1cd]',
        };
      case 'CANCELLED':
        return { label: 'Đã hủy', class: 'bg-rose-50 text-rose-800 border-rose-200' };
      case 'PAYMENT_EXPIRED':
        return {
          label: 'Quá hạn thanh toán 15p',
          class: 'bg-stone-100 text-stone-700 border-stone-200',
        };
      case 'CONFIRMATION_EXPIRED':
        return {
          label: 'Quá hạn xác nhận 24h',
          class: 'bg-stone-100 text-stone-700 border-stone-200',
        };
      default:
        return { label: status, class: 'bg-stone-100 text-stone-700 border-stone-200' };
    }
  }

  getPaymentModeInfo(mode?: ParentOrder['paymentMode']) {
    return this.modeLabels[mode || 'FULL_PAYMENT'];
  }

  getFinancialStatusInfo(status?: ParentOrder['financialStatus']) {
    if (!status) return null;
    return this.financialStatusLabels[status];
  }

  getVendorNames(order: ParentOrder): string {
    if (!order.vendorOrders || order.vendorOrders.length === 0) return 'Đang kết nối';
    const names = order.vendorOrders.map((s) => s.vendorDisplayName);
    if (names.length <= 2) return names.join(', ');
    return `${names[0]}, ${names[1]} (+${names.length - 2} NCC)`;
  }

  getProductSummary(order: ParentOrder): string {
    const allItems = (order.vendorOrders || []).flatMap((s) => s.items || []);
    if (allItems.length === 0) return 'Nông sản sỉ Kaggri';
    const first = allItems[0];
    const firstStr = `${first.quantity} ${first.saleUnitSnapshot} ${first.productNameSnapshot}`;
    if (allItems.length === 1) return firstStr;
    return `${firstStr} (+${allItems.length - 1} loại khác)`;
  }

  canPay(order: ParentOrder): boolean {
    const upfrontDue = order.requiredUpfrontTotalVnd ?? order.totalVnd;
    return (
      (order.status === 'PENDING_PAYMENT' || order.status === 'READY_FOR_PAYMENT') &&
      order.paymentStatus !== 'SUCCEEDED' &&
      upfrontDue > 0
    );
  }

  canCancel(order: ParentOrder): boolean {
    return ['PENDING_PAYMENT', 'AWAITING_VENDOR_CONFIRMATION', 'READY_FOR_PAYMENT', 'FINANCIAL_AUTHORIZED'].includes(
      order.status,
    );
  }

  canAcceptVendorOrder(vo: VendorOrder): boolean {
    return (
      !vo.acceptedAt &&
      (vo.status === 'READY_TO_SHIP' || vo.status === 'SHIPPED' || vo.status === 'DELIVERED')
    );
  }

  getFirstAcceptableVendorOrder(order: ParentOrder): VendorOrder | null {
    return (order.vendorOrders || []).find((vo) => this.canAcceptVendorOrder(vo)) || null;
  }

  getReceiptBalanceReceivable(vo: VendorOrder, parentOrder?: ParentOrder): ReceivableItem | null {
    const mode = vo.paymentMode || parentOrder?.paymentMode;
    if (mode !== 'DEPOSIT_ON_RECEIPT' || vo.status !== 'COMPLETED') return null;
    return this.receivablesByVendorOrderId()[vo.id] || null;
  }

  getOrderReceiptBalanceReceivable(order: ParentOrder): ReceivableItem | null {
    for (const vo of order.vendorOrders || []) {
      const ar = this.getReceiptBalanceReceivable(vo, order);
      if (ar) return ar;
    }
    return null;
  }

  payOrder(order: ParentOrder): void {
    this.isChecking.set(true);
    this.notification.info('Đang chuyển hướng sang cổng thanh toán PayOS...', 'Chuyển hướng');
    this.paymentService.createPayosCheckout(order.id).subscribe({
      next: (res) => {
        this.isChecking.set(false);
        if (res && res.checkoutUrl && this.isBrowser) {
          window.location.href = res.checkoutUrl;
        } else {
          this.notification.error('Không nhận được link thanh toán từ PayOS', 'Lỗi PayOS');
        }
      },
      error: (err) => {
        this.isChecking.set(false);
        const parsed = extractApiError(err, 'Lỗi kết nối PayOS');
        this.notification.error(parsed.message, 'Lỗi PayOS');
      },
    });
  }

  // Cancel order modal
  openCancelModal(order: ParentOrder): void {
    this.cancelOrderTarget.set(order);
    this.cancelReason.set('Thay đổi kế hoạch thu mua');
    this.cancelModalOpen.set(true);
  }

  closeCancelModal(): void {
    this.cancelModalOpen.set(false);
    this.cancelOrderTarget.set(null);
  }

  confirmCancelOrder(): void {
    const order = this.cancelOrderTarget();
    if (!order) return;

    this.orderService.cancelOrder(order.id, this.cancelReason()).subscribe({
      next: (updated) => {
        this.closeCancelModal();
        if (this.selectedOrder()?.id === order.id) {
          this.selectedOrder.set(updated);
        }
      },
    });
  }

  // Accept Delivery Modal
  openAcceptModal(order: ParentOrder, vo: VendorOrder): void {
    this.acceptTargetOrder.set(order);
    this.acceptTargetVendorOrder.set(vo);
    this.acceptFullDelivery.set(true);
    this.acceptGoodsAmountVnd.set(vo.merchandiseSubtotalVnd);
    this.acceptRef.set('');
    this.acceptNote.set('');
    this.acceptError.set(null);
    this.acceptModalOpen.set(true);
  }

  closeAcceptModal(): void {
    this.acceptModalOpen.set(false);
    this.acceptTargetOrder.set(null);
    this.acceptTargetVendorOrder.set(null);
  }

  onToggleFullDelivery(isFull: boolean): void {
    this.acceptFullDelivery.set(isFull);
    const vo = this.acceptTargetVendorOrder();
    if (isFull && vo) {
      this.acceptGoodsAmountVnd.set(vo.merchandiseSubtotalVnd);
    }
  }

  confirmAcceptDelivery(): void {
    const order = this.acceptTargetOrder();
    const vo = this.acceptTargetVendorOrder();
    if (!order || !vo) return;

    const dto: AcceptDeliveryPayload = {};
    if (!this.acceptFullDelivery()) {
      const amt = Number(this.acceptGoodsAmountVnd());
      if (!amt || amt <= 0 || amt > vo.merchandiseSubtotalVnd) {
        this.acceptError.set(
          `Giá trị hàng nghiệm thu phải lớn hơn 0 và không vượt quá ${vo.merchandiseSubtotalVnd.toLocaleString('vi-VN')} ₫.`,
        );
        return;
      }
      dto.acceptedGoodsAmountVnd = Math.round(amt);
    }
    if (this.acceptRef().trim()) {
      dto.acceptanceRef = this.acceptRef().trim();
    }
    if (this.acceptNote().trim()) {
      dto.note = this.acceptNote().trim();
    }

    this.isSubmittingAccept.set(true);
    this.acceptError.set(null);

    this.orderService.acceptVendorDelivery(vo.id, dto).subscribe({
      next: () => {
        this.isSubmittingAccept.set(false);
        this.closeAcceptModal();
        this.loadOpenReceivables();
        if (this.selectedOrder()?.id === order.id) {
          this.orderService.getOrderDetail(order.id).subscribe({
            next: (updatedOrder) => this.selectedOrder.set(updatedOrder),
          });
        }
      },
      error: (err) => {
        this.isSubmittingAccept.set(false);
        this.acceptError.set(extractApiError(err, 'Không thể xác nhận nghiệm thu.').message);
      },
    });
  }

  // Remaining Deposit Payment (RECEIPT_BALANCE)
  openReceiptPayModal(ar: ReceivableItem): void {
    this.receiptPayTargetAr.set(ar);
    this.receiptPayError.set(null);
    this.pendingReceiptPayment.set(null);
    this.receiptPayIdempKey = createIdempotencyKey('receipt-bal');
    this.receiptPayModalOpen.set(true);
  }

  closeReceiptPayModal(): void {
    this.receiptPayModalOpen.set(false);
    this.receiptPayTargetAr.set(null);
  }

  submitReceiptBalancePayment(provider: 'PAYOS' | 'MOCK'): void {
    const ar = this.receiptPayTargetAr();
    if (!ar) return;

    this.isSubmittingReceiptPay.set(true);
    this.receiptPayError.set(null);
    const idempKey = this.receiptPayIdempKey || createIdempotencyKey('receipt-bal');
    this.receiptPayIdempKey = idempKey;

    this.debtApi
      .createDebtPayment(
        {
          purpose: 'RECEIPT_BALANCE',
          strategy: 'SELECTED',
          amountVnd: ar.collectableAmountVnd,
          receivableIds: [ar.id],
          provider,
        },
        idempKey,
      )
      .subscribe({
        next: (payment) => {
          this.pendingReceiptPayment.set(payment);
          if (provider === 'MOCK') {
            this.resolveReceiptMock(payment.id);
            return;
          }
          this.paymentApi.createPayosDebtCheckout(payment.id).subscribe({
            next: (res) => {
              this.isSubmittingReceiptPay.set(false);
              if (res?.checkoutUrl && this.isBrowser) {
                window.location.href = res.checkoutUrl;
              } else {
                this.receiptPayError.set(
                  'Không nhận được liên kết PayOS. Bạn có thể dùng "Xác nhận mô phỏng (Sandbox)" bên dưới.',
                );
              }
            },
            error: (err) => {
              this.isSubmittingReceiptPay.set(false);
              this.receiptPayError.set(
                `${extractApiError(err, 'Lỗi kết nối PayOS').message} — Bạn có thể dùng nút Mô phỏng (Sandbox) bên dưới.`,
              );
            },
          });
        },
        error: (err) => {
          this.isSubmittingReceiptPay.set(false);
          this.receiptPayError.set(extractApiError(err, 'Không thể tạo thanh toán phần còn lại.').message);
          this.receiptPayIdempKey = createIdempotencyKey('receipt-bal');
        },
      });
  }

  resolveReceiptMock(paymentId: string): void {
    this.isSubmittingReceiptPay.set(true);
    this.debtApi.resolveMockDebtPayment(paymentId, 'SUCCEEDED', 'Order Receipt Balance Sandbox').subscribe({
      next: () => {
        this.isSubmittingReceiptPay.set(false);
        this.closeReceiptPayModal();
        this.notification.success(
          'Đã thanh toán phần tiền hàng còn lại thành công!',
          'Hoàn tất thanh toán',
        );
        this.loadOpenReceivables();
        this.orderService.loadBuyerOrders();
      },
      error: (err) => {
        this.isSubmittingReceiptPay.set(false);
        this.receiptPayError.set(extractApiError(err, 'Không thể mô phỏng thanh toán.').message);
      },
    });
  }
}

import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { OrderService } from '../../services/order.service';
import { PaymentService } from '../../../../core/services/payment.service';
import { ParentOrder, VendorOrder, OrderStatusHistory, ParentOrderStatus } from '../../../../shared/models/order.model';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';

export type OrderFilterType = 'all' | 'pending' | 'preorder_awaiting' | 'paid' | 'shipping' | 'completed' | 'cancelled';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, PricePipe, NumberDotPipe],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.scss'
})
export class OrdersComponent implements OnInit, OnDestroy {
  readonly orderService = inject(OrderService);
  readonly paymentService = inject(PaymentService);
  private readonly notification = inject(ToastService);

  readonly orders = this.orderService.orders;
  
  // Selected order for detail view (null means viewing the orders table)
  selectedOrder = signal<ParentOrder | null>(null);

  // Search query & filter tab
  searchQuery = signal<string>('');
  activeFilter = signal<OrderFilterType>('all');

  // Detail view active tab
  activeDetailTab = signal<'overview' | 'vendors' | 'payment' | 'history'>('overview');

  // Order status timeline history
  orderHistory = signal<OrderStatusHistory[]>([]);
  isLoadingHistory = signal<boolean>(false);

  // SePay VietQR Modal states
  activePayModalOrder = signal<ParentOrder | null>(null);
  payQrUrl = signal<string>('');
  payReference = signal<string>('');
  payAttemptId = signal<string>('');
  payPaymentId = signal<string>('');
  copiedField = signal<string | null>(null);
  isChecking = signal<boolean>(false);
  private pollInterval: any = null;

  // Cancel order modal
  cancelModalOpen = signal<boolean>(false);
  cancelOrderTarget = signal<ParentOrder | null>(null);
  cancelReason = signal<string>('Thay đổi kế hoạch thu mua');

  private readonly route = inject(ActivatedRoute);

  ngOnInit(): void {
    this.orderService.loadBuyerOrders();

    this.route.queryParams.subscribe(params => {
      if (params['payment'] === 'success') {
        this.notification.success('Thanh toán qua PayOS thành công! Đơn hàng đã được duyệt.', 'Thanh toán thành công');
        this.orderService.loadBuyerOrders();
      } else if (params['payment'] === 'error') {
        this.notification.error('Có lỗi xảy ra khi xác nhận giao dịch từ PayOS.', 'Lỗi thanh toán');
      } else if (params['payment'] === 'pending') {
        this.notification.info('Giao dịch chưa hoàn tất hoặc đang chờ xử lý từ ngân hàng.', 'Thông báo');
      }
    });
  }

  // Filtered orders list
  filteredOrders = computed(() => {
    let list = this.orders();
    const filter = this.activeFilter();
    const q = this.searchQuery().toLowerCase().trim();

    if (filter !== 'all') {
      list = list.filter(ord => {
        if (filter === 'pending') return ord.status === 'PENDING_PAYMENT' || ord.status === 'READY_FOR_PAYMENT';
        if (filter === 'preorder_awaiting') return ord.status === 'AWAITING_VENDOR_CONFIRMATION';
        if (filter === 'paid') return ord.status === 'PAID' || ord.status === 'PROCESSING';
        if (filter === 'shipping') return ord.status === 'READY_TO_SHIP' || ord.status === 'SHIPPED';
        if (filter === 'completed') return ord.status === 'DELIVERED' || ord.status === 'COMPLETED';
        if (filter === 'cancelled') return ord.status === 'CANCELLED' || ord.status === 'PAYMENT_EXPIRED' || ord.status === 'CONFIRMATION_EXPIRED';
        return true;
      });
    }

    if (q) {
      list = list.filter(ord => {
        const matchNumber = ord.orderNumber.toLowerCase().includes(q) || ord.id.toLowerCase().includes(q);
        const matchVendor = (ord.vendorOrders || []).some(s => 
          s.vendorDisplayName.toLowerCase().includes(q)
        );
        const matchProduct = (ord.vendorOrders || []).some(s => 
          (s.items || []).some(i => i.productNameSnapshot.toLowerCase().includes(q))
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      }
    });
  }

  // Status badge matching Module 5 ParentOrderStatus
  getOrderStatusInfo(status: ParentOrderStatus): { label: string; class: string } {
    switch (status) {
      case 'PENDING_PAYMENT':
        return { label: 'Chờ thanh toán', class: 'bg-[#fef9c3] text-[#854d0e] border-[#fef08a]' };
      case 'AWAITING_VENDOR_CONFIRMATION':
        return { label: 'Chờ NCC xác nhận (24h)', class: 'bg-blue-50 text-blue-800 border-blue-200' };
      case 'READY_FOR_PAYMENT':
        return { label: 'NCC đã xác nhận · Chờ thanh toán', class: 'bg-emerald-50 text-emerald-800 border-emerald-300' };
      case 'PAID':
        return { label: 'Đã thanh toán Escrow', class: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
      case 'PROCESSING':
        return { label: 'Đang xử lý đơn', class: 'bg-teal-50 text-teal-800 border-teal-200' };
      case 'READY_TO_SHIP':
        return { label: 'Đã đóng gói · Chờ giao', class: 'bg-amber-50 text-amber-800 border-amber-200' };
      case 'SHIPPED':
        return { label: 'Đang vận chuyển xe lạnh', class: 'bg-sky-50 text-sky-800 border-sky-200' };
      case 'DELIVERED':
        return { label: 'Đã giao tới kho', class: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case 'COMPLETED':
        return { label: 'Đã hoàn tất nghiệm thu', class: 'bg-[#eaf4ee] text-[#0d623b] border-[#c2e1cd]' };
      case 'CANCELLED':
        return { label: 'Đã hủy', class: 'bg-rose-50 text-rose-800 border-rose-200' };
      case 'PAYMENT_EXPIRED':
        return { label: 'Quá hạn thanh toán 15p', class: 'bg-stone-100 text-stone-700 border-stone-200' };
      case 'CONFIRMATION_EXPIRED':
        return { label: 'Quá hạn xác nhận 24h', class: 'bg-stone-100 text-stone-700 border-stone-200' };
      default:
        return { label: status, class: 'bg-stone-100 text-stone-700 border-stone-200' };
    }
  }

  getVendorNames(order: ParentOrder): string {
    if (!order.vendorOrders || order.vendorOrders.length === 0) return 'Đang kết nối';
    const names = order.vendorOrders.map(s => s.vendorDisplayName);
    if (names.length <= 2) return names.join(', ');
    return `${names[0]}, ${names[1]} (+${names.length - 2} NCC)`;
  }

  getProductSummary(order: ParentOrder): string {
    const allItems = (order.vendorOrders || []).flatMap(s => s.items || []);
    if (allItems.length === 0) return 'Nông sản sỉ Kaggri';
    const first = allItems[0];
    const firstStr = `${first.quantity} ${first.saleUnitSnapshot} ${first.productNameSnapshot}`;
    if (allItems.length === 1) return firstStr;
    return `${firstStr} (+${allItems.length - 1} loại khác)`;
  }

  getVendorCount(order: ParentOrder): number {
    return order.vendorOrders?.length || 0;
  }

  canPay(order: ParentOrder): boolean {
    return (order.status === 'PENDING_PAYMENT' || order.status === 'READY_FOR_PAYMENT') && order.paymentStatus !== 'SUCCEEDED';
  }

  canCancel(order: ParentOrder): boolean {
    return ['PENDING_PAYMENT', 'AWAITING_VENDOR_CONFIRMATION', 'READY_FOR_PAYMENT'].includes(order.status);
  }

  // Open SePay VietQR Payment Modal (Module 6)
  openPayModal(order: ParentOrder): void {
    const ref = this.paymentService.generateTransferCode(order.id);
    this.payReference.set(ref);
    this.payQrUrl.set(this.paymentService.generateSepayQrUrl(order.totalVnd, ref));
    this.activePayModalOrder.set(order);

    // Call initiate on BE if available
    this.paymentService.initiatePayment(order.id).subscribe(res => {
      if (res) {
        if (res.qrCodeUrl) this.payQrUrl.set(res.qrCodeUrl);
        if (res.paymentReference) this.payReference.set(res.paymentReference);
        this.payAttemptId.set(res.attemptId);
        this.payPaymentId.set(res.paymentId);
      }
    });

    // Start auto polling
    this.clearPolling();
    this.pollInterval = setInterval(() => {
      this.paymentService.getOrderPaymentStatus(order.id).subscribe(status => {
        if (status && status.status === 'PAID') {
          this.markOrderAsPaid(order, true);
        }
      });
    }, 3000);
  }

  payWithPayosModal(order: ParentOrder): void {
    this.isChecking.set(true);
    this.paymentService.createPayosCheckout(order.id).subscribe({
      next: (res) => {
        this.isChecking.set(false);
        if (res && res.checkoutUrl) {
          this.notification.info('Đang chuyển hướng sang cổng thanh toán PayOS...', 'Chuyển hướng');
          window.location.href = res.checkoutUrl;
        } else {
          this.notification.error('Không nhận được link thanh toán từ PayOS', 'Lỗi');
        }
      },
      error: (err) => {
        this.isChecking.set(false);
        const msg = err.error?.error?.message || err.message || 'Lỗi kết nối PayOS';
        this.notification.error(msg, 'Lỗi PayOS');
      }
    });
  }

  simulateDevPaymentModal(): void {
    const order = this.activePayModalOrder();
    if (order) this.markOrderAsPaid(order, false);
  }

  closePayModal(): void {
    this.clearPolling();
    this.activePayModalOrder.set(null);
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
    const order = this.activePayModalOrder();
    if (!order) return;
    this.isChecking.set(true);

    this.paymentService.getOrderPaymentStatus(order.id).subscribe(status => {
      this.isChecking.set(false);
      if (status && status.status === 'PAID') {
        this.markOrderAsPaid(order, true);
      } else {
        this.notification.info(
          'Đang chờ giao dịch từ SePay... Nếu bạn đã chuyển khoản, vui lòng đợi 5-10 giây để hệ thống nhận diện.',
          'Đang kiểm tra'
        );
      }
    });
  }

  markOrderAsPaid(order: ParentOrder, fromWebhook = false): void {
    if (fromWebhook) {
      this.clearPolling();
      order.status = 'PAID';
      order.paymentStatus = 'SUCCEEDED';
      this.orderService.orders.set([...this.orderService.orders()]);
      this.activePayModalOrder.set(null);
      this.notification.success(`Đơn #${order.orderNumber} đã thanh toán thành công!`, 'Giao dịch hoàn tất');
      return;
    }

    const ref = this.payReference();
    if (!ref || !order.totalVnd) {
      this.notification.info('Đang chờ thông tin thanh toán...', 'Thông báo');
      return;
    }

    this.isChecking.set(true);
    this.paymentService.simulateSepayWebhook(ref, Number(order.totalVnd)).subscribe({
      next: () => {
        this.isChecking.set(false);
        this.clearPolling();
        order.status = 'PAID';
        order.paymentStatus = 'SUCCEEDED';
        this.orderService.orders.set([...this.orderService.orders()]);
        this.activePayModalOrder.set(null);
        this.notification.success(`Đơn #${order.orderNumber} đã được thanh toán và duyệt thành công!`, 'Giao dịch hoàn tất');
      },
      error: (err) => {
        this.isChecking.set(false);
        this.notification.error('Lỗi duyệt thanh toán: ' + (err.message || 'Lỗi server'), 'Lỗi');
      }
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
      }
    });
  }

  private clearPolling(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  ngOnDestroy(): void {
    this.clearPolling();
  }
}

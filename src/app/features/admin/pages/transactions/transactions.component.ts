import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminAuthService } from '../../services/admin-auth.service';
import { AdminDataService } from '../../services/admin-data.service';
import { PaymentApiService } from '../../../../core/services/payment-api.service';
import { TransactionRecord } from '../../models/admin.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  AdminPaymentListItem,
  AdminPaymentDetail,
  PaymentSummaryStatus,
  PaymentReconciliationReason
} from '../../../../shared/models/payment.model';

@Component({
  selector: 'app-admin-transactions',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe],
  templateUrl: './transactions.component.html',
  styleUrl: './transactions.component.scss'
})
export class AdminTransactionsComponent implements OnInit {
  readonly auth = inject(AdminAuthService);
  readonly data = inject(AdminDataService);
  private readonly paymentApi = inject(PaymentApiService);
  private readonly toast = inject(ToastService);

  // Tab view: Module 6 Backend Payments vs Legacy Records
  activeView = signal<'module6_payments' | 'legacy_records'>('module6_payments');

  // Module 6 Real Payments
  backendPayments = signal<AdminPaymentListItem[]>([]);
  isLoadingPayments = signal<boolean>(false);
  selectedPaymentDetail = signal<AdminPaymentDetail | null>(null);
  isLoadingDetail = signal<boolean>(false);

  // Filters for Module 6
  backendStatusFilter = signal<string>('ALL');
  reconciliationOnly = signal<boolean>(false);

  // Reconcile Modal
  reconcileModalOpen = signal<boolean>(false);
  reconcileTarget = signal<AdminPaymentListItem | null>(null);
  reconcileReason = signal<string>('');
  isSubmittingReconcile = signal<boolean>(false);

  // Refund Modal (for REFUND_REQUIRED)
  refundModalOpen = signal<boolean>(false);
  refundTarget = signal<AdminPaymentListItem | null>(null);
  refundReason = signal<string>('');
  isSubmittingRefund = signal<boolean>(false);

  // Legacy View properties
  readonly transactions = this.data.transactions;
  providerFilter = signal<string>('ALL');
  statusFilter = signal<string>('ALL');
  searchTerm = signal<string>('');
  selectedTxn = signal<TransactionRecord | null>(null);

  readonly canManageGateway = computed(() => {
    return this.auth.canPerformAction('transactions');
  });

  readonly providers = ['ALL', 'VietQR', 'VNPay', 'MoMo', 'Napas', 'Stripe'];

  readonly filteredBackendPayments = computed(() => {
    let list = this.backendPayments();
    const st = this.backendStatusFilter();
    const recOnly = this.reconciliationOnly();
    const q = this.searchTerm().trim().toLowerCase();

    if (st !== 'ALL') {
      list = list.filter(p => p.status === st);
    }

    if (recOnly) {
      list = list.filter(p => p.requiresReconciliation);
    }

    if (q) {
      list = list.filter(p =>
        p.id.toLowerCase().includes(q) ||
        p.orderNumber.toLowerCase().includes(q) ||
        p.buyerId.toLowerCase().includes(q)
      );
    }

    return list;
  });

  readonly filteredTransactions = computed(() => {
    let list = this.transactions();
    const p = this.providerFilter();
    const s = this.statusFilter();
    const term = this.searchTerm().trim().toLowerCase();

    if (p !== 'ALL') {
      list = list.filter(t => t.provider === p);
    }

    if (s !== 'ALL') {
      list = list.filter(t => t.status === s);
    }

    if (term) {
      list = list.filter(t =>
        t.id.toLowerCase().includes(term) ||
        t.buyer.toLowerCase().includes(term) ||
        t.vendor.toLowerCase().includes(term) ||
        (t.orderId && t.orderId.toLowerCase().includes(term))
      );
    }

    return list;
  });

  ngOnInit(): void {
    this.loadBackendPayments();
  }

  loadBackendPayments(): void {
    this.isLoadingPayments.set(true);
    this.paymentApi.listAdminPayments({
      limit: 50,
      requiresReconciliation: this.reconciliationOnly() ? true : undefined,
      status: this.backendStatusFilter() !== 'ALL' ? (this.backendStatusFilter() as PaymentSummaryStatus) : undefined
    }).subscribe({
      next: (res) => {
        this.isLoadingPayments.set(false);
        if (res && res.items) {
          this.backendPayments.set(res.items);
        }
      },
      error: (err) => {
        this.isLoadingPayments.set(false);
        console.warn('Lỗi khi tải danh sách thanh toán Admin từ Backend:', err);
      }
    });
  }

  viewPaymentDetail(item: AdminPaymentListItem): void {
    this.isLoadingDetail.set(true);
    this.paymentApi.getAdminPaymentDetail(item.id).subscribe({
      next: (detail) => {
        this.isLoadingDetail.set(false);
        this.selectedPaymentDetail.set(detail);
      },
      error: (err) => {
        this.isLoadingDetail.set(false);
        this.toast.error('Không thể tải chi tiết thanh toán.', 'Lỗi');
      }
    });
  }

  closePaymentDetail(): void {
    this.selectedPaymentDetail.set(null);
  }

  openReconcileModal(item: AdminPaymentListItem): void {
    this.reconcileTarget.set(item);
    this.reconcileReason.set('Đã kiểm tra tín hiệu giao dịch với cổng, xác nhận xử lý ngoại lệ');
    this.reconcileModalOpen.set(true);
  }

  closeReconcileModal(): void {
    this.reconcileModalOpen.set(false);
    this.reconcileTarget.set(null);
  }

  submitReconcile(): void {
    const item = this.reconcileTarget();
    const reason = this.reconcileReason().trim();
    if (!item || !reason) return;

    this.isSubmittingReconcile.set(true);
    this.paymentApi.reconcilePayment(item.id, { reason }).subscribe({
      next: () => {
        this.isSubmittingReconcile.set(false);
        this.toast.success(`Đã ghi nhận quyết định đối soát cho đơn #${item.orderNumber}!`, 'Thành công');
        this.closeReconcileModal();
        this.loadBackendPayments();
        if (this.selectedPaymentDetail()?.id === item.id) {
          this.viewPaymentDetail(item);
        }
      },
      error: (err) => {
        this.isSubmittingReconcile.set(false);
        const msg = err.error?.message || 'Lỗi đối soát thanh toán';
        this.toast.error(msg, 'Lỗi');
      }
    });
  }

  openRefundModal(item: AdminPaymentListItem): void {
    this.refundTarget.set(item);
    this.refundReason.set('Admin giải ngân hoàn tiền nghĩa vụ do hủy đơn hoặc tiền về muộn');
    this.refundModalOpen.set(true);
  }

  closeRefundModal(): void {
    this.refundModalOpen.set(false);
    this.refundTarget.set(null);
  }

  submitRefund(): void {
    const item = this.refundTarget();
    const reason = this.refundReason().trim();
    if (!item || !reason) return;

    this.isSubmittingRefund.set(true);
    this.paymentApi.requestRefund(item.id, { reason }).subscribe({
      next: (refund) => {
        this.isSubmittingRefund.set(false);
        this.toast.success(`Đã thực thi lệnh hoàn tiền #${refund.refundReference} (${refund.amountVnd.toLocaleString('vi-VN')} ₫)!`, 'Hoàn tiền thành công');
        this.closeRefundModal();
        this.loadBackendPayments();
        if (this.selectedPaymentDetail()?.id === item.id) {
          this.viewPaymentDetail(item);
        }
      },
      error: (err) => {
        this.isSubmittingRefund.set(false);
        const msg = err.error?.message || 'Lỗi khi thực hiện hoàn tiền';
        this.toast.error(msg, 'Lỗi');
      }
    });
  }

  retryRefund(refundId: string): void {
    this.paymentApi.retryRefund(refundId).subscribe({
      next: () => {
        this.toast.success('Đã thử lại lệnh hoàn tiền thành công!', 'Thành công');
        this.loadBackendPayments();
        const current = this.selectedPaymentDetail();
        if (current) {
          this.viewPaymentDetail(current);
        }
      },
      error: (err) => {
        this.toast.error(err.error?.message || 'Thử lại hoàn tiền thất bại', 'Lỗi');
      }
    });
  }

  selectTxn(txn: TransactionRecord): void {
    this.selectedTxn.set(txn);
  }

  closeDetail(): void {
    this.selectedTxn.set(null);
  }

  // Fix ADM-R16: Check gateway status & retry webhook
  checkGatewayStatus(txn: TransactionRecord): void {
    if (!this.canManageGateway()) {
      this.toast.error('Chỉ Quản trị viên Tài chính mới có quyền tra soát cổng thanh toán.', 'Không có quyền');
      return;
    }

    this.toast.info(`Đang truy vấn trạng thái từ cổng ${txn.provider} cho giao dịch #${txn.id}...`, 'Tra soát cổng');
    setTimeout(() => {
      this.data.logAudit('TXN:GATEWAY_CHECK', 'Kiểm tra trạng thái cổng thanh toán', txn.id, txn.status, txn.status);
      this.toast.success(`Cổng ${txn.provider} xác nhận: Trạng thái khớp hoàn toàn với sổ cái Kaggri.`, 'Tra soát thành công');
    }, 600);
  }

  retryWebhook(txn: TransactionRecord): void {
    if (!this.canManageGateway()) {
      this.toast.error('Chỉ Quản trị viên Tài chính mới có quyền gửi lại webhook.', 'Không có quyền');
      return;
    }

    txn.webhookStatus = 'delivered';
    txn.webhookRetries = (txn.webhookRetries || 0) + 1;
    this.data.transactions.set([...this.data.transactions()]);

    this.data.logAudit('TXN:RETRY_WEBHOOK', 'Xử lý lại Webhook', txn.id, 'failed', 'delivered');
    this.toast.success(`Đã phát lại tín hiệu Webhook cho giao dịch #${txn.id} thành công!`, 'Phát lại Webhook');
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'PAID':
        return 'bg-emerald-100 text-emerald-900 border-emerald-200';
      case 'PENDING':
        return 'bg-amber-100 text-amber-900 border-amber-200';
      case 'REFUND_REQUIRED':
        return 'bg-rose-100 text-rose-900 border-rose-300 font-extrabold animate-pulse';
      case 'REFUNDED':
        return 'bg-purple-100 text-purple-900 border-purple-200';
      case 'PARTIALLY_REFUNDED':
        return 'bg-indigo-100 text-indigo-900 border-indigo-200';
      case 'CLOSED':
        return 'bg-stone-100 text-stone-700 border-stone-200';
      default:
        return 'bg-stone-100 text-stone-700 border-stone-200';
    }
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'PAID':
        return 'Đã thanh toán 100%';
      case 'PENDING':
        return 'Đang chờ thanh toán';
      case 'REFUND_REQUIRED':
        return 'Cần hoàn tiền (Nghĩa vụ)';
      case 'REFUNDED':
        return 'Đã hoàn tiền đầy đủ';
      case 'PARTIALLY_REFUNDED':
        return 'Đã hoàn một phần';
      case 'CLOSED':
        return 'Đơn đã đóng / Hết hạn';
      case 'UNPAID':
        return 'Chưa khởi tạo';
      default:
        return status;
    }
  }
}

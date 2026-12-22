import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { DebtHoldItem, PayableItem } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import {
  formatFinanceDate,
  formatFinanceDateTime,
  getFinanceLabel,
  handleFinanceApiError,
} from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-payables',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './payables.component.html',
})
export class AdminPayablesComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly financeLabel = getFinanceLabel;

  readonly canAccess = computed(() => this.auth.canAccessModule('finance-payables'));
  readonly canManage = computed(() => this.auth.canPerformAction('finance-payables'));
  readonly canAdjust = computed(() => this.auth.canPerformAction('finance-adjustments'));

  activeTab = signal<'payables' | 'holds'>('payables');

  payables = signal<PayableItem[]>([]);
  total = signal(0);
  page = signal(1);
  totalPages = signal(1);
  vendorIdFilter = signal('');
  statusFilter = signal('');
  loading = signal(false);

  holds = signal<DebtHoldItem[]>([]);
  holdsTotal = signal(0);
  holdsPage = signal(1);
  holdsTotalPages = signal(1);
  holdsLoading = signal(false);

  selectedDetail = signal<any | null>(null);
  detailLoading = signal(false);

  // Create Hold Modal
  holdModalOpen = signal(false);
  holdDisputeId = signal('');
  holdAmountVnd = signal(0);
  holdReason = signal('');
  holdSubmitting = signal(false);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadPayables(1);
    this.loadHolds(1);
  }

  loadPayables(page = 1): void {
    this.page.set(page);
    this.loading.set(true);
    this.debtApi
      .listAdminPayables({
        vendorId: this.vendorIdFilter().trim() || undefined,
        status: this.statusFilter() || undefined,
        page,
        limit: 12,
      })
      .subscribe({
        next: (res) => {
          this.payables.set(res.items || []);
          this.total.set(res.total || 0);
          this.totalPages.set(res.totalPages || 1);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách khoản phải trả nhà cung cấp.');
        },
      });
  }

  loadHolds(page = 1): void {
    this.holdsPage.set(page);
    this.holdsLoading.set(true);
    this.debtApi
      .listAdminHolds({
        vendorId: this.vendorIdFilter().trim() || undefined,
        page,
        limit: 12,
      })
      .subscribe({
        next: (res) => {
          this.holds.set(res.items || []);
          this.holdsTotal.set(res.total || 0);
          this.holdsTotalPages.set(res.totalPages || 1);
          this.holdsLoading.set(false);
        },
        error: (err) => {
          this.holdsLoading.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách khoản tạm giữ.');
        },
      });
  }

  openDetail(id: string): void {
    this.detailLoading.set(true);
    this.debtApi.getAdminPayableDetail(id).subscribe({
      next: (detail) => {
        this.selectedDetail.set(detail);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailLoading.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể tải chi tiết khoản phải trả.');
      },
    });
  }

  closeDetail(): void {
    this.selectedDetail.set(null);
  }

  openCreateHoldModal(payable: any): void {
    this.holdDisputeId.set('');
    this.holdAmountVnd.set(Number(payable.availableAmountVnd || payable.pendingAmountVnd || 0));
    this.holdReason.set('');
    this.holdModalOpen.set(true);
  }

  submitCreateHold(): void {
    const detail = this.selectedDetail();
    if (!detail) return;
    const disputeId = this.holdDisputeId().trim();
    const amount = Number(this.holdAmountVnd());
    const reason = this.holdReason().trim();

    if (!disputeId || amount <= 0 || reason.length < 5) {
      this.toast.warning('Vui lòng nhập mã tranh chấp, số tiền tạm giữ lớn hơn 0 và lý do (tối thiểu 5 ký tự).');
      return;
    }

    this.holdSubmitting.set(true);
    this.debtApi
      .createAdminHold({
        payableId: detail.id,
        disputeId,
        heldAmountVnd: amount,
        reason,
      })
      .subscribe({
        next: () => {
          this.holdSubmitting.set(false);
          this.holdModalOpen.set(false);
          this.toast.success('Đã ghi nhận khoản tiền tạm giữ.');
          this.openDetail(detail.id);
          this.loadPayables(this.page());
          this.loadHolds(1);
        },
        error: (err) => {
          this.holdSubmitting.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tạo lệnh tạm giữ.');
        },
      });
  }

  formatDate(v?: string | null): string {
    return formatFinanceDate(v);
  }

  formatDateTime(v?: string | null): string {
    return formatFinanceDateTime(v);
  }
}

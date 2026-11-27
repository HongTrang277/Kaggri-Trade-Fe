import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { VendorPayoutItem } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import {
  formatFinanceDateTime,
  getStatusBadge,
  handleFinanceApiError,
} from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-payouts',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './payouts.component.html',
})
export class AdminPayoutsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly canAccess = computed(() => this.auth.canAccessModule('finance-payouts'));
  readonly canManage = computed(() => this.auth.canPerformAction('finance-payouts'));

  payouts = signal<VendorPayoutItem[]>([]);
  total = signal(0);
  page = signal(1);
  totalPages = signal(1);
  vendorIdFilter = signal('');
  statusFilter = signal('');
  loading = signal(false);

  // Reconcile modal
  reconcileTarget = signal<VendorPayoutItem | null>(null);
  reconcileOutcome = signal<'SUCCEEDED' | 'FAILED' | 'REVERSED'>('SUCCEEDED');
  reconcileExternalRef = signal('');
  reconcileReason = signal('');
  submitting = signal(false);

  readonly unknownCount = computed(() =>
    this.payouts().filter((p) => p.status === 'UNKNOWN').length,
  );

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadPayouts(1);
  }

  loadPayouts(page = 1): void {
    this.page.set(page);
    this.loading.set(true);
    this.debtApi
      .listAdminPayouts({
        vendorId: this.vendorIdFilter().trim() || undefined,
        status: this.statusFilter() || undefined,
        page,
        limit: 12,
      })
      .subscribe({
        next: (res) => {
          this.payouts.set(res.items || []);
          this.total.set(res.total || 0);
          this.totalPages.set(res.totalPages || 1);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách lệnh chi trả (Payouts).');
        },
      });
  }

  canReconcile(p: VendorPayoutItem): boolean {
    if (!this.canManage()) return false;
    if (p.allowedActions && p.allowedActions.length > 0) {
      return p.allowedActions.includes('RECONCILE');
    }
    return p.status === 'UNKNOWN' || p.status === 'PROCESSING' || p.status === 'CREATED';
  }

  openReconcileModal(p: VendorPayoutItem): void {
    this.reconcileTarget.set(p);
    this.reconcileOutcome.set('SUCCEEDED');
    this.reconcileExternalRef.set(p.externalReference || '');
    this.reconcileReason.set('');
  }

  closeReconcileModal(): void {
    this.reconcileTarget.set(null);
  }

  submitReconcile(): void {
    const target = this.reconcileTarget();
    const reason = this.reconcileReason().trim();
    if (!target) return;
    if (reason.length < 5) {
      this.toast.warning('Vui lòng nhập lý do đối soát kết quả chi trả (tối thiểu 5 ký tự).');
      return;
    }

    this.submitting.set(true);
    this.debtApi
      .reconcileAdminPayout(target.id, {
        version: Number(target.version),
        outcome: this.reconcileOutcome(),
        reason,
        externalReference: this.reconcileExternalRef().trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.reconcileTarget.set(null);
          this.toast.success(`Đã đối soát lệnh chi trả sang trạng thái ${this.reconcileOutcome()}.`);
          this.loadPayouts(this.page());
        },
        error: (err) => {
          this.submitting.set(false);
          this.reconcileTarget.set(null);
          handleFinanceApiError(err, this.toast, 'Không thể đối soát lệnh chi trả.', () => {
            this.loadPayouts(this.page());
          });
        },
      });
  }

  statusBadge(s: string) {
    return getStatusBadge(s);
  }

  formatDateTime(v?: string | null): string {
    return formatFinanceDateTime(v);
  }
}

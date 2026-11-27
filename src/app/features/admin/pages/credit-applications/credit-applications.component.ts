import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { CreditApplicationItem } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import {
  formatFinanceDate,
  formatFinanceDateTime,
  getPaymentModesLabel,
  getStatusBadge,
  handleFinanceApiError,
  percentToBasisPoints,
  toIsoDateInput,
} from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-credit-applications',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './credit-applications.component.html',
})
export class AdminCreditApplicationsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly paymentModesLabel = getPaymentModesLabel;
  readonly toBasisPoints = percentToBasisPoints;

  private readonly scope: 'admin' | 'vendor' = inject(ActivatedRoute).snapshot.data['creditScope'] === 'vendor' ? 'vendor' : 'admin';
  readonly canManage = computed(() => this.scope === 'vendor');
  readonly canAccess = computed(() => this.canManage() || this.auth.canAccessModule('credit-applications'));

  items = signal<CreditApplicationItem[]>([]);
  total = signal(0);
  page = signal(1);
  totalPages = signal(1);
  statusFilter = signal('');
  loading = signal(false);

  selectedApp = signal<any | null>(null);
  detailLoading = signal(false);

  // Approve form state
  approveConfirmOpen = signal(false);
  creditLimitVnd = signal(100000000);
  minUpfrontBps = signal(2000);
  depositOnReceiptAllowed = signal(true);
  minReceiptDepositBps = signal(3000);
  partialCreditAllowed = signal(true);
  fullCreditAllowed = signal(false);
  termDays = signal(30);
  effectiveFrom = signal(toIsoDateInput());
  effectiveTo = signal('');
  overdueBlock = signal(true);
  graceMinutes = signal(0);
  approveReason = signal('');

  // Reject modal state
  rejectModalOpen = signal(false);
  rejectReason = signal('');

  submitting = signal(false);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadList(1);
  }

  loadList(page = 1): void {
    this.page.set(page);
    this.loading.set(true);
    this.debtApi
      .listCreditApplications(this.scope, {
        status: this.statusFilter() || undefined,
        page,
        limit: 12,
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items || []);
          this.total.set(res.total || 0);
          this.totalPages.set(res.totalPages || 1);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách hồ sơ tín dụng.');
        },
      });
  }

  openDetail(id: string): void {
    this.detailLoading.set(true);
    this.debtApi.getCreditApplicationDetail(this.scope, id).subscribe({
      next: (detail) => {
        this.selectedApp.set(detail);
        this.creditLimitVnd.set(Number(detail?.requestedLimitVnd) || 100000000);
        this.minUpfrontBps.set(2000);
        this.depositOnReceiptAllowed.set(true);
        this.minReceiptDepositBps.set(3000);
        this.partialCreditAllowed.set(true);
        this.fullCreditAllowed.set(false);
        this.termDays.set(30);
        this.effectiveFrom.set(toIsoDateInput());
        this.effectiveTo.set('');
        this.overdueBlock.set(true);
        this.graceMinutes.set(0);
        this.approveReason.set('');
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailLoading.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể tải chi tiết hồ sơ xin hạn mức.');
      },
    });
  }

  closeDetail(): void {
    this.selectedApp.set(null);
    this.approveConfirmOpen.set(false);
    this.rejectModalOpen.set(false);
  }

  canReview(app: any): boolean {
    return this.canManage() && (app?.status === 'SUBMITTED' || app?.status === 'UNDER_REVIEW');
  }

  openApproveConfirm(): void {
    if (!this.creditLimitVnd() || this.creditLimitVnd() <= 0) {
      this.toast.warning('Hạn mức phê duyệt phải lớn hơn 0.');
      return;
    }
    if (!this.termDays() || this.termDays() <= 0) {
      this.toast.warning('Kỳ hạn nợ phải lớn hơn 0.');
      return;
    }
    this.approveConfirmOpen.set(true);
  }

  submitApprove(): void {
    const app = this.selectedApp();
    if (!app) return;
    this.submitting.set(true);
    this.debtApi
      .approveCreditApplication(app.id, {
        version: Number(app.version),
        creditLimitVnd: Number(this.creditLimitVnd()),
        minUpfrontBps: Number(this.minUpfrontBps()),
        depositOnReceiptAllowed: this.depositOnReceiptAllowed(),
        minReceiptDepositBps: Number(this.minReceiptDepositBps()),
        partialCreditAllowed: this.partialCreditAllowed(),
        fullCreditAllowed: this.fullCreditAllowed(),
        termDays: Number(this.termDays()),
        effectiveFrom: new Date(this.effectiveFrom()).toISOString(),
        effectiveTo: this.effectiveTo() ? new Date(this.effectiveTo()).toISOString() : undefined,
        overdueBlock: this.overdueBlock(),
        graceMinutes: Number(this.graceMinutes()),
        reason: this.approveReason().trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.approveConfirmOpen.set(false);
          this.toast.success('Đã phê duyệt hồ sơ và cấp hạn mức cho người mua.');
          this.openDetail(app.id);
          this.loadList(this.page());
        },
        error: (err) => {
          this.submitting.set(false);
          this.approveConfirmOpen.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể phê duyệt hồ sơ tín dụng.', () => {
            this.openDetail(app.id);
            this.loadList(this.page());
          });
        },
      });
  }

  openRejectModal(): void {
    this.rejectReason.set('');
    this.rejectModalOpen.set(true);
  }

  submitReject(): void {
    const app = this.selectedApp();
    const reason = this.rejectReason().trim();
    if (!app) return;
    if (reason.length < 5) {
      this.toast.warning('Vui lòng nhập lý do từ chối cụ thể (tối thiểu 5 ký tự).');
      return;
    }
    this.submitting.set(true);
    this.debtApi
      .rejectCreditApplication(app.id, {
        version: Number(app.version),
        reason,
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.rejectModalOpen.set(false);
          this.toast.warning('Đã từ chối hồ sơ xin hạn mức tín dụng.');
          this.openDetail(app.id);
          this.loadList(this.page());
        },
        error: (err) => {
          this.submitting.set(false);
          this.rejectModalOpen.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể từ chối hồ sơ tín dụng.', () => {
            this.openDetail(app.id);
            this.loadList(this.page());
          });
        },
      });
  }

  statusBadge(status: string) {
    return getStatusBadge(status);
  }

  formatDate(v?: string | null): string {
    return formatFinanceDate(v);
  }

  formatDateTime(v?: string | null): string {
    return formatFinanceDateTime(v);
  }
}

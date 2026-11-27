import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { CreditBudget } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import {
  formatFinanceDate,
  formatFinanceDateTime,
  getStatusBadge,
  handleFinanceApiError,
  toIsoDateInput,
} from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-credit-accounts',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './credit-accounts.component.html',
})
export class AdminCreditAccountsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly canAccess = computed(() => this.auth.canAccessModule('credit-accounts'));
  readonly canManage = computed(() => this.auth.canPerformAction('credit-accounts'));

  activeTab = signal<'accounts' | 'budget'>('accounts');

  // Accounts list
  accounts = signal<any[]>([]);
  total = signal(0);
  page = signal(1);
  totalPages = signal(1);
  statusFilter = signal('');
  buyerIdFilter = signal('');
  loading = signal(false);

  // Selected account detail
  selectedAccount = signal<any | null>(null);
  detailLoading = signal(false);

  // Action modal (SUSPEND | REACTIVATE | NEW_POLICY)
  actionModalOpen = signal(false);
  actionType = signal<'SUSPEND' | 'REACTIVATE' | 'NEW_POLICY'>('SUSPEND');
  actionReason = signal('');
  submitting = signal(false);

  // NEW_POLICY fields
  policyLimitVnd = signal(100000000);
  policyMinUpfrontBps = signal(2000);
  policyDepositOnReceiptAllowed = signal(true);
  policyMinReceiptDepositBps = signal(3000);
  policyPartialCreditAllowed = signal(true);
  policyFullCreditAllowed = signal(false);
  policyTermDays = signal(30);
  policyEffectiveFrom = signal(toIsoDateInput());
  policyEffectiveTo = signal('');
  policyOverdueBlock = signal(true);
  policyGraceMinutes = signal(0);

  // Global Budget (A05)
  budget = signal<CreditBudget | null>(null);
  budgetLoading = signal(false);
  budgetLimitInput = signal(0);
  budgetEnabledInput = signal(true);
  budgetReasonInput = signal('');
  budgetConfirmOpen = signal(false);
  budgetSaving = signal(false);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadAccounts(1);
    this.loadBudget();
  }

  switchTab(tab: 'accounts' | 'budget'): void {
    this.activeTab.set(tab);
    if (tab === 'budget' && isPlatformBrowser(this.platformId)) {
      this.loadBudget();
    }
  }

  loadAccounts(page = 1): void {
    this.page.set(page);
    this.loading.set(true);
    this.debtApi
      .listAdminCreditAccounts({
        status: this.statusFilter() || undefined,
        buyerId: this.buyerIdFilter().trim() || undefined,
        page,
        limit: 12,
      })
      .subscribe({
        next: (res) => {
          this.accounts.set(res.items || []);
          this.total.set(res.total || 0);
          this.totalPages.set(res.totalPages || 1);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách tài khoản tín dụng.');
        },
      });
  }

  openDetail(id: string): void {
    this.detailLoading.set(true);
    this.debtApi.getAdminCreditAccountDetail(id).subscribe({
      next: (detail) => {
        this.selectedAccount.set(detail);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailLoading.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể tải chi tiết tài khoản tín dụng.');
      },
    });
  }

  closeDetail(): void {
    this.selectedAccount.set(null);
  }

  openActionModal(action: 'SUSPEND' | 'REACTIVATE' | 'NEW_POLICY'): void {
    const acc = this.selectedAccount();
    if (!acc) return;
    this.actionType.set(action);
    this.actionReason.set('');

    if (action === 'NEW_POLICY') {
      const p = acc.policy || acc.activePolicy || {};
      this.policyLimitVnd.set(Number(p.creditLimitVnd || acc.creditLimitVnd || 100000000));
      this.policyMinUpfrontBps.set(Number(p.minUpfrontBps ?? 2000));
      this.policyDepositOnReceiptAllowed.set(p.depositOnReceiptAllowed ?? true);
      this.policyMinReceiptDepositBps.set(Number(p.minReceiptDepositBps ?? 3000));
      this.policyPartialCreditAllowed.set(p.partialCreditAllowed ?? true);
      this.policyFullCreditAllowed.set(p.fullCreditAllowed ?? false);
      this.policyTermDays.set(Number(p.termDays ?? 30));
      this.policyEffectiveFrom.set(toIsoDateInput());
      this.policyEffectiveTo.set('');
      this.policyOverdueBlock.set(p.overdueBlock ?? true);
      this.policyGraceMinutes.set(Number(p.graceMinutes ?? 0));
    }

    this.actionModalOpen.set(true);
  }

  submitAccountAction(): void {
    const acc = this.selectedAccount();
    const reason = this.actionReason().trim();
    if (!acc) return;
    if (reason.length < 5) {
      this.toast.warning('Vui lòng nhập lý do thao tác (tối thiểu 5 ký tự).');
      return;
    }

    const payload: any = {
      version: Number(acc.version),
      action: this.actionType(),
      reason,
    };

    if (this.actionType() === 'NEW_POLICY') {
      payload.policy = {
        creditLimitVnd: Number(this.policyLimitVnd()),
        minUpfrontBps: Number(this.policyMinUpfrontBps()),
        depositOnReceiptAllowed: this.policyDepositOnReceiptAllowed(),
        minReceiptDepositBps: Number(this.policyMinReceiptDepositBps()),
        partialCreditAllowed: this.policyPartialCreditAllowed(),
        fullCreditAllowed: this.policyFullCreditAllowed(),
        termDays: Number(this.policyTermDays()),
        effectiveFrom: new Date(this.policyEffectiveFrom()).toISOString(),
        effectiveTo: this.policyEffectiveTo() ? new Date(this.policyEffectiveTo()).toISOString() : undefined,
        overdueBlock: this.policyOverdueBlock(),
        graceMinutes: Number(this.policyGraceMinutes()),
      };
    }

    this.submitting.set(true);
    this.debtApi.updateAdminCreditAccount(acc.id, payload).subscribe({
      next: () => {
        this.submitting.set(false);
        this.actionModalOpen.set(false);
        this.toast.success(`Đã cập nhật tài khoản tín dụng (${this.actionType()}).`);
        this.openDetail(acc.id);
        this.loadAccounts(this.page());
      },
      error: (err) => {
        this.submitting.set(false);
        this.actionModalOpen.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể cập nhật tài khoản tín dụng.', () => {
          this.openDetail(acc.id);
          this.loadAccounts(this.page());
        });
      },
    });
  }

  // A05: Global Credit Budget
  loadBudget(): void {
    this.budgetLoading.set(true);
    this.debtApi.getAdminCreditBudget().subscribe({
      next: (res) => {
        this.budget.set(res);
        this.budgetLimitInput.set(Number(res.limitAmountVnd) || 0);
        this.budgetEnabledInput.set(Boolean(res.enabled));
        this.budgetReasonInput.set('');
        this.budgetLoading.set(false);
      },
      error: (err) => {
        this.budgetLoading.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể tải ngân sách tín dụng toàn sàn.');
      },
    });
  }

  openBudgetConfirm(): void {
    if (this.budgetReasonInput().trim().length < 5) {
      this.toast.warning('Vui lòng nhập lý do điều chỉnh ngân sách (tối thiểu 5 ký tự).');
      return;
    }
    this.budgetConfirmOpen.set(true);
  }

  submitUpdateBudget(): void {
    const b = this.budget();
    if (!b) return;
    this.budgetSaving.set(true);
    this.debtApi
      .updateAdminCreditBudget({
        version: Number(b.version),
        limitAmountVnd: Number(this.budgetLimitInput()),
        enabled: this.budgetEnabledInput(),
        reason: this.budgetReasonInput().trim(),
      })
      .subscribe({
        next: (updated) => {
          this.budgetSaving.set(false);
          this.budgetConfirmOpen.set(false);
          this.budget.set(updated);
          this.budgetReasonInput.set('');
          this.toast.success('Đã cập nhật ngân sách tín dụng toàn sàn.');
        },
        error: (err) => {
          this.budgetSaving.set(false);
          this.budgetConfirmOpen.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể cập nhật ngân sách tín dụng.', () => {
            this.loadBudget();
          });
        },
      });
  }

  policyList(acc: any): any[] {
    return acc?.policyHistory || acc?.policies || (acc?.policy ? [acc.policy] : []);
  }

  statusBadge(s: string) {
    return getStatusBadge(s);
  }

  formatDate(v?: string | null): string {
    return formatFinanceDate(v);
  }

  formatDateTime(v?: string | null): string {
    return formatFinanceDateTime(v);
  }
}

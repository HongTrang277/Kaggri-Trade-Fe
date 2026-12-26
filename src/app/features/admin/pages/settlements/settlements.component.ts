import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { SettlementDetail, SettlementItemSummary } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import {
  formatFinanceDate,
  formatFinanceDateTime,
  getFinanceLabel,
  getStatusBadge,
  handleFinanceApiError,
  toIsoDateInput,
} from '../../utils/admin-finance.utils';

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `payout-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

@Component({
  selector: 'app-admin-settlements',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './settlements.component.html',
  styleUrl: './settlements.component.scss',
})
export class AdminSettlementsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly financeLabel = getFinanceLabel;

  readonly canAccess = computed(() => this.auth.canAccessModule('settlements'));
  readonly canManage = computed(() => this.auth.canPerformAction('settlements'));

  settlements = signal<SettlementItemSummary[]>([]);
  total = signal(0);
  page = signal(1);
  totalPages = signal(1);
  vendorIdFilter = signal('');
  statusFilter = signal('');
  loading = signal(false);

  selectedDetail = signal<SettlementDetail | null>(null);
  detailLoading = signal(false);

  // Create settlement modal
  createModalOpen = signal(false);
  createVendorId = signal('');
  createPeriodStart = signal(toIsoDateInput(new Date(Date.now() - 15 * 86400000).toISOString()));
  createPeriodEnd = signal(toIsoDateInput());
  creating = signal(false);

  // Confirm Calculate / Finalize modal
  stepConfirmOpen = signal(false);
  stepAction = signal<'CALCULATE' | 'FINALIZE'>('CALCULATE');
  actionBusy = signal(false);

  // Initiate Payout modal
  payoutModalOpen = signal(false);
  payoutAmountVnd = signal(0);
  payoutBankAccountId = signal('');
  payoutIdempotencyKey = signal('');

  // Debt Agreement (G3) modal
  agreementModalOpen = signal(false);
  agreementType = signal<'G3_A' | 'G3_B' | 'G3_C'>('G3_A');
  agreementReason = signal('');

  readonly hasHoldWarning = computed(() => {
    const d = this.selectedDetail();
    if (!d) return false;
    return d.heldAfterFinalizationVnd > 0 || (d.items || []).some((it) => it.reservedAmountVnd > 0);
  });

  readonly isLockedAfterFinalized = computed(() => {
    const d = this.selectedDetail();
    if (!d) return true;
    return d.status === 'FINALIZED' || d.status === 'PAID' || d.status === 'RECONCILED';
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadList(1);
  }

  loadList(page = 1): void {
    this.page.set(page);
    this.loading.set(true);
    this.debtApi
      .listAdminSettlements({
        vendorId: this.vendorIdFilter().trim() || undefined,
        status: this.statusFilter() || undefined,
        page,
        limit: 12,
      })
      .subscribe({
        next: (res) => {
          this.settlements.set(res.items || []);
          this.total.set(res.total || 0);
          this.totalPages.set(res.totalPages || 1);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách kỳ đối soát.');
        },
      });
  }

  selectSettlement(id: string): void {
    this.detailLoading.set(true);
    this.debtApi.getAdminSettlementDetail(id).subscribe({
      next: (detail) => {
        this.selectedDetail.set(detail);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailLoading.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể tải chi tiết kỳ đối soát.');
      },
    });
  }

  // Create period
  openCreateModal(): void {
    this.createVendorId.set('');
    this.createModalOpen.set(true);
  }

  submitCreatePeriod(): void {
    const vendorId = this.createVendorId().trim();
    if (!vendorId || !this.createPeriodStart() || !this.createPeriodEnd()) {
      this.toast.warning('Vui lòng nhập mã nhà cung cấp, ngày bắt đầu và ngày kết thúc kỳ.');
      return;
    }
    this.creating.set(true);
    this.debtApi
      .createAdminSettlement({
        vendorId,
        periodStart: new Date(this.createPeriodStart() + 'T00:00:00.000Z').toISOString(),
        periodEnd: new Date(this.createPeriodEnd() + 'T23:59:59.000Z').toISOString(),
      })
      .subscribe({
        next: (created) => {
          this.creating.set(false);
          this.createModalOpen.set(false);
          this.toast.success('Đã tạo bản nháp kỳ đối soát.');
          this.loadList(1);
          if (created?.id) this.selectSettlement(created.id);
        },
        error: (err) => {
          this.creating.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tạo kỳ đối soát.');
        },
      });
  }

  // Calculate / Finalize
  canCalculate(d: SettlementDetail): boolean {
    if (!this.canManage() || this.isLockedAfterFinalized()) return false;
    if (d.allowedActions && d.allowedActions.length > 0) {
      return d.allowedActions.includes('CALCULATE');
    }
    return d.status === 'DRAFT' || d.status === 'CALCULATED';
  }

  canFinalize(d: SettlementDetail): boolean {
    if (!this.canManage() || this.isLockedAfterFinalized()) return false;
    if (d.allowedActions && d.allowedActions.length > 0) {
      return d.allowedActions.includes('FINALIZE');
    }
    return d.status === 'CALCULATED' || d.status === 'UNDER_REVIEW';
  }

  canInitiatePayout(d: SettlementDetail): boolean {
    if (!this.canManage()) return false;
    if (d.allowedActions && d.allowedActions.length > 0) {
      return d.allowedActions.includes('PAYOUT') || d.allowedActions.includes('INITIATE_PAYOUT');
    }
    return d.status === 'FINALIZED' && d.remainingPayableVnd > 0;
  }

  openStepConfirm(action: 'CALCULATE' | 'FINALIZE'): void {
    this.stepAction.set(action);
    this.stepConfirmOpen.set(true);
  }

  submitStepAction(): void {
    const detail = this.selectedDetail();
    if (!detail) return;
    this.actionBusy.set(true);

    const req$ =
      this.stepAction() === 'CALCULATE'
        ? this.debtApi.calculateAdminSettlement(detail.id, detail.revision)
        : this.debtApi.finalizeAdminSettlement(detail.id, detail.revision);

    req$.subscribe({
      next: (updated) => {
        this.actionBusy.set(false);
        this.stepConfirmOpen.set(false);
        this.selectedDetail.set(updated);
        this.loadList(this.page());
        this.toast.success(
          this.stepAction() === 'CALCULATE'
            ? 'Đã tính toán số liệu kỳ đối soát.'
            : 'Đã chốt kỳ đối soát.',
        );
      },
      error: (err) => {
        this.actionBusy.set(false);
        this.stepConfirmOpen.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể thực hiện bước đối soát.', () => {
          this.selectSettlement(detail.id);
          this.loadList(this.page());
        });
      },
    });
  }

  // Initiate Payout with Idempotency-Key
  openPayoutModal(): void {
    const d = this.selectedDetail();
    if (!d) return;
    this.payoutAmountVnd.set(Number(d.remainingPayableVnd) || 0);
    this.payoutBankAccountId.set('');
    this.payoutIdempotencyKey.set(generateIdempotencyKey());
    this.payoutModalOpen.set(true);
  }

  submitInitiatePayout(): void {
    const d = this.selectedDetail();
    if (!d) return;
    const amt = Number(this.payoutAmountVnd());
    if (amt <= 0) {
      this.toast.warning('Số tiền chi trả phải lớn hơn 0.');
      return;
    }

    this.actionBusy.set(true);
    this.debtApi
      .initiateAdminPayout(
        d.id,
        {
          revision: Number(d.revision),
          amountVnd: amt,
          bankAccountId: this.payoutBankAccountId().trim() || undefined,
        },
        this.payoutIdempotencyKey(),
      )
      .subscribe({
        next: () => {
          this.actionBusy.set(false);
          this.payoutModalOpen.set(false);
          this.toast.success('Đã khởi tạo lệnh chi trả cho Nhà cung cấp.');
          this.selectSettlement(d.id);
          this.loadList(this.page());
        },
        error: (err) => {
          this.actionBusy.set(false);
          this.payoutModalOpen.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể khởi tạo lệnh chi trả.', () => {
            this.selectSettlement(d.id);
            this.loadList(this.page());
          });
        },
      });
  }

  // G3 Agreement
  openAgreementModal(): void {
    this.agreementType.set('G3_A');
    this.agreementReason.set('');
    this.agreementModalOpen.set(true);
  }

  submitCreateAgreement(): void {
    const d = this.selectedDetail();
    const reason = this.agreementReason().trim();
    if (!d) return;
    if (reason.length < 5) {
      this.toast.warning('Vui lòng nhập lý do tạo biên bản thỏa thuận (tối thiểu 5 ký tự).');
      return;
    }

    this.actionBusy.set(true);
    this.debtApi
      .createAdminDebtAgreement(d.id, {
        revision: Number(d.revision),
        type: this.agreementType(),
        reason,
      })
      .subscribe({
        next: () => {
          this.actionBusy.set(false);
          this.agreementModalOpen.set(false);
          this.toast.success('Đã tạo biên bản đối soát. Nhà cung cấp ký trước, sau đó Kaggri ký tại trang Ký tài liệu.');
          this.selectSettlement(d.id);
        },
        error: (err) => {
          this.actionBusy.set(false);
          this.agreementModalOpen.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tạo biên bản đối soát.', () => {
            this.selectSettlement(d.id);
          });
        },
      });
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

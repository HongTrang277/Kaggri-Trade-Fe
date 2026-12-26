import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import {
  DebtHoldItem,
  DebtLedgerEntryItem,
  PayableItem,
  SettlementDetail,
  SettlementItemSummary,
  VendorBankAccountItem,
  VendorDebtSummary,
  VendorPayoutItem,
} from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  describeDebtEntryType,
  describeDebtReferenceType,
  extractApiError,
  formatDebtMessage,
} from '../../../buyer/utils/debt-labels';

export type VendorFinanceTab = 'overview' | 'payables' | 'holds' | 'settlements' | 'payouts';

@Component({
  selector: 'app-vendor-settlement',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe],
  templateUrl: './settlement.component.html',
  styleUrl: './settlement.component.scss',
})
export class VendorSettlementComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  activeTab = signal<VendorFinanceTab>('overview');

  // V01: Summary
  summary = signal<VendorDebtSummary | null>(null);
  summaryLoading = signal(false);
  summaryError = signal<string | null>(null);

  // V02: Payables & Ledger
  payables = signal<PayableItem[]>([]);
  payablesTotal = signal(0);
  payablesPage = signal(1);
  payablesTotalPages = signal(1);
  payablesStatusFilter = signal('');
  payablesLoading = signal(false);

  ledgerEntries = signal<DebtLedgerEntryItem[]>([]);
  ledgerTotal = signal(0);
  ledgerPage = signal(1);
  ledgerTotalPages = signal(1);
  ledgerFrom = signal('');
  ledgerTo = signal('');
  ledgerType = signal('');
  ledgerVendorOrderId = signal('');
  ledgerLoading = signal(false);

  // V03: Holds
  holds = signal<DebtHoldItem[]>([]);
  holdsLoading = signal(false);

  // V04-V05: Settlements & Detail
  settlements = signal<SettlementItemSummary[]>([]);
  settlementsTotal = signal(0);
  settlementsPage = signal(1);
  settlementsTotalPages = signal(1);
  settlementsStatusFilter = signal('');
  settlementsLoading = signal(false);

  selectedSettlement = signal<SettlementDetail | null>(null);
  settlementDetailLoading = signal(false);

  confirmModalOpen = signal(false);
  disputeModalOpen = signal(false);
  disputeReason = signal('');
  selectedDisputeItemIds = signal<string[]>([]);
  settlementActionBusy = signal(false);

  // V06: Payouts & Masked Bank Accounts
  payouts = signal<VendorPayoutItem[]>([]);
  payoutsTotal = signal(0);
  payoutsPage = signal(1);
  payoutsTotalPages = signal(1);
  payoutsStatusFilter = signal('');
  payoutsLoading = signal(false);

  bankAccounts = signal<VendorBankAccountItem[]>([]);
  bankAccountsLoading = signal(false);
  showAddBankModal = signal(false);
  bankSaving = signal(false);
  newBankName = signal('');
  newAccountHolder = signal('');
  newAccountNumber = signal('');
  newBankIsDefault = signal(true);

  readonly describeDebtEntryType = describeDebtEntryType;
  readonly describeDebtReferenceType = describeDebtReferenceType;
  readonly formatDebtMessage = formatDebtMessage;

  readonly payableStatusLabels: Record<string, string> = {
    OPEN: 'Đang theo dõi',
    CLOSED: 'Đã hoàn tất',
    VOIDED: 'Đã hủy',
  };

  readonly bucketLabels: Record<string, string> = {
    PENDING: 'Chờ đủ điều kiện đối soát',
    HELD: 'Đang tạm giữ',
    AVAILABLE: 'Sẵn sàng đối soát',
    FINALIZED_UNPAID: 'Đã chốt, chờ chi trả',
    PAID: 'Đã chi trả',
  };

  readonly agreementStatusLabels: Record<string, string> = {
    DRAFT: 'Bản nháp',
    PENDING_SIGNATURE: 'Chờ ký xác nhận',
    EFFECTIVE: 'Có hiệu lực',
    CANCELLED: 'Đã hủy',
  };

  readonly ledgerEntryTypes = [
    'AP_RECOGNIZED',
    'AP_BUCKET_TRANSFER',
    'AP_ADJUSTMENT_INCREASE',
    'AP_ADJUSTMENT_DECREASE',
    'AP_PAYOUT_APPLIED',
    'AP_PAYOUT_REVERSED',
  ];

  readonly hasUnknownPayout = computed(() =>
    this.payouts().some((p) => p.status === 'UNKNOWN'),
  );

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadSummary();
    this.loadHolds();
    this.loadSettlements();
    this.loadBankAccounts();
  }

  switchTab(tab: VendorFinanceTab): void {
    this.activeTab.set(tab);
    if (!isPlatformBrowser(this.platformId)) return;
    if (tab === 'overview' && !this.summary()) this.loadSummary();
    if (tab === 'payables') {
      if (this.payables().length === 0) this.loadPayables();
      if (this.ledgerEntries().length === 0) this.loadLedger();
    }
    if (tab === 'holds') this.loadHolds();
    if (tab === 'settlements') this.loadSettlements();
    if (tab === 'payouts') {
      this.loadPayouts();
      this.loadBankAccounts();
    }
  }

  // ==============================================================
  // V01: SUMMARY
  // ==============================================================

  loadSummary(): void {
    this.summaryLoading.set(true);
    this.summaryError.set(null);
    this.debtApi.getVendorDebtsSummary().subscribe({
      next: (data) => {
        this.summary.set(data);
        this.summaryLoading.set(false);
      },
      error: (err) => {
        this.summaryLoading.set(false);
        this.summaryError.set(extractApiError(err, 'Không thể tải tổng quan công nợ.').message);
      },
    });
  }

  // ==============================================================
  // V02: PAYABLES & LEDGER
  // ==============================================================

  loadPayables(page = 1): void {
    this.payablesPage.set(page);
    this.payablesLoading.set(true);
    this.debtApi
      .listVendorPayables({
        status: this.payablesStatusFilter() || undefined,
        page,
        limit: 10,
      })
      .subscribe({
        next: (res) => {
          this.payables.set(res.items || []);
          this.payablesTotal.set(res.total || 0);
          this.payablesTotalPages.set(res.totalPages || 1);
          this.payablesLoading.set(false);
        },
        error: (err) => {
          this.payablesLoading.set(false);
          this.toast.error(extractApiError(err, 'Không thể tải danh sách khoản phải trả.').message);
        },
      });
  }

  loadLedger(page = 1): void {
    this.ledgerPage.set(page);
    this.ledgerLoading.set(true);
    this.debtApi
      .listVendorLedger({
        from: this.ledgerFrom() || undefined,
        to: this.ledgerTo() || undefined,
        type: this.ledgerType().trim() || undefined,
        vendorOrderId: this.ledgerVendorOrderId().trim() || undefined,
        page,
        limit: 15,
      })
      .subscribe({
        next: (res) => {
          this.ledgerEntries.set(res.items || []);
          this.ledgerTotal.set(res.total || 0);
          this.ledgerTotalPages.set(res.totalPages || 1);
          this.ledgerLoading.set(false);
        },
        error: (err) => {
          this.ledgerLoading.set(false);
          this.toast.error(extractApiError(err, 'Không thể tải lịch sử thay đổi công nợ.').message);
        },
      });
  }

  resetLedgerFilters(): void {
    this.ledgerFrom.set('');
    this.ledgerTo.set('');
    this.ledgerType.set('');
    this.ledgerVendorOrderId.set('');
    this.loadLedger(1);
  }

  // ==============================================================
  // V03: HOLDS
  // ==============================================================

  loadHolds(): void {
    this.holdsLoading.set(true);
    this.debtApi.listVendorHolds().subscribe({
      next: (data) => {
        this.holds.set(data || []);
        this.holdsLoading.set(false);
      },
      error: (err) => {
        this.holdsLoading.set(false);
        this.toast.error(extractApiError(err, 'Không thể tải danh sách tạm giữ.').message);
      },
    });
  }

  // ==============================================================
  // V04-V05: SETTLEMENTS & REVIEW ACTIONS
  // ==============================================================

  loadSettlements(page = 1): void {
    this.settlementsPage.set(page);
    this.settlementsLoading.set(true);
    this.debtApi
      .listVendorSettlements({
        status: this.settlementsStatusFilter() || undefined,
        page,
        limit: 10,
      })
      .subscribe({
        next: (res) => {
          this.settlements.set(res.items || []);
          this.settlementsTotal.set(res.total || 0);
          this.settlementsTotalPages.set(res.totalPages || 1);
          this.settlementsLoading.set(false);
        },
        error: (err) => {
          this.settlementsLoading.set(false);
          this.toast.error(extractApiError(err, 'Không thể tải danh sách kỳ đối soát.').message);
        },
      });
  }

  openSettlementDetail(id: string): void {
    this.settlementDetailLoading.set(true);
    this.debtApi.getVendorSettlementDetail(id).subscribe({
      next: (detail) => {
        this.selectedSettlement.set(detail);
        this.settlementDetailLoading.set(false);
      },
      error: (err) => {
        this.settlementDetailLoading.set(false);
        this.toast.error(extractApiError(err, 'Không thể tải chi tiết bảng kê đối soát.').message);
      },
    });
  }

  closeSettlementDetail(): void {
    this.selectedSettlement.set(null);
  }

  canConfirmSettlement(s: SettlementDetail): boolean {
    if (s.allowedActions && s.allowedActions.length > 0) {
      return s.allowedActions.includes('CONFIRM');
    }
    return s.status === 'UNDER_REVIEW';
  }

  canDisputeSettlement(s: SettlementDetail): boolean {
    if (s.allowedActions && s.allowedActions.length > 0) {
      return s.allowedActions.includes('DISPUTE');
    }
    return s.status === 'UNDER_REVIEW';
  }

  openConfirmModal(): void {
    this.confirmModalOpen.set(true);
  }

  closeConfirmModal(): void {
    this.confirmModalOpen.set(false);
  }

  submitConfirmSettlement(): void {
    const detail = this.selectedSettlement();
    if (!detail) return;
    this.settlementActionBusy.set(true);
    this.debtApi.confirmVendorSettlement(detail.id, detail.revision).subscribe({
      next: (updated) => {
        this.settlementActionBusy.set(false);
        this.confirmModalOpen.set(false);
        this.selectedSettlement.set(updated);
        this.loadSettlements(this.settlementsPage());
        this.toast.success(
          'Đã xác nhận bảng kê đối soát.',
          'Xác nhận thành công',
        );
      },
      error: (err) => this.handleSettlementActionError(err, detail.id, () => this.confirmModalOpen.set(false)),
    });
  }

  openDisputeModal(): void {
    this.disputeReason.set('');
    this.selectedDisputeItemIds.set([]);
    this.disputeModalOpen.set(true);
  }

  closeDisputeModal(): void {
    this.disputeModalOpen.set(false);
  }

  toggleDisputeItem(itemId: string): void {
    const current = this.selectedDisputeItemIds();
    if (current.includes(itemId)) {
      this.selectedDisputeItemIds.set(current.filter((id) => id !== itemId));
    } else {
      this.selectedDisputeItemIds.set([...current, itemId]);
    }
  }

  submitDisputeSettlement(): void {
    const detail = this.selectedSettlement();
    const reason = this.disputeReason().trim();
    if (!detail) return;
    if (reason.length < 5) {
      this.toast.warning('Vui lòng nhập lý do chênh lệch cụ thể (tối thiểu 5 ký tự).', 'Thiếu lý do');
      return;
    }

    this.settlementActionBusy.set(true);
    this.debtApi
      .disputeVendorSettlement(detail.id, {
        revision: detail.revision,
        reason,
        itemIds: this.selectedDisputeItemIds().length > 0 ? this.selectedDisputeItemIds() : undefined,
      })
      .subscribe({
        next: (updated) => {
          this.settlementActionBusy.set(false);
          this.disputeModalOpen.set(false);
          this.selectedSettlement.set(updated);
          this.loadSettlements(this.settlementsPage());
          this.toast.warning(
            'Đã gửi phản hồi chênh lệch tới Bộ phận Tài chính Kaggri.',
            'Đã ghi nhận phản hồi',
          );
        },
        error: (err) =>
          this.handleSettlementActionError(err, detail.id, () => this.disputeModalOpen.set(false)),
      });
  }

  private handleSettlementActionError(err: any, settlementId: string, closeModal: () => void): void {
    this.settlementActionBusy.set(false);
    const code = err?.error?.code;
    if (err?.status === 409 || code === 'STALE_VERSION') {
      closeModal();
      this.toast.warning(
        'Bảng kê vừa thay đổi. Đang tải phiên bản mới nhất.',
        'Dữ liệu đã thay đổi',
      );
      this.openSettlementDetail(settlementId);
      this.loadSettlements(this.settlementsPage());
      return;
    }
    if (err?.status === 403 || code === 'FORBIDDEN') {
      this.toast.error('Bạn không có quyền thực hiện thao tác này.', 'Không đủ quyền');
      return;
    }
    this.toast.error(extractApiError(err, 'Không thể xử lý yêu cầu đối soát.').message);
  }

  // ==============================================================
  // V06: PAYOUTS & MASKED BANK ACCOUNTS
  // ==============================================================

  loadPayouts(page = 1): void {
    this.payoutsPage.set(page);
    this.payoutsLoading.set(true);
    this.debtApi
      .listVendorPayouts({
        status: this.payoutsStatusFilter() || undefined,
        page,
        limit: 10,
      })
      .subscribe({
        next: (res) => {
          this.payouts.set(res.items || []);
          this.payoutsTotal.set(res.total || 0);
          this.payoutsTotalPages.set(res.totalPages || 1);
          this.payoutsLoading.set(false);
        },
        error: (err) => {
          this.payoutsLoading.set(false);
          this.toast.error(extractApiError(err, 'Không thể tải lịch sử chi trả.').message);
        },
      });
  }

  loadBankAccounts(): void {
    this.bankAccountsLoading.set(true);
    this.debtApi.listVendorBankAccounts().subscribe({
      next: (list) => {
        this.bankAccounts.set(list || []);
        this.bankAccountsLoading.set(false);
      },
      error: () => {
        this.bankAccountsLoading.set(false);
      },
    });
  }

  openAddBankModal(): void {
    this.newBankName.set('');
    this.newAccountHolder.set('');
    this.newAccountNumber.set('');
    this.newBankIsDefault.set(this.bankAccounts().length === 0);
    this.showAddBankModal.set(true);
  }

  closeAddBankModal(): void {
    this.newAccountNumber.set('');
    this.showAddBankModal.set(false);
  }

  submitAddBankAccount(): void {
    const bankName = this.newBankName().trim();
    const accountHolder = this.newAccountHolder().trim().toUpperCase();
    const accountNumber = this.newAccountNumber().replace(/\s+/g, '');

    if (!bankName || !accountHolder || accountNumber.length < 6) {
      this.toast.warning('Vui lòng nhập đầy đủ Tên ngân hàng, Chủ tài khoản và Số tài khoản hợp lệ.');
      return;
    }

    this.bankSaving.set(true);
    this.debtApi
      .createVendorBankAccount({
        bankName,
        accountHolder,
        accountNumber,
        isDefault: this.newBankIsDefault(),
      })
      .subscribe({
        next: () => {
          this.bankSaving.set(false);
          this.newAccountNumber.set('');
          this.showAddBankModal.set(false);
          this.loadBankAccounts();
          this.toast.success('Đã lưu tài khoản ngân hàng nhận chi trả.');
        },
        error: (err) => {
          this.bankSaving.set(false);
          this.toast.error(extractApiError(err, 'Không thể thêm tài khoản ngân hàng.').message);
        },
      });
  }

  // ==============================================================
  // UI FORMATTING HELPERS
  // ==============================================================

  formatDate(value?: string | null): string {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(d.getTime())) return value;
    return d.toLocaleDateString('vi-VN');
  }

  formatDateTime(value?: string | null): string {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(d.getTime())) return value;
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  getSettlementStatusBadge(status: string): { label: string; cls: string } {
    switch (status) {
      case 'DRAFT':
        return { label: 'Nháp', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
      case 'CALCULATED':
        return { label: 'Đã tính toán', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
      case 'UNDER_REVIEW':
        return { label: 'Chờ nhà cung cấp xác nhận', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
      case 'FINALIZED':
        return { label: 'Đã chốt kỳ', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
      case 'PAID':
        return { label: 'Đã chi trả', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case 'RECONCILED':
        return { label: 'Đã đối soát xong', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
      default:
        return { label: 'Chưa xác định', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
    }
  }

  getPayoutStatusBadge(status: string): { label: string; cls: string } {
    switch (status) {
      case 'CREATED':
        return { label: 'Đã khởi tạo', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
      case 'PROCESSING':
        return { label: 'Đang chuyển khoản', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
      case 'SUCCEEDED':
        return { label: 'Thành công', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case 'FAILED':
        return { label: 'Thất bại', cls: 'bg-rose-50 text-rose-800 border-rose-200' };
      case 'UNKNOWN':
        return { label: 'Chờ ngân hàng xác nhận', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
      case 'CANCELLED':
        return { label: 'Đã hủy', cls: 'bg-stone-100 text-stone-600 border-stone-200' };
      case 'REVERSED':
        return { label: 'Đã hoàn lại', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
      default:
        return { label: 'Chưa xác định', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
    }
  }

  getHoldStatusBadge(status: string): { label: string; cls: string } {
    switch (status) {
      case 'ACTIVE':
      case 'HELD':
        return { label: 'Đang tạm giữ', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
      case 'PARTIALLY_RELEASED':
        return { label: 'Giải tỏa một phần', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
      case 'RELEASED':
        return { label: 'Đã giải tỏa', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case 'FORFEITED':
      case 'DEDUCTED':
      case 'APPLIED_TO_ADJUSTMENT':
        return { label: 'Đã khấu trừ bồi hoàn', cls: 'bg-rose-50 text-rose-800 border-rose-200' };
      default:
        return { label: 'Chưa xác định', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
    }
  }

  getAgreementTypeLabel(type: string): string {
    switch (type) {
      case 'G3_A':
        return 'Biên bản xác nhận đối soát';
      case 'G3_B':
        return 'Biên bản điều chỉnh công nợ';
      case 'G3_C':
        return 'Thỏa thuận xử lý khoản tạm giữ';
      default:
        return 'Biên bản công nợ';
    }
  }

  maskRawOrUseMasked(masked?: string | null, last4?: string | null): string {
    if (masked) return masked;
    if (last4) return `**** **** ${last4}`;
    return '****';
  }
}

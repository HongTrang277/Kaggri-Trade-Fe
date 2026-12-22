import { Component, DestroyRef, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { exhaustMap, take, takeWhile, timer } from 'rxjs';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { PaymentApiService } from '../../../../core/services/payment-api.service';
import {
  BuyerCreditAccount,
  BuyerDebtStatement,
  BuyerDebtSummary,
  DebtCollectionStrategy,
  DebtDueStatus,
  DebtPaymentItem,
  DebtPaymentPreviewResponse,
  DebtPaymentPurpose,
  DebtPaymentStatus,
  ReceivableItem,
  ReceivablePaymentStatus,
} from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  CREDIT_ACCOUNT_STATUS_LABELS,
  CREDIT_APPLICATION_STATUS_LABELS,
  DEBT_PAYMENT_STATUS_LABELS,
  DUE_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  RECEIVABLE_PAYMENT_STATUS_LABELS,
  createIdempotencyKey,
  describeBlockedReason,
  describeDebtEntryType,
  describeDebtPaymentProvider,
  describeDebtReferenceType,
  formatDebtMessage,
  extractApiError,
} from '../../utils/debt-labels';

@Component({
  selector: 'app-buyer-debts',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe],
  templateUrl: './buyer-debts.component.html',
  styleUrl: './buyer-debts.component.scss',
})
export class BuyerDebtsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly paymentApi = inject(PaymentApiService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  // Label dictionaries
  readonly modeLabels = PAYMENT_MODE_LABELS;
  readonly accountStatusLabels = CREDIT_ACCOUNT_STATUS_LABELS;
  readonly appStatusLabels = CREDIT_APPLICATION_STATUS_LABELS;
  readonly dueStatusLabels = DUE_STATUS_LABELS;
  readonly arPaymentStatusLabels = RECEIVABLE_PAYMENT_STATUS_LABELS;
  readonly debtPaymentStatusLabels = DEBT_PAYMENT_STATUS_LABELS;
  readonly describeReason = describeBlockedReason;
  readonly describeEntryType = describeDebtEntryType;
  readonly describePaymentProvider = describeDebtPaymentProvider;
  readonly describeReferenceType = describeDebtReferenceType;
  readonly formatMessage = formatDebtMessage;

  // Tabs
  activeTab = signal<'overview' | 'payments' | 'statement'>('overview');

  // Account & Summary
  creditAccount = signal<BuyerCreditAccount | null>(null);
  creditAccounts = signal<BuyerCreditAccount[]>([]);
  summary = signal<BuyerDebtSummary | null>(null);
  isLoadingOverview = signal<boolean>(false);
  overviewError = signal<string | null>(null);
  isAcceptingPolicy = signal<boolean>(false);

  // Receivables List & Filters
  receivables = signal<ReceivableItem[]>([]);
  receivablesTotal = signal<number>(0);
  isLoadingReceivables = signal<boolean>(false);
  dueStatusFilter = signal<DebtDueStatus | 'ALL'>('ALL');
  paymentStatusFilter = signal<ReceivablePaymentStatus | 'ALL'>('ALL');

  // Multi-select for Pay Modal
  selectedIds = signal<Set<string>>(new Set());

  readonly selectedReceivables = computed(() => {
    const ids = this.selectedIds();
    return this.receivables().filter((r) => ids.has(r.id) && r.collectableAmountVnd > 0);
  });

  readonly selectedCollectableTotal = computed(() =>
    this.selectedReceivables().reduce((sum, r) => sum + r.collectableAmountVnd, 0),
  );

  readonly collectableReceivables = computed(() =>
    this.receivables().filter((r) => r.collectableAmountVnd > 0),
  );

  readonly creditUsedPercent = computed(() => {
    const acc = this.creditAccount();
    if (!acc || acc.creditLimitVnd <= 0) return 0;
    const used = Math.max(0, acc.creditLimitVnd - acc.availableCreditVnd);
    return Math.min(100, Math.round((used / acc.creditLimitVnd) * 1000) / 10);
  });

  // Pay Modal State
  payModalOpen = signal<boolean>(false);
  payStrategy = signal<DebtCollectionStrategy>('SELECTED');
  payPurpose = signal<DebtPaymentPurpose>('DEBT_COLLECTION');
  payVendorId = signal('');
  readonly payableVendors = computed(() => this.summary()?.byVendor.filter((vendor) => vendor.outstandingAmount > 0) ?? []);
  payAmountVnd = signal<number>(0);
  payPreview = signal<DebtPaymentPreviewResponse | null>(null);
  isPreviewingPay = signal<boolean>(false);
  isSubmittingPay = signal<boolean>(false);
  payError = signal<string | null>(null);
  pendingCreatedPayment = signal<DebtPaymentItem | null>(null);
  private currentPayIdempotencyKey: string | null = null;

  // Tab 2: Payment History
  debtPayments = signal<DebtPaymentItem[]>([]);
  isLoadingPayments = signal<boolean>(false);
  historyStatusFilter = signal<DebtPaymentStatus | 'ALL'>('ALL');
  refreshingPaymentId = signal<string | null>(null);

  // Tab 3: Statement & Policy
  statement = signal<BuyerDebtStatement | null>(null);
  isLoadingStatement = signal<boolean>(false);
  isDownloadingCsv = signal<boolean>(false);
  statementFrom = signal<string>('');
  statementTo = signal<string>('');

  ngOnInit(): void {
    this.handleQueryParams();
    this.loadOverview();
    this.loadReceivables();
    this.loadPayments();
    this.loadStatement();
  }

  private handleQueryParams(): void {
    const paymentId = this.route.snapshot.queryParamMap.get('debtPaymentId');
    if (this.route.snapshot.queryParamMap.get('tab') === 'payments') this.activeTab.set('payments');
    if (!this.isBrowser || !paymentId) return;
    this.activeTab.set('payments');
    this.refreshingPaymentId.set(paymentId);
    timer(0, 3000).pipe(
      take(5),
      exhaustMap(() => this.debtApi.getBuyerDebtPaymentDetail(paymentId)),
      takeWhile((payment) => payment.status === 'PENDING', true),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (payment) => {
        this.debtPayments.update((items) => items.map((item) => item.id === payment.id ? payment : item));
        if (payment.status === 'SUCCEEDED') {
          this.toast.success('Đã xác nhận thanh toán công nợ.');
          this.loadOverview();
          this.loadReceivables();
          this.loadStatement();
        } else if (payment.status === 'FAILED') {
          this.toast.warning('Giao dịch đã kết thúc và khoản nợ chưa được thanh toán.');
          this.loadReceivables();
        }
      },
      complete: () => this.refreshingPaymentId.set(null),
      error: () => {
        this.refreshingPaymentId.set(null);
        this.toast.info('Giao dịch đang chờ xác minh. Bạn có thể kiểm tra lại trong lịch sử.');
      },
    });
  }

  switchTab(tab: 'overview' | 'payments' | 'statement'): void {
    this.activeTab.set(tab);
    if (tab === 'payments' && this.debtPayments().length === 0) {
      this.loadPayments();
    } else if (tab === 'statement' && !this.statement()) {
      this.loadStatement();
    }
  }

  loadOverview(): void {
    this.isLoadingOverview.set(true);
    this.overviewError.set(null);

    this.debtApi.getBuyerCreditAccounts().subscribe({
      next: (accounts) => {
        this.creditAccounts.set(accounts);
        this.creditAccount.set(accounts.find((acc) => acc.vendorId === this.creditAccount()?.vendorId)
          ?? accounts.find((acc) => acc.status === 'PENDING_ACCEPTANCE') ?? accounts[0] ?? null);
        this.isLoadingOverview.set(false);
      },
      error: (err) => {
        const parsed = extractApiError(err, 'Không thể tải thông tin hạn mức mua chịu.');
        this.overviewError.set(parsed.message);
        this.isLoadingOverview.set(false);
      },
    });

    this.debtApi.getBuyerDebtsSummary().subscribe({
      next: (sum) => this.summary.set(sum),
      error: () => {
        // Summary may fail when NOT_APPLIED; creditAccount banner handles it gracefully
      },
    });
  }

  loadReceivables(): void {
    this.isLoadingReceivables.set(true);
    const due = this.dueStatusFilter();
    const pay = this.paymentStatusFilter();
    this.debtApi
      .listBuyerDebts({
        dueStatus: due === 'ALL' ? undefined : due,
        paymentStatus: pay === 'ALL' ? undefined : pay,
        limit: 50,
      })
      .subscribe({
        next: (res) => {
          this.receivables.set(res.items || []);
          this.receivablesTotal.set(res.total || 0);
          this.isLoadingReceivables.set(false);
          // Prune selections no longer in list or no longer collectable
          const validIds = new Set(
            (res.items || []).filter((r) => r.collectableAmountVnd > 0).map((r) => r.id),
          );
          const next = new Set<string>();
          this.selectedIds().forEach((id) => {
            if (validIds.has(id)) next.add(id);
          });
          this.selectedIds.set(next);
        },
        error: () => {
          this.isLoadingReceivables.set(false);
        },
      });
  }

  onFilterChange(): void {
    this.loadReceivables();
  }

  acceptPolicy(): void {
    const acc = this.creditAccount();
    if (!acc?.policy) return;
    this.isAcceptingPolicy.set(true);
    this.debtApi
      .acceptCreditPolicy({
        vendorId: acc.vendorId,
        policyVersionId: acc.policy.id,
        version: acc.version,
        accepted: true,
      })
      .subscribe({
        next: (updated) => {
          this.creditAccount.set(updated);
          this.isAcceptingPolicy.set(false);
          this.toast.success('Đã chấp nhận điều khoản mua chịu.', 'Kích hoạt hạn mức');
          this.loadOverview();
        },
        error: (err) => {
          this.isAcceptingPolicy.set(false);
          const parsed = extractApiError(err, 'Không thể chấp nhận chính sách.');
          if (parsed.status === 409) {
            this.toast.warning('Phiên bản chính sách đã thay đổi, đang tải lại dữ liệu mới nhất.', 'Dữ liệu thay đổi');
            this.loadOverview();
          } else {
            this.toast.error(parsed.message, 'Lỗi');
          }
        },
      });
  }

  // Multi-select helpers
  isSelected(id: string): boolean {
    return this.selectedIds().has(id);
  }

  toggleSelection(ar: ReceivableItem): void {
    if (ar.collectableAmountVnd <= 0) return;
    const next = new Set(this.selectedIds());
    if (next.has(ar.id)) {
      next.delete(ar.id);
    } else {
      if (this.selectedReceivables().some((r) => r.creditorVendorId !== ar.creditorVendorId)) {
        this.toast.info('Chỉ chọn các khoản nợ của cùng một nhà cung cấp.');
        return;
      }
      next.add(ar.id);
    }
    this.selectedIds.set(next);
  }

  toggleSelectAll(): void {
    const vendorId = this.selectedReceivables()[0]?.creditorVendorId ?? this.collectableReceivables()[0]?.creditorVendorId;
    const collectable = this.collectableReceivables().filter((r) => r.creditorVendorId === vendorId);
    if (collectable.length === 0) return;
    const current = this.selectedIds();
    const allSelected = collectable.every((r) => current.has(r.id));
    if (allSelected) {
      this.selectedIds.set(new Set());
    } else {
      this.selectedIds.set(new Set(collectable.map((r) => r.id)));
    }
  }

  clearSelection(): void {
    this.selectedIds.set(new Set());
  }

  dueDotClass(due: DebtDueStatus, pay: ReceivablePaymentStatus): string {
    if (due === 'SETTLED' || pay === 'PAID') return 'bg-emerald-500';
    if (due === 'OVERDUE') return 'bg-rose-500';
    if (due === 'DUE_TODAY') return 'bg-amber-500';
    return 'bg-[#d9a036]';
  }

  dueTextClass(due: DebtDueStatus, pay: ReceivablePaymentStatus): string {
    if (due === 'SETTLED' || pay === 'PAID') return 'text-[#0f6b40]';
    if (due === 'OVERDUE') return 'text-rose-700';
    if (due === 'DUE_TODAY') return 'text-amber-700';
    return 'text-[#8c5a12]';
  }

  paymentDotClass(status: DebtPaymentStatus): string {
    if (status === 'SUCCEEDED') return 'bg-emerald-500';
    if (status === 'FAILED' || status === 'REVERSED') return 'bg-rose-500';
    if (status === 'PENDING') return 'bg-amber-500';
    return 'bg-stone-400';
  }

  paymentTextClass(status: DebtPaymentStatus): string {
    if (status === 'SUCCEEDED') return 'text-[#0f6b40]';
    if (status === 'FAILED' || status === 'REVERSED') return 'text-rose-700';
    if (status === 'PENDING') return 'text-amber-700';
    return 'text-stone-600';
  }

  // Pay Modal
  openPayModal(strategy: DebtCollectionStrategy, singleAr?: ReceivableItem): void {
    if (singleAr) {
      this.selectedIds.set(new Set([singleAr.id]));
    }
    this.payStrategy.set(strategy);
    const selected = singleAr ? [singleAr] : this.selectedReceivables();
    this.payVendorId.set(strategy === 'SELECTED' ? selected[0]?.creditorVendorId ?? ''
      : this.payableVendors().length === 1 ? this.payableVendors()[0]!.vendorId : '');
    const isAllReceipt =
      strategy === 'SELECTED' &&
      selected.length > 0 &&
      selected.every((r) => r.paymentMode === 'DEPOSIT_ON_RECEIPT');
    this.payPurpose.set(isAllReceipt ? 'RECEIPT_BALANCE' : 'DEBT_COLLECTION');

    const defaultAmount =
      strategy === 'SELECTED'
        ? selected.reduce((sum, r) => sum + r.collectableAmountVnd, 0)
        : this.collectableReceivables().filter((r) => r.creditorVendorId === this.payVendorId())
          .reduce((sum, r) => sum + r.collectableAmountVnd, 0);

    this.payAmountVnd.set(defaultAmount > 0 ? defaultAmount : 0);
    this.payPreview.set(null);
    this.payError.set(null);
    this.pendingCreatedPayment.set(null);
    this.currentPayIdempotencyKey = createIdempotencyKey('debt-pay');
    this.payModalOpen.set(true);

    if (defaultAmount > 0) {
      this.runPreviewPayment();
    }
  }

  closePayModal(): void {
    this.payModalOpen.set(false);
    this.payPreview.set(null);
    this.payError.set(null);
    this.pendingCreatedPayment.set(null);
  }

  runPreviewPayment(): void {
    if (this.isPreviewingPay() || this.isSubmittingPay() || this.pendingCreatedPayment()) return;
    const vendorId = this.payVendorId();
    const purpose = this.payPurpose();
    if (!vendorId) {
      this.payError.set('Vui lòng chọn nhà cung cấp.');
      return;
    }
    const amount = Number(this.payAmountVnd());
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      this.payError.set('Vui lòng nhập số tiền thanh toán hợp lệ (> 0 ₫).');
      return;
    }

    const strategy = this.payStrategy();
    const receivableIds = strategy === 'SELECTED' ? Array.from(this.selectedIds()) : undefined;
    if (strategy === 'SELECTED' && (!receivableIds || receivableIds.length === 0)) {
      this.payError.set('Vui lòng chọn ít nhất 1 khoản nợ cần thanh toán.');
      return;
    }

    this.isPreviewingPay.set(true);
    this.payPreview.set(null);
    this.payError.set(null);

    this.debtApi
      .previewDebtPayment({
        vendorId,
        purpose,
        strategy,
        amountVnd: amount,
        receivableIds,
      })
      .subscribe({
        next: (preview) => {
          if (this.payModalOpen() && this.payVendorId() === vendorId && this.payAmountVnd() === amount && this.payPurpose() === purpose) {
            this.payPreview.set(preview);
          }
          this.isPreviewingPay.set(false);
        },
        error: (err) => {
          this.isPreviewingPay.set(false);
          const parsed = extractApiError(err, 'Không thể xem trước số tiền thanh toán.');
          this.payError.set(parsed.message);
        },
      });
  }

  submitDebtPayment(provider: 'PAYOS' | 'MOCK'): void {
    if (this.isSubmittingPay() || this.isPreviewingPay()) return;
    const preview = this.payPreview();
    const amount = Number(this.payAmountVnd());
    if (!preview || preview.requestedAmountVnd !== amount || preview.vendorId !== this.payVendorId() ||
      preview.purpose !== this.payPurpose() || Date.parse(preview.expiresAt) <= Date.now()) {
      this.payError.set('Vui lòng xem trước số tiền thanh toán.');
      return;
    }

    const strategy = this.payStrategy();
    const receivableIds = strategy === 'SELECTED' ? Array.from(this.selectedIds()) : undefined;
    if (strategy === 'SELECTED' && (!receivableIds || receivableIds.length === 0)) {
      this.payError.set('Chưa chọn khoản nợ để thanh toán.');
      return;
    }

    this.isSubmittingPay.set(true);
    this.payError.set(null);
    const idempKey = this.currentPayIdempotencyKey || createIdempotencyKey('debt-pay');
    this.currentPayIdempotencyKey = idempKey;

    this.debtApi
      .createDebtPayment(
        {
          vendorId: preview.vendorId,
          quoteVersion: preview.quoteVersion,
          purpose: this.payPurpose(),
          strategy,
          amountVnd: amount,
          receivableIds,
          provider,
        },
        idempKey,
      )
      .subscribe({
        next: (payment) => {
          this.pendingCreatedPayment.set(payment);
          if (provider === 'MOCK') {
            this.resolveMockPayment(payment.id);
            return;
          }
          // PayOS Checkout Redirect
          this.paymentApi.createPayosDebtCheckout(payment.id).subscribe({
            next: (res) => {
              this.isSubmittingPay.set(false);
              if (res?.checkoutUrl && this.isBrowser) {
                window.location.href = res.checkoutUrl;
              } else {
                this.toast.warning(
                  'Không nhận được liên kết PayOS. Bạn có thể kiểm tra lại trong Lịch sử thanh toán.',
                  'PayOS',
                );
                this.loadPayments();
              }
            },
            error: (err) => {
              this.isSubmittingPay.set(false);
              const parsed = extractApiError(err, 'Không thể mở trang thanh toán PayOS.');
              this.payError.set(
                `${parsed.message} Bạn có thể mở lại giao dịch trong Lịch sử thanh toán.`,
              );
              this.loadPayments();
            },
          });
        },
        error: (err) => {
          this.isSubmittingPay.set(false);
          const parsed = extractApiError(err, 'Không thể tạo yêu cầu thanh toán công nợ.');
          this.payError.set(parsed.message);
          if (parsed.status && parsed.status >= 400 && parsed.status < 500) {
            this.payPreview.set(null);
            this.currentPayIdempotencyKey = createIdempotencyKey('debt-pay');
          }
        },
      });
  }

  resolveMockPayment(paymentId: string): void {
    this.isSubmittingPay.set(true);
    this.debtApi.resolveMockDebtPayment(paymentId, 'SUCCEEDED', 'Thanh toán thử').subscribe({
      next: () => {
        this.isSubmittingPay.set(false);
        this.closePayModal();
        this.toast.success('Thanh toán thử đã được xác nhận.', 'Đã ghi nhận');
        this.loadOverview();
        this.loadReceivables();
        this.loadPayments();
        this.loadStatement();
      },
      error: (err) => {
        this.isSubmittingPay.set(false);
        const parsed = extractApiError(err, 'Không thể xác nhận thanh toán thử.');
        this.payError.set(parsed.message);
      },
    });
  }

  // Tab 2: Payments History
  loadPayments(): void {
    this.isLoadingPayments.set(true);
    const status = this.historyStatusFilter();
    this.debtApi
      .listBuyerDebtPayments({
        status: status === 'ALL' ? undefined : status,
        limit: 50,
      })
      .subscribe({
        next: (res) => {
          this.debtPayments.set(res.items || []);
          this.isLoadingPayments.set(false);
        },
        error: () => {
          this.isLoadingPayments.set(false);
        },
      });
  }

  refreshPaymentStatus(payment: DebtPaymentItem): void {
    this.refreshingPaymentId.set(payment.id);
    this.debtApi.getBuyerDebtPaymentDetail(payment.id).subscribe({
      next: (updated) => {
        this.refreshingPaymentId.set(null);
        this.debtPayments.set(this.debtPayments().map((p) => (p.id === updated.id ? updated : p)));
        this.toast.info(`Trạng thái giao dịch: ${this.debtPaymentStatusLabels[updated.status]?.label || 'Chưa rõ'}`, 'Đã cập nhật');
        if (updated.status === 'SUCCEEDED') {
          this.loadOverview();
          this.loadReceivables();
        }
      },
      error: (err) => {
        this.refreshingPaymentId.set(null);
        this.toast.error(extractApiError(err, 'Không thể kiểm tra lại trạng thái giao dịch.').message, 'Lỗi');
      },
    });
  }

  openExistingPayosLink(payment: DebtPaymentItem): void {
    if (payment.checkoutUrl && this.isBrowser) {
      window.location.href = payment.checkoutUrl;
      return;
    }
    this.paymentApi.createPayosDebtCheckout(payment.id).subscribe({
      next: (res) => {
        if (res?.checkoutUrl && this.isBrowser) {
          window.location.href = res.checkoutUrl;
        } else {
          this.toast.error('Không lấy được liên kết thanh toán PayOS.', 'Lỗi PayOS');
        }
      },
      error: (err) => {
        this.toast.error(extractApiError(err, 'Không thể tạo lại liên kết PayOS.').message, 'Lỗi PayOS');
      },
    });
  }

  // Tab 3: Statement & CSV
  loadStatement(): void {
    this.isLoadingStatement.set(true);
    this.debtApi
      .getBuyerStatement({
        from: this.statementFrom() || undefined,
        to: this.statementTo() || undefined,
      })
      .subscribe({
        next: (st) => {
          this.statement.set(st);
          this.isLoadingStatement.set(false);
        },
        error: () => {
          this.isLoadingStatement.set(false);
        },
      });
  }

  exportStatementCsv(): void {
    if (!this.isBrowser) return;
    this.isDownloadingCsv.set(true);
    this.debtApi
      .downloadBuyerStatementCsv({
        from: this.statementFrom() || undefined,
        to: this.statementTo() || undefined,
      })
      .subscribe({
        next: (blob) => {
          this.isDownloadingCsv.set(false);
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `sao-ke-cong-no-${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
          this.toast.success('Đã xuất tệp sao kê CSV thành công.', 'Xuất CSV');
        },
        error: (err) => {
          this.isDownloadingCsv.set(false);
          this.toast.error(extractApiError(err, 'Không thể tải sao kê CSV.').message, 'Lỗi xuất CSV');
        },
      });
  }
}

import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { PaymentApiService } from '../../../../core/services/payment-api.service';
import {
  DebtPaymentItem,
  DebtPaymentPreviewResponse,
  DebtResponsibility,
  ReceivableDetail,
} from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  DUE_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  RECEIVABLE_PAYMENT_STATUS_LABELS,
  createIdempotencyKey,
  extractApiError,
  describeDebtAdjustmentReason,
  describeDebtEntryType,
  describeDebtPaymentProvider,
  formatDebtMessage,
} from '../../utils/debt-labels';

@Component({
  selector: 'app-buyer-debt-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe],
  templateUrl: './buyer-debt-detail.component.html',
})
export class BuyerDebtDetailComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly paymentApi = inject(PaymentApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly modeLabels = PAYMENT_MODE_LABELS;
  readonly dueStatusLabels = DUE_STATUS_LABELS;
  readonly paymentStatusLabels = RECEIVABLE_PAYMENT_STATUS_LABELS;
  readonly describeAdjustmentReason = describeDebtAdjustmentReason;
  readonly describeEntryType = describeDebtEntryType;
  readonly describePaymentProvider = describeDebtPaymentProvider;
  readonly formatMessage = formatDebtMessage;
  readonly adjustmentResponsibilityLabels: Record<string, string> = {
    VENDOR: 'Nhà cung cấp',
    KAGGRI: 'Kaggri-Trade',
    CARRIER: 'Đơn vị vận chuyển',
    BUYER: 'Người mua',
    OTHER: 'Bên khác',
  } satisfies Record<DebtResponsibility, string>;

  receivableId = signal<string>('');
  detail = signal<ReceivableDetail | null>(null);
  isLoading = signal<boolean>(true);
  loadError = signal<string | null>(null);

  activeTab = signal<'ledger' | 'payments' | 'adjustments' | 'dueHistory'>('ledger');

  // Normalized arrays for display
  readonly appliedPaymentsList = computed<any[]>(() => {
    const d = this.detail();
    return Array.isArray(d?.appliedPayments) ? d.appliedPayments : [];
  });

  readonly adjustmentsList = computed<any[]>(() => {
    const d = this.detail();
    return Array.isArray(d?.adjustments) ? d.adjustments : [];
  });

  readonly totalAppliedPaidVnd = computed<number>(() => {
    return this.appliedPaymentsList().reduce(
      (sum, item) => sum + Number(item?.amountVnd ?? item?.appliedAmountVnd ?? 0),
      0,
    );
  });

  readonly netAdjustmentsVnd = computed<number>(() => {
    return this.adjustmentsList().reduce(
      (sum, item) => sum + Number(item?.signedAmountVnd ?? 0),
      0,
    );
  });

  // Pay Modal
  payModalOpen = signal<boolean>(false);
  payAmountVnd = signal<number>(0);
  payPreview = signal<DebtPaymentPreviewResponse | null>(null);
  isPreviewingPay = signal<boolean>(false);
  isSubmittingPay = signal<boolean>(false);
  payError = signal<string | null>(null);
  pendingCreatedPayment = signal<DebtPaymentItem | null>(null);
  private payIdempotencyKey: string | null = null;

  // Extension Request Modal
  extModalOpen = signal<boolean>(false);
  extRequestedDueAt = signal<string>('');
  extReason = signal<string>('');
  extError = signal<string | null>(null);
  isSubmittingExt = signal<boolean>(false);

  ngOnInit(): void {
    const openPayment = this.route.snapshot.queryParamMap.get('pay') === 'true';
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id') || '';
      this.receivableId.set(id);
      if (id) {
        this.loadDetail(id, openPayment);
      }
    });
  }

  loadDetail(id: string, openPayment = false): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.debtApi.getBuyerDebtDetail(id).subscribe({
      next: (data) => {
        this.detail.set(data);
        this.isLoading.set(false);
        if (openPayment && this.isBrowser) this.openPayModal();
      },
      error: (err) => {
        this.isLoading.set(false);
        this.loadError.set(extractApiError(err, 'Không thể tải chi tiết khoản phải trả.').message);
      },
    });
  }

  canPay(): boolean {
    const d = this.detail();
    return !!d && d.collectableAmountVnd > 0;
  }

  canRequestExtension(): boolean {
    const d = this.detail();
    if (!d) return false;
    if (d.allowedActions && d.allowedActions.length > 0) {
      return d.allowedActions.includes('REQUEST_EXTENSION') || (d.recordStatus === 'OPEN' && d.outstandingAmountVnd > 0);
    }
    return d.recordStatus === 'OPEN' && d.outstandingAmountVnd > 0;
  }

  // Pay Flow
  openPayModal(): void {
    const d = this.detail();
    if (!d || d.collectableAmountVnd <= 0) return;
    this.payAmountVnd.set(d.collectableAmountVnd);
    this.payPreview.set(null);
    this.payError.set(null);
    this.pendingCreatedPayment.set(null);
    this.payIdempotencyKey = createIdempotencyKey('debt-detail-pay');
    this.payModalOpen.set(true);
    this.previewPay();
  }

  closePayModal(): void {
    this.payModalOpen.set(false);
  }

  previewPay(): void {
    const d = this.detail();
    if (!d || this.isPreviewingPay() || this.isSubmittingPay() || this.pendingCreatedPayment()) return;
    const amt = Number(this.payAmountVnd());
    if (!Number.isSafeInteger(amt) || amt <= 0) {
      this.payError.set('Số tiền thanh toán phải lớn hơn 0.');
      return;
    }
    this.isPreviewingPay.set(true);
    this.payPreview.set(null);
    this.payError.set(null);
    this.debtApi
      .previewDebtPayment({
        vendorId: d.creditorVendorId,
        purpose: d.paymentMode === 'DEPOSIT_ON_RECEIPT' ? 'RECEIPT_BALANCE' : 'DEBT_COLLECTION',
        strategy: 'SELECTED',
        amountVnd: amt,
        receivableIds: [d.id],
      })
      .subscribe({
        next: (p) => {
          if (this.payModalOpen() && this.payAmountVnd() === amt) this.payPreview.set(p);
          this.isPreviewingPay.set(false);
        },
        error: (err) => {
          this.isPreviewingPay.set(false);
          this.payError.set(extractApiError(err, 'Không thể xem trước số tiền thanh toán.').message);
        },
      });
  }

  submitPay(provider: 'PAYOS' | 'MOCK'): void {
    const d = this.detail();
    if (!d || this.isSubmittingPay() || this.isPreviewingPay()) return;
    const preview = this.payPreview();
    const amt = Number(this.payAmountVnd());
    if (!preview || preview.requestedAmountVnd !== amt || Date.parse(preview.expiresAt) <= Date.now()) {
      this.payError.set('Vui lòng xem trước số tiền thanh toán.');
      return;
    }

    this.isSubmittingPay.set(true);
    this.payError.set(null);
    const key = this.payIdempotencyKey || createIdempotencyKey('debt-detail-pay');
    this.payIdempotencyKey = key;

    this.debtApi
      .createDebtPayment(
        {
          vendorId: d.creditorVendorId,
          quoteVersion: preview.quoteVersion,
          purpose: d.paymentMode === 'DEPOSIT_ON_RECEIPT' ? 'RECEIPT_BALANCE' : 'DEBT_COLLECTION',
          strategy: 'SELECTED',
          amountVnd: amt,
          receivableIds: [d.id],
          provider,
        },
        key,
      )
      .subscribe({
        next: (payment) => {
          this.pendingCreatedPayment.set(payment);
          if (provider === 'MOCK') {
            this.resolveMock(payment.id);
            return;
          }
          this.paymentApi.createPayosDebtCheckout(payment.id).subscribe({
            next: (res) => {
              this.isSubmittingPay.set(false);
              if (res?.checkoutUrl && this.isBrowser) {
                window.location.href = res.checkoutUrl;
              } else {
                this.payError.set('Không nhận được liên kết PayOS. Vui lòng kiểm tra trong lịch sử giao dịch.');
              }
            },
            error: (err) => {
              this.isSubmittingPay.set(false);
              this.payError.set(extractApiError(err, 'Lỗi kết nối PayOS.').message);
            },
          });
        },
        error: (err) => {
          this.isSubmittingPay.set(false);
          const parsed = extractApiError(err, 'Không thể tạo giao dịch thanh toán.');
          this.payError.set(parsed.message);
          if (parsed.status && parsed.status >= 400 && parsed.status < 500) {
            this.payPreview.set(null);
            this.payIdempotencyKey = createIdempotencyKey('debt-detail-pay');
          }
        },
      });
  }

  resolveMock(paymentId: string): void {
    this.isSubmittingPay.set(true);
    this.debtApi.resolveMockDebtPayment(paymentId, 'SUCCEEDED', 'Thanh toán thử').subscribe({
      next: () => {
        this.isSubmittingPay.set(false);
        this.payModalOpen.set(false);
        this.toast.success('Thanh toán thử đã được xác nhận.', 'Đã ghi nhận');
        this.loadDetail(this.receivableId());
      },
      error: (err) => {
        this.isSubmittingPay.set(false);
        this.payError.set(extractApiError(err, 'Không thể xác nhận thanh toán thử.').message);
      },
    });
  }

  // Extension Modal
  openExtensionModal(): void {
    const d = this.detail();
    if (!d) return;
    const base = new Date(d.dueAt);
    const minFuture = new Date(Math.max(base.getTime(), Date.now()) + 7 * 86400000);
    this.extRequestedDueAt.set(minFuture.toISOString().slice(0, 10));
    this.extReason.set('');
    this.extError.set(null);
    this.extModalOpen.set(true);
  }

  closeExtensionModal(): void {
    this.extModalOpen.set(false);
  }

  submitExtensionRequest(): void {
    const d = this.detail();
    if (!d) return;
    const dateVal = this.extRequestedDueAt().trim();
    const reason = this.extReason().trim();

    if (!dateVal) {
      this.extError.set('Vui lòng chọn ngày hạn đề xuất mới.');
      return;
    }

    const requestedDate = new Date(`${dateVal}T23:59:59.000Z`);
    if (isNaN(requestedDate.getTime()) || requestedDate.getTime() <= Date.now()) {
      this.extError.set('Ngày gia hạn đề xuất phải lớn hơn thời điểm hiện tại.');
      return;
    }

    if (reason.length < 5) {
      this.extError.set('Vui lòng nhập lý do gia hạn chi tiết (tối thiểu 5 ký tự).');
      return;
    }

    this.isSubmittingExt.set(true);
    this.extError.set(null);

    this.debtApi
      .requestExtension(d.id, {
        requestedDueAt: requestedDate.toISOString(),
        reason,
        version: d.version,
      })
      .subscribe({
        next: () => {
          this.isSubmittingExt.set(false);
          this.extModalOpen.set(false);
          this.toast.success('Đã gửi yêu cầu gia hạn công nợ tới Admin phê duyệt.', 'Đã gửi yêu cầu');
          this.loadDetail(d.id);
        },
        error: (err) => {
          this.isSubmittingExt.set(false);
          const parsed = extractApiError(err, 'Không thể gửi yêu cầu gia hạn.');
          if (parsed.status === 409) {
            this.extError.set('Phiên bản khoản nợ vừa thay đổi. Hệ thống đã tải lại dữ liệu mới nhất, vui lòng thử lại.');
            this.loadDetail(d.id);
          } else {
            this.extError.set(parsed.message);
          }
        },
      });
  }
}

import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { DebtAdjustmentReasonCode, DebtResponsibility } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import { describeDebtAdjustmentReason } from '../../../buyer/utils/debt-labels';
import { getFinanceLabel, handleFinanceApiError } from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-adjustments',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './adjustments.component.html',
})
export class AdminAdjustmentsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  readonly financeLabel = getFinanceLabel;
  readonly describeDebtAdjustmentReason = describeDebtAdjustmentReason;

  readonly canAccess = computed(() => this.auth.canAccessModule('finance-adjustments'));
  readonly canManage = computed(() => this.auth.canPerformAction('finance-adjustments'));

  readonly reasonCodes: DebtAdjustmentReasonCode[] = [
    'DISPUTE_GOODS_REDUCTION',
    'SHORT_DELIVERY',
    'QUALITY_DEFECT',
    'VENDOR_FAULT',
    'CARRIER_FAULT',
    'KAGGRI_POLICY',
    'SHIPPING_VARIANCE',
    'MANUAL_CORRECTION',
  ];

  readonly responsibilities: DebtResponsibility[] = ['VENDOR', 'KAGGRI', 'CARRIER', 'BUYER', 'OTHER'];

  obligationType = signal<'AR' | 'AP'>('AR');
  obligationId = signal('');
  version = signal(1);
  decisionRef = signal('');
  reasonCode = signal<DebtAdjustmentReasonCode>('DISPUTE_GOODS_REDUCTION');
  responsibility = signal<DebtResponsibility>('VENDOR');
  signedAmountVnd = signal(0);
  holdId = signal('');
  createRefundIfOverpaid = signal(false);
  reason = signal('');

  loadedObligation = signal<any | null>(null);
  lookupLoading = signal(false);
  confirmOpen = signal(false);
  submitting = signal(false);
  lastResult = signal<any | null>(null);

  ngOnInit(): void {
    this.route.queryParams.subscribe((params) => {
      if (params['obligationType'] === 'AR' || params['obligationType'] === 'AP') {
        this.obligationType.set(params['obligationType']);
      }
      if (params['obligationId']) {
        this.obligationId.set(params['obligationId']);
      }
      if (params['version']) {
        this.version.set(Number(params['version']) || 1);
      }
      if (params['holdId']) {
        this.holdId.set(params['holdId']);
      }
      if (isPlatformBrowser(this.platformId) && params['obligationId']) {
        this.loadObligationDetail();
      }
    });
  }

  loadObligationDetail(): void {
    const id = this.obligationId().trim();
    if (!id) {
      this.toast.warning('Vui lòng nhập mã khoản công nợ.');
      return;
    }
    this.lookupLoading.set(true);
    const req$ =
      this.obligationType() === 'AR'
        ? this.debtApi.getAdminReceivableDetail(id)
        : this.debtApi.getAdminPayableDetail(id);

    req$.subscribe({
      next: (res) => {
        this.loadedObligation.set(res);
        if (res?.version !== undefined) {
          this.version.set(Number(res.version));
        }
        this.lookupLoading.set(false);
      },
      error: (err) => {
        this.lookupLoading.set(false);
        this.loadedObligation.set(null);
        handleFinanceApiError(err, this.toast, 'Không tìm thấy khoản công nợ tương ứng.');
      },
    });
  }

  openConfirmModal(): void {
    if (!this.canManage()) return;
    if (!this.obligationId().trim()) {
      this.toast.warning('Vui lòng nhập mã khoản công nợ.');
      return;
    }
    if (!this.decisionRef().trim()) {
      this.toast.warning('Vui lòng nhập mã quyết định hoặc mã tham chiếu.');
      return;
    }
    if (!this.signedAmountVnd() || Number(this.signedAmountVnd()) === 0) {
      this.toast.warning('Nhập số âm để giảm hoặc số dương để tăng khoản công nợ.');
      return;
    }
    if (this.reason().trim().length < 5) {
      this.toast.warning('Vui lòng nhập lý do điều chỉnh chi tiết (tối thiểu 5 ký tự).');
      return;
    }
    this.confirmOpen.set(true);
  }

  submitAdjustment(): void {
    this.submitting.set(true);
    this.debtApi
      .applyAdminAdjustment({
        obligationType: this.obligationType(),
        obligationId: this.obligationId().trim(),
        decisionRef: this.decisionRef().trim(),
        reasonCode: this.reasonCode(),
        responsibility: this.responsibility(),
        signedAmountVnd: Number(this.signedAmountVnd()),
        reason: this.reason().trim(),
        version: Number(this.version()),
        holdId: this.holdId().trim() || undefined,
        createRefundIfOverpaid:
          this.obligationType() === 'AR' ? this.createRefundIfOverpaid() : undefined,
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.confirmOpen.set(false);
          this.lastResult.set(res);
          this.toast.success('Đã ghi nhận điều chỉnh công nợ.');
          this.loadObligationDetail();
        },
        error: (err) => {
          this.submitting.set(false);
          this.confirmOpen.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể áp dụng điều chỉnh công nợ.', () => {
            this.loadObligationDetail();
          });
        },
      });
  }
}

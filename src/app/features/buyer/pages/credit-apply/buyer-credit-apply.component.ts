import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import {
  BuyerCreditAccount,
  CreditApplicationItem,
} from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  CREDIT_ACCOUNT_STATUS_LABELS,
  CREDIT_APPLICATION_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  extractApiError,
} from '../../utils/debt-labels';

@Component({
  selector: 'app-buyer-credit-apply',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe],
  templateUrl: './buyer-credit-apply.component.html',
})
export class BuyerCreditApplyComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  readonly vendorId = this.route.snapshot.queryParamMap.get('vendorId');
  readonly vendorName = this.route.snapshot.queryParamMap.get('vendorName');

  readonly accountStatusLabels = CREDIT_ACCOUNT_STATUS_LABELS;
  readonly appStatusLabels = CREDIT_APPLICATION_STATUS_LABELS;
  readonly modeLabels = PAYMENT_MODE_LABELS;

  creditAccount = signal<BuyerCreditAccount | null>(null);
  applications = signal<CreditApplicationItem[]>([]);
  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  isAccepting = signal<boolean>(false);
  formError = signal<string | null>(null);

  // Application form
  requestedLimitVnd = signal<number>(50000000);
  purpose = signal<string>('Mua sỉ nông sản định kỳ cho cửa hàng và bếp ăn');
  verificationRef = signal<string>('');

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.debtApi.getBuyerCreditAccounts().subscribe({
      next: (accounts) => this.creditAccount.set(accounts.find((acc) => acc.vendorId === this.vendorId) ?? null),
      error: (err) => this.formError.set(extractApiError(err, 'Không thể tải hạn mức.').message),
    });

    this.debtApi.listBuyerCreditApplications().subscribe({
      next: (apps) => {
        this.applications.set(this.vendorId ? apps.filter((app) => app.vendorId === this.vendorId) : apps);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }

  hasPendingApplication(): boolean {
    return this.applications().some((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW');
  }

  submitApplication(): void {
    if (!this.vendorId || this.isSubmitting()) return;
    const limit = Number(this.requestedLimitVnd());
    const purpose = this.purpose().trim();
    const verificationRef = this.verificationRef().trim();

    if (!limit || limit < 1000000) {
      this.formError.set('Hạn mức đề xuất tối thiểu là 1.000.000 ₫.');
      return;
    }
    if (purpose.length < 5) {
      this.formError.set('Vui lòng mô tả mục đích sử dụng hạn mức (tối thiểu 5 ký tự).');
      return;
    }
    if (verificationRef.length < 3) {
      this.formError.set('Vui lòng nhập số giấy phép kinh doanh, mã số thuế hoặc số hợp đồng.');
      return;
    }

    this.isSubmitting.set(true);
    this.formError.set(null);

    this.debtApi
      .applyForCredit({
        vendorId: this.vendorId,
        requestedLimitVnd: limit,
        purpose,
        verificationRef,
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.verificationRef.set('');
          this.toast.success(
            'Đã gửi hồ sơ đăng ký hạn mức mua chịu.',
            'Đã nộp hồ sơ',
          );
          this.loadData();
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.formError.set(extractApiError(err, 'Không thể gửi hồ sơ đăng ký hạn mức.').message);
        },
      });
  }

  acceptPolicy(): void {
    const acc = this.creditAccount();
    if (!acc?.policy) return;
    this.isAccepting.set(true);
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
          this.isAccepting.set(false);
          this.toast.success('Hạn mức mua chịu đã được kích hoạt.', 'Thành công');
          this.loadData();
        },
        error: (err) => {
          this.isAccepting.set(false);
          const parsed = extractApiError(err, 'Không thể chấp nhận chính sách.');
          if (parsed.status === 409) {
            this.toast.warning('Phiên bản chính sách vừa thay đổi, đang tải lại.', 'Cập nhật');
            this.loadData();
          } else {
            this.toast.error(parsed.message, 'Lỗi');
          }
        },
      });
  }
}

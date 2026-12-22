import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { BuyerCreditAccount } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  CREDIT_ACCOUNT_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  extractApiError,
} from '../../utils/debt-labels';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss'
})
export class ProfileComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly debtApi = inject(DebtApiService);
  private readonly notification = inject(ToastService);

  readonly accountStatusLabels = CREDIT_ACCOUNT_STATUS_LABELS;
  readonly modeLabels = PAYMENT_MODE_LABELS;

  isLoading = signal(false);
  isSaving = signal(false);

  creditAccount = signal<BuyerCreditAccount | null>(null);
  isLoadingCredit = signal(true);
  creditLoadError = signal<string | null>(null);

  profile = {
    companyName: '',
    representative: '',
    email: '',
    phone: '',
    taxCode: '',
    headquarters: ''
  };

  ngOnInit(): void {
    this.loadProfile();
    this.loadCreditAccount();
  }

  loadCreditAccount(): void {
    this.isLoadingCredit.set(true);
    this.creditLoadError.set(null);
    this.debtApi.getBuyerCreditAccounts().subscribe({
      next: (accounts) => {
        this.creditAccount.set(accounts.find((acc) => acc.status === 'PENDING_ACCEPTANCE') ?? accounts[0] ?? null);
        this.isLoadingCredit.set(false);
      },
      error: (err) => {
        this.isLoadingCredit.set(false);
        this.creditLoadError.set(extractApiError(err, 'Không thể tải thông tin hạn mức mua chịu.').message);
      }
    });
  }

  loadProfile(): void {
    this.isLoading.set(true);
    this.authService.getMyProfile().subscribe({
      next: (user) => {
        this.isLoading.set(false);
        this.profile.representative = user.fullName || '';
        this.profile.email = user.email || '';
        this.profile.phone = user.phone || '';
        if (user.buyerProfile) {
          this.profile.companyName = user.buyerProfile.companyName || '';
          this.profile.taxCode = user.buyerProfile.taxCode || '';
        }
      },
      error: () => {
        this.isLoading.set(false);
        const u = this.authService.currentUser();
        if (u) {
          this.profile.representative = u.fullName || '';
          this.profile.email = u.email || '';
          this.profile.phone = u.phone || '';
          if (u.buyerProfile) {
            this.profile.companyName = u.buyerProfile.companyName || '';
            this.profile.taxCode = u.buyerProfile.taxCode || '';
          }
        }
      }
    });
  }

  saveProfile(): void {
    this.isSaving.set(true);
    const dto: any = {
      fullName: this.profile.representative,
      phone: this.profile.phone || null
    };

    if (this.authService.currentRole() === 'buyer' || this.authService.currentRole() === 'BUYER') {
      dto.buyerProfile = {
        companyName: this.profile.companyName || null,
        taxCode: this.profile.taxCode || null
      };
    }

    this.authService.updateProfile(dto).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.notification.success('Đã cập nhật thông tin doanh nghiệp.', 'Đã lưu');
      },
      error: (err) => {
        this.isSaving.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'Không thể lưu hồ sơ, vui lòng kiểm tra lại.';
        this.notification.error(msg, 'Lỗi lưu hồ sơ');
      }
    });
  }
}

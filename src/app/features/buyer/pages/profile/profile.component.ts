import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/auth/auth.service';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss'
})
export class ProfileComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly notification = inject(ToastService);

  isLoading = signal(false);
  isSaving = signal(false);

  profile = {
    companyName: '',
    representative: '',
    email: '',
    phone: '',
    taxCode: '',
    headquarters: '',
    creditLimit: 50000000,
    creditUsed: 0,
    creditAvailable: 50000000,
    creditTerm: 'NET 15 ngày từ ngày xuất hóa đơn VAT'
  };

  ngOnInit(): void {
    this.loadProfile();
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
        // Fallback to local session user if offline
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
      next: (updatedUser) => {
        this.isSaving.set(false);
        this.notification.success('Thông tin doanh nghiệp đã được cập nhật thành công từ máy chủ.', 'Đã lưu');
      },
      error: (err) => {
        this.isSaving.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'Không thể lưu hồ sơ, vui lòng kiểm tra lại.';
        this.notification.error(msg, 'Lỗi lưu hồ sơ');
      }
    });
  }
}

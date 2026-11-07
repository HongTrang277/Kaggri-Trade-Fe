import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { PurchaseService } from '../../../trade/purchase.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { AuthFeatureService } from '../../services/auth-feature.service';
import { LoginFormState } from '../../models/auth.model';
import { ToastService } from '../../../../shared/components/toast/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly purchase = inject(PurchaseService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly authFeatureService = inject(AuthFeatureService);
  private readonly toastService = inject(ToastService);

  // Form State
  formState: LoginFormState = {
    email: '',
    password: '',
    rememberMe: true,
  };

  errors: Partial<Record<keyof LoginFormState, string>> = {};
  showPassword = signal(false);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);

  togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  onSubmit(): void {
    this.errorMessage.set(null);

    // Validation
    const validation = this.authFeatureService.validateLoginForm(this.formState);
    if (!validation.valid) {
      this.errors = validation.errors;
      return;
    }

    this.errors = {};
    this.isLoading.set(true);

    this.authFeatureService.submitLogin(this.formState).subscribe({
      next: async (session) => {
        this.isLoading.set(false);
        this.toastService.success(
          `Chào mừng ${session.user.fullName} (${session.user.organizationName || 'Kaggri-Trade'}) đã đăng nhập thành công!`,
          'Đăng nhập thành công',
        );

        // Chuyển hướng theo vai trò được trả về từ cơ sở dữ liệu
        if (await this.purchase.resume()) return;
        const returnUrl = this.route.snapshot.queryParams['returnUrl'];
        const destination =
          (typeof returnUrl === 'string' && returnUrl.startsWith('/') && !returnUrl.startsWith('//')
            ? returnUrl
            : '') || this.authService.getRedirectUrlForRole(session.user.role);

        this.router.navigateByUrl(destination);
      },
      error: (err) => {
        this.isLoading.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          'Email hoặc mật khẩu không chính xác. Vui lòng thử lại!';
        this.errorMessage.set(msg);
        this.toastService.error(msg, 'Đăng nhập thất bại');
      },
    });
  }
}

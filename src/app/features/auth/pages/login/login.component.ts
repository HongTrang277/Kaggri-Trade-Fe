import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { AuthFeatureService } from '../../services/auth-feature.service';
import { LoginFormState } from '../../models/auth.model';
import { ToastService } from '../../../../shared/components/toast/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly authFeatureService = inject(AuthFeatureService);
  private readonly toastService = inject(ToastService);

  // Form State
  formState: LoginFormState = {
    email: '',
    password: '',
    rememberMe: true
  };

  errors: Partial<Record<keyof LoginFormState, string>> = {};
  showPassword = signal(false);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);

  togglePasswordVisibility(): void {
    this.showPassword.update(v => !v);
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
      next: (session) => {
        this.isLoading.set(false);
        this.toastService.success(
          `Chào mừng ${session.user.fullName} (${session.user.organizationName || 'Kaggri-Trade'}) đã đăng nhập thành công!`,
          'Đăng nhập thành công'
        );

        // Chuyển hướng theo vai trò được trả về từ cơ sở dữ liệu
        const returnUrl = this.route.snapshot.queryParams['returnUrl'];
        const fallback = this.authService.getRedirectUrlForRole(session.user.role);
        // Start the new account with fresh service state and keep redirects on this website.
        let destination = new URL(fallback, window.location.origin);
        if (returnUrl) {
          try {
            const requested = new URL(returnUrl, window.location.origin);
            if (requested.origin === window.location.origin) destination = requested;
          } catch { /* Fall back to the role's home page. */ }
        }
        window.location.replace(destination.href);
      },
      error: (err) => {
        this.isLoading.set(false);
        const msg = err?.status === 429 ? 'Bạn đã đăng nhập quá nhiều lần. Vui lòng chờ một phút rồi thử lại.'
          : err?.status === 0 ? 'Không kết nối được với máy chủ.'
          : err?.error?.error?.message || err?.error?.message || 'Email hoặc mật khẩu không chính xác. Vui lòng thử lại!';
        this.errorMessage.set(msg);
        this.toastService.error(msg, 'Đăng nhập thất bại');
      }
    });
  }
}

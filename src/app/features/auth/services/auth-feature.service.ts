import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { AuthService, AuthSession } from '../../../core/auth/auth.service';
import { UserRole } from '../../../core/models/role.model';
import { LoginFormState, MOCK_ACCOUNTS, MockAccount, RegisterFormState } from '../models/auth.model';
import { isValidPhone, normalizePhone } from '../../../shared/utils/phone';

@Injectable({
  providedIn: 'root'
})
export class AuthFeatureService {
  private readonly coreAuth = inject(AuthService);

  getMockAccounts(): MockAccount[] {
    return MOCK_ACCOUNTS;
  }

  getMockAccountByRole(role: UserRole): MockAccount | undefined {
    return MOCK_ACCOUNTS.find(acc => acc.role === role);
  }

  validateLoginForm(form: LoginFormState): { valid: boolean; errors: Partial<Record<keyof LoginFormState, string>> } {
    const errors: Partial<Record<keyof LoginFormState, string>> = {};

    if (!form.email || !form.email.trim()) {
      errors.email = 'Vui lòng nhập địa chỉ email';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Địa chỉ email không đúng định dạng';
    }

    if (!form.password) {
      errors.password = 'Vui lòng nhập mật khẩu';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors
    };
  }

  submitLogin(form: LoginFormState): Observable<AuthSession> {
    return this.coreAuth.login({
      email: form.email,
      password: form.password,
      role: form.role,
      rememberMe: form.rememberMe
    });
  }

  validateRegisterForm(form: RegisterFormState): { valid: boolean; errors: Partial<Record<keyof RegisterFormState, string>> } {
    const errors: Partial<Record<keyof RegisterFormState, string>> = {};

    if (!form.contactPerson || !form.contactPerson.trim()) {
      errors.contactPerson = 'Vui lòng nhập họ tên người liên hệ';
    } else if (form.contactPerson.length < 2 || form.contactPerson.length > 150) {
      errors.contactPerson = 'Họ tên phải từ 2 đến 150 ký tự';
    }

    if (!form.email || !form.email.trim()) {
      errors.email = 'Vui lòng nhập địa chỉ email';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Địa chỉ email không đúng định dạng';
    }

    if (form.phoneNumber && form.phoneNumber.trim()) {
      if (!isValidPhone(form.phoneNumber)) {
        errors.phoneNumber = 'Số điện thoại không hợp lệ. Ví dụ: 0987 654 321 hoặc +84 987 654 321';
      }
    }

    if (!form.password) {
      errors.password = 'Vui lòng nhập mật khẩu';
    } else if (form.password.length < 10) {
      errors.password = 'Mật khẩu backend yêu cầu tối thiểu 10 ký tự';
    }

    if (!form.confirmPassword) {
      errors.confirmPassword = 'Vui lòng xác nhận mật khẩu';
    } else if (form.password !== form.confirmPassword) {
      errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
    }

    if (!form.agreeTerms) {
      errors.agreeTerms = 'Bạn cần đồng ý với Điều khoản dịch vụ và Chính sách bảo mật';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors
    };
  }

  submitRegister(form: RegisterFormState): Observable<any> {
    const isVendor = form.role === 'vendor';
    return this.coreAuth.register({
      fullName: form.contactPerson,
      email: form.email.trim(),
      password: form.password,
      role: isVendor ? 'VENDOR' : 'BUYER',
      phone: form.phoneNumber?.trim() ? normalizePhone(form.phoneNumber) : undefined,
      buyerType: !isVendor ? (form.businessType === 'enterprise' ? 'BUSINESS' : 'INDIVIDUAL') : undefined,
      businessName: form.companyName || form.storeName
    });
  }

  sendEmailOtp(email: string): Observable<{ success: boolean; message: string }> {
    return of({
      success: true,
      message: `Mã OTP xác thực đã được gửi đến email ${email}. Vui lòng kiểm tra hộp thư!`
    });
  }
}

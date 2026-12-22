import { Injectable, signal, computed, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, map, catchError, of, throwError } from 'rxjs';
import { User, BuyerProfile, VendorProfile, AccountStatus } from '../models/user.model';
import { UserRole, ROLE_DEFINITIONS } from '../models/role.model';
import { ApiResponse } from '../models/api-response.model';
import { environment } from '../../../environments/environment';

export interface LoginCredentials {
  email: string;
  password?: string;
  role?: UserRole;
  rememberMe?: boolean;
}

export interface RegisterPayload {
  role: 'BUYER' | 'VENDOR' | 'buyer' | 'vendor' | UserRole;
  email: string;
  password?: string;
  fullName?: string;
  name?: string;
  phone?: string;
  buyerType?: 'INDIVIDUAL' | 'BUSINESS';
  businessName?: string;
}

export interface AuthSession {
  token: string;
  refreshToken?: string;
  user: User;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  // Khóa lưu trữ trong Session Storage
  private readonly TOKEN_KEY = 'kaggri_access_token';
  private readonly REFRESH_TOKEN_KEY = 'kaggri_refresh_token';
  private readonly USER_KEY = 'kaggri_auth_user';

  // Signals trạng thái người dùng
  readonly currentUser = signal<User | null>(this.getInitialUser());
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly currentRole = computed(() => this.currentUser()?.role ?? null);

  /**
   * Lấy User ban đầu từ Session Storage khi khởi động ứng dụng
   */
  private getInitialUser(): User | null {
    if (!this.isBrowser) return null;
    try {
      const rawUser = sessionStorage.getItem(this.USER_KEY);
      return rawUser ? JSON.parse(rawUser) : null;
    } catch {
      return null;
    }
  }

  /**
   * Lấy Access Token từ Session Storage
   */
  getToken(): string | null {
    if (!this.isBrowser) return null;
    return sessionStorage.getItem(this.TOKEN_KEY);
  }

  /**
   * Lấy Refresh Token từ Session Storage
   */
  getRefreshToken(): string | null {
    if (!this.isBrowser) return null;
    return sessionStorage.getItem(this.REFRESH_TOKEN_KEY);
  }

  /**
   * Đăng nhập hệ thống
   */
  login(credentials: LoginCredentials): Observable<AuthSession> {
    return this.http.post<ApiResponse<any>>(
      `${environment.apiUrl}/auth/login`,
      {
        email: credentials.email,
        password: credentials.password
      }
    ).pipe(
      map(res => this.mapAuthResponse(res)),
      tap(session => {
        this.saveSession(session);
        this.getMyProfile().pipe(catchError(() => of(null))).subscribe();
      })
    );
  }

  /**
   * Đăng ký tài khoản mới (không tự đăng nhập theo contract BE)
   */
  register(payload: RegisterPayload): Observable<any> {
    const roleUpper = (payload.role || 'BUYER').toUpperCase();
    const body: Record<string, any> = {
      role: roleUpper,
      email: payload.email,
      password: payload.password,
      fullName: payload.fullName || payload.name || 'Người dùng'
    };

    if (payload.phone && payload.phone.trim()) {
      body['phone'] = payload.phone.trim();
    }

    if (roleUpper === 'BUYER') {
      body['buyerType'] = payload.buyerType || 'INDIVIDUAL';
    }

    return this.http.post<ApiResponse<any>>(
      `${environment.apiUrl}/auth/register`,
      body
    ).pipe(
      map(res => res.data || res)
    );
  }

  /**
   * Cấp lại Access Token mới bằng Refresh Token trong Session Storage
   */
  refreshToken(): Observable<{ accessToken: string; refreshToken?: string }> {
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      return throwError(() => new Error('Không có refresh token khả dụng'));
    }

    return this.http.post<ApiResponse<any>>(
      `${environment.apiUrl}/auth/refresh`,
      { refreshToken }
    ).pipe(
      map(res => res.data || res),
      tap(res => {
        if (res?.accessToken) {
          this.saveAccessToken(res.accessToken, res.refreshToken);
        }
      })
    );
  }

  /**
   * Lấy thông tin tài khoản hiện tại từ BE GET /auth/me
   */
  getMe(): Observable<User> {
    return this.http.get<ApiResponse<any>>(`${environment.apiUrl}/auth/me`).pipe(
      map(res => {
        const raw = res.data || res;
        const user = this.mapUser(raw);
        this.currentUser.set(user);
        if (this.isBrowser) {
          sessionStorage.setItem(this.USER_KEY, JSON.stringify(user));
        }
        return user;
      })
    );
  }

  /**
   * Lấy hồ sơ người dùng đầy đủ từ GET /users/me
   */
  getMyProfile(): Observable<User> {
    return this.http.get<ApiResponse<any>>(`${environment.apiUrl}/users/me`).pipe(
      map(res => {
        const raw = res.data || res;
        const user = this.mapUser(raw);
        this.currentUser.set(user);
        if (this.isBrowser) {
          sessionStorage.setItem(this.USER_KEY, JSON.stringify(user));
        }
        return user;
      })
    );
  }

  /**
   * Cập nhật hồ sơ người dùng PATCH /users/me
   */
  updateProfile(dto: {
    fullName?: string;
    phone?: string | null;
    buyerProfile?: { companyName?: string | null; taxCode?: string | null };
    vendorProfile?: { displayName?: string | null };
  }): Observable<User> {
    return this.http.patch<ApiResponse<any>>(`${environment.apiUrl}/users/me`, dto).pipe(
      map(res => {
        const raw = res.data || res;
        const user = this.mapUser(raw);
        this.currentUser.set(user);
        if (this.isBrowser) {
          sessionStorage.setItem(this.USER_KEY, JSON.stringify(user));
        }
        return user;
      })
    );
  }

  /**
   * Đăng xuất: gọi Backend thu hồi token và xoá Session Storage
   */
  logout(): void {
    if (this.isBrowser) {
      this.http.post(`${environment.apiUrl}/auth/logout`, {}).pipe(
        catchError(() => of(null))
      ).subscribe();
    }
    this.clearSession();
  }

  clearSession(): void {
    if (this.isBrowser) {
      sessionStorage.removeItem(this.TOKEN_KEY);
      sessionStorage.removeItem(this.REFRESH_TOKEN_KEY);
      sessionStorage.removeItem(this.USER_KEY);
    }
    this.currentUser.set(null);
  }

  /**
   * Lưu Access Token, Refresh Token và thông tin User vào Session Storage
   */
  private saveSession(session: AuthSession): void {
    if (!this.isBrowser) return;

    sessionStorage.setItem(this.TOKEN_KEY, session.token);
    if (session.refreshToken) {
      sessionStorage.setItem(this.REFRESH_TOKEN_KEY, session.refreshToken);
    }
    sessionStorage.setItem(this.USER_KEY, JSON.stringify(session.user));

    this.currentUser.set(session.user);
  }

  /**
   * Cập nhật Token trong Session Storage (khi Silent Refresh)
   */
  saveAccessToken(newToken: string, newRefreshToken?: string): void {
    if (!this.isBrowser) return;
    sessionStorage.setItem(this.TOKEN_KEY, newToken);
    if (newRefreshToken) {
      sessionStorage.setItem(this.REFRESH_TOKEN_KEY, newRefreshToken);
    }
  }

  private mapUser(rawUser: any): User {
    const fullName = rawUser.fullName || rawUser.name || 'Người dùng Kaggri-Trade';
    const roleNormalized = (rawUser.role || 'buyer').toString().toLowerCase() as UserRole;

    return {
      id: rawUser.id,
      email: rawUser.email,
      fullName: fullName,
      role: roleNormalized,
      phone: rawUser.phone,
      accountStatus: rawUser.accountStatus,
      buyerProfile: rawUser.buyerProfile ?? null,
      vendorProfile: rawUser.vendorProfile ?? null,
      organizationName:
        rawUser.buyerProfile?.companyName ||
        rawUser.vendorProfile?.displayName ||
        rawUser.businessName ||
        rawUser.organizationName ||
        undefined,
      isVerified: rawUser.accountStatus === 'ACTIVE' || rawUser.vendorProfile?.approvalStatus === 'APPROVED',
      avatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=0d623b&color=ffffff&bold=true`
    };
  }

  /**
   * Chuẩn hoá dữ liệu trả về từ Backend sang định dạng AuthSession của Frontend
   */
  private mapAuthResponse(res: any): AuthSession {
    const payload = res.data || res;
    const rawUser = payload.user || {};
    const user = this.mapUser(rawUser);

    return {
      token: payload.accessToken,
      refreshToken: payload.refreshToken,
      user
    };
  }

  getRedirectUrlForRole(role: UserRole | string): string {
    const roleKey = (role || 'buyer').toString().toLowerCase() as UserRole;
    return ROLE_DEFINITIONS[roleKey]?.defaultRedirect || '/';
  }
}

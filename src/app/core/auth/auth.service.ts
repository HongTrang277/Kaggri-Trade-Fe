import { Injectable, signal, computed, inject, PLATFORM_ID, DestroyRef } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, map, catchError, of, defer, from, firstValueFrom, switchMap } from 'rxjs';
import { BuyerDocument, BuyerDocumentType, UpdateProfilePayload, User } from '../models/user.model';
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

interface SharedAuthSession extends AuthSession {
  sessionId: string;
}

interface RefreshedTokens {
  accessToken: string;
  refreshToken?: string;
}

const AUTH_SESSION_KEY = 'kaggri_auth_session';
const AUTH_REFRESH_LOCK = 'kaggri_auth_refresh';
const AUTH_STATE_LOCK = 'kaggri_auth_state';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private activeSessionId: string | null = null;

  // Signals trạng thái người dùng
  readonly currentUser = signal<User | null>(null);
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly currentRole = computed(() => this.currentUser()?.role ?? null);

  constructor() {
    if (!this.isBrowser) return;
    // Sessions created by older versions were specific to each tab.
    for (const key of ['kaggri_access_token', 'kaggri_refresh_token', 'kaggri_auth_user']) {
      sessionStorage.removeItem(key);
    }
    window.addEventListener('storage', this.onStorageChange);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', this.onStorageChange));
    const session = this.readSession();
    this.activeSessionId = session?.sessionId ?? null;
    this.currentUser.set(session?.user ?? null);
  }

  private readSession(): SharedAuthSession | null {
    if (!this.isBrowser) return null;
    try {
      const raw = localStorage.getItem(AUTH_SESSION_KEY);
      const session = raw ? JSON.parse(raw) as SharedAuthSession : null;
      return session?.sessionId && session.token && session.user?.id ? session : null;
    } catch {
      return null;
    }
  }

  private readonly onStorageChange = (event: StorageEvent): void => {
    if (event.storageArea !== localStorage || (event.key !== AUTH_SESSION_KEY && event.key !== null)) return;
    const session = this.readSession();
    if ((session?.sessionId ?? null) !== this.activeSessionId) {
      // Discard all page and service state belonging to the previous account.
      this.currentUser.set(null);
      window.location.replace(session ? this.getRedirectUrlForRole(session.user.role) : '/auth/login');
      return;
    }
    this.currentUser.set(session?.user ?? null);
  };

  getSessionId(): string | null {
    return this.activeSessionId;
  }

  isSessionCurrent(sessionId: string | null): boolean {
    return this.activeSessionId === sessionId && (this.readSession()?.sessionId ?? null) === sessionId;
  }

  private currentSession(): SharedAuthSession | null {
    const session = this.readSession();
    return session?.sessionId === this.activeSessionId ? session : null;
  }

  getToken(): string | null {
    return this.currentSession()?.token ?? null;
  }

  /**
   * Lấy Refresh Token của phiên dùng chung.
   */
  getRefreshToken(): string | null {
    return this.currentSession()?.refreshToken ?? null;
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
      switchMap(session => from(this.saveSession(session)).pipe(
        switchMap(() => this.getMyProfile().pipe(catchError(() => of(null)))),
        map(user => ({ ...session, user: user ?? session.user }))
      ))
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

  refreshToken(failedToken = this.getToken(), sessionId = this.getSessionId()): Observable<RefreshedTokens> {
    return defer(() => from(this.refreshSharedSession(failedToken, sessionId)));
  }

  private async refreshSharedSession(failedToken: string | null, sessionId: string | null): Promise<RefreshedTokens> {
    const refresh = async (): Promise<RefreshedTokens> => {
      const session = this.currentSession();
      if (!session || session.sessionId !== sessionId || !session.refreshToken) {
        throw new Error('Phiên đăng nhập đã thay đổi');
      }
      // Another tab may have already rotated the refresh token while we waited.
      if (failedToken && session.token !== failedToken) {
        return { accessToken: session.token, refreshToken: session.refreshToken };
      }
      let tokens: RefreshedTokens;
      try {
        tokens = await firstValueFrom(this.http.post<ApiResponse<RefreshedTokens>>(
          `${environment.apiUrl}/auth/refresh`, { refreshToken: session.refreshToken }
        ).pipe(map(res => res.data || res as unknown as RefreshedTokens)));
      } catch (error) {
        // Browsers without Web Locks can race a refresh from another tab.
        // Allow the winning refresh to publish its new tokens before failing.
        if (!navigator.locks && (error as { status?: number })?.status === 401) {
          for (let attempt = 0; attempt < 10; attempt++) {
            await new Promise(resolve => setTimeout(resolve, 100));
            const latest = this.currentSession();
            if (!latest || latest.sessionId !== sessionId) break;
            if (latest.token !== session.token) return { accessToken: latest.token, refreshToken: latest.refreshToken };
          }
        }
        throw error;
      }
      return this.withStateLock(() => {
        const latest = this.currentSession();
        if (!latest || latest.sessionId !== sessionId) {
          this.revokeSession(tokens.accessToken);
          throw new Error('Phiên đăng nhập đã thay đổi');
        }
        if (latest.token !== session.token) {
          return { accessToken: latest.token, refreshToken: latest.refreshToken };
        }
        this.writeSession({ ...latest, token: tokens.accessToken, refreshToken: tokens.refreshToken ?? latest.refreshToken });
        return tokens;
      });
    };
    return this.isBrowser && navigator.locks ? navigator.locks.request(AUTH_REFRESH_LOCK, refresh) : refresh();
  }

  /**
   * Lấy thông tin tài khoản hiện tại từ BE GET /auth/me
   */
  getMe(): Observable<User> {
    const sessionId = this.getSessionId();
    return this.http.get<ApiResponse<any>>(`${environment.apiUrl}/auth/me`).pipe(
      switchMap(res => {
        const raw = res.data || res;
        const user = this.mapUser(raw);
        return from(this.updateSessionUser(user, sessionId)).pipe(map(() => user));
      })
    );
  }

  /**
   * Lấy hồ sơ người dùng đầy đủ từ GET /users/me
   */
  getMyProfile(): Observable<User> {
    const sessionId = this.getSessionId();
    return this.http.get<ApiResponse<any>>(`${environment.apiUrl}/users/me`).pipe(
      switchMap(res => {
        const raw = res.data || res;
        const user = this.mapUser(raw);
        return from(this.updateSessionUser(user, sessionId)).pipe(map(() => user));
      })
    );
  }

  /**
   * Cập nhật hồ sơ người dùng PATCH /users/me (payload phẳng khớp BE UpdateProfileDto)
   */
  updateProfile(dto: UpdateProfilePayload): Observable<User> {
    const sessionId = this.getSessionId();
    return this.http.patch<ApiResponse<any>>(`${environment.apiUrl}/users/me`, dto).pipe(
      switchMap(res => {
        const raw = res.data || res;
        const user = this.mapUser(raw);
        return from(this.updateSessionUser(user, sessionId)).pipe(map(() => user));
      })
    );
  }

  listBuyerDocuments(): Observable<BuyerDocument[]> {
    return this.http.get<ApiResponse<BuyerDocument[]>>(`${environment.apiUrl}/users/me/buyer-documents`).pipe(
      map(res => res.data || (res as unknown as BuyerDocument[]))
    );
  }

  uploadBuyerDocument(params: {
    file: File;
    documentType: BuyerDocumentType;
    issuedAt?: string;
    expiresAt?: string;
  }): Observable<BuyerDocument> {
    const form = new FormData();
    form.append('file', params.file);
    form.append('documentType', params.documentType);
    if (params.issuedAt) form.append('issuedAt', params.issuedAt);
    if (params.expiresAt) form.append('expiresAt', params.expiresAt);
    return this.http.post<ApiResponse<BuyerDocument>>(`${environment.apiUrl}/users/me/buyer-documents`, form).pipe(
      map(res => res.data || (res as unknown as BuyerDocument))
    );
  }

  downloadBuyerDocument(documentId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/users/me/buyer-documents/${documentId}/download`, {
      responseType: 'blob'
    });
  }

  deleteBuyerDocument(documentId: string): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/users/me/buyer-documents/${documentId}`);
  }

  submitBuyerKyc(): Observable<User> {
    const sessionId = this.getSessionId();
    return this.http.post<ApiResponse<any>>(`${environment.apiUrl}/users/me/buyer-kyc/submit`, {}).pipe(
      switchMap(res => {
        const raw = res.data || res;
        const user = this.mapUser(raw);
        return from(this.updateSessionUser(user, sessionId)).pipe(map(() => user));
      })
    );
  }

  async logout(): Promise<void> {
    const sessionId = this.getSessionId();
    const previous = await this.withStateLock(() => this.removeSession(sessionId));
    if (previous?.token) this.revokeSession(previous.token);
  }

  private revokeSession(token: string): void {
    this.http.post(`${environment.apiUrl}/auth/logout`, {}, {
      headers: { Authorization: `Bearer ${token}` }, keepalive: true,
    }).pipe(catchError(() => of(null))).subscribe();
  }

  clearSession(sessionId = this.getSessionId()): Promise<boolean> {
    return this.withStateLock(() => this.removeSession(sessionId) !== undefined);
  }

  private removeSession(sessionId: string | null): SharedAuthSession | null | undefined {
    if (!this.isSessionCurrent(sessionId)) return undefined;
    const previous = this.currentSession();
    if (this.isBrowser) localStorage.removeItem(AUTH_SESSION_KEY);
    this.activeSessionId = null;
    this.currentUser.set(null);
    return previous;
  }

  private async saveSession(session: AuthSession): Promise<void> {
    if (!this.isBrowser) return;
    const sessionId = Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join('-');
    const previous = await this.withStateLock(() => {
      const prior = this.readSession();
      this.writeSession({ ...session, sessionId });
      return prior;
    });
    if (previous?.token && previous.token !== session.token) this.revokeSession(previous.token);
  }

  private withStateLock<T>(operation: () => T): Promise<T> {
    return this.isBrowser && navigator.locks
      ? navigator.locks.request(AUTH_STATE_LOCK, operation)
      : Promise.resolve().then(operation);
  }

  private writeSession(session: SharedAuthSession): void {
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    this.activeSessionId = session.sessionId;
    this.currentUser.set(session.user);
  }

  private updateSessionUser(user: User, sessionId: string | null): Promise<void> {
    return this.withStateLock(() => {
      const session = this.currentSession();
      if (session && session.sessionId === sessionId && session.user.id === user.id) {
        this.writeSession({ ...session, user });
      }
    });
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
      createdAt: rawUser.createdAt,
      updatedAt: rawUser.updatedAt,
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

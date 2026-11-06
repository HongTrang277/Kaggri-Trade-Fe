import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) {
        const isAuthEndpoint =
          req.url.includes('/auth/login') ||
          req.url.includes('/auth/refresh') ||
          req.url.includes('/auth/register');

        // Nếu chính request đăng nhập/refresh token bị 401 -> dọn phiên và đưa về đăng nhập
        if (isAuthEndpoint) {
          authService.logout();
          router.navigate(['/auth/login'], {
            queryParams: { returnUrl: router.url },
          });
          return throwError(() => error);
        }

        // Không có refresh token trong session -> logout ngay
        if (!authService.getRefreshToken()) {
          authService.logout();
          router.navigate(['/auth/login'], {
            queryParams: { returnUrl: router.url },
          });
          return throwError(() => error);
        }

        if (isRefreshing) {
          // Yêu cầu đang nhận 401 xếp hàng đợi refresh token của request đầu tiên hoàn tất
          return refreshTokenSubject.pipe(
            filter((token) => token !== null),
            take(1),
            switchMap((newToken) => {
              const retryReq = req.clone({
                setHeaders: {
                  Authorization: `Bearer ${newToken}`,
                },
              });
              return next(retryReq);
            }),
          );
        } else {
          isRefreshing = true;
          refreshTokenSubject.next(null);

          return authService.refreshToken().pipe(
            switchMap((res) => {
              isRefreshing = false;
              refreshTokenSubject.next(res.accessToken);

              const retryReq = req.clone({
                setHeaders: {
                  Authorization: `Bearer ${res.accessToken}`,
                },
              });
              return next(retryReq);
            }),
            catchError((refreshErr) => {
              isRefreshing = false;
              refreshTokenSubject.next(null);
              // Refresh token xoay vòng bị thu hồi hoặc hết hạn -> xóa sạch session
              authService.logout();
              router.navigate(['/auth/login'], {
                queryParams: { returnUrl: router.url },
              });
              return throwError(() => refreshErr);
            }),
          );
        }
      }

      return throwError(() => error);
    }),
  );
};

import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
let refreshing: Observable<{ accessToken: string; refreshToken?: string }> | undefined;
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const expire = () => {
    auth.clearSession();
    void router.navigate(['/auth/login'], { queryParams: { returnUrl: router.url } });
  };
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401 || /\/auth\/(login|register|refresh|logout)(?:$|\?)/.test(req.url))
        return throwError(() => error);
      if (!auth.getRefreshToken()) {
        expire();
        return throwError(() => error);
      }
      if (!refreshing)
        refreshing = auth.refreshToken().pipe(
          finalize(() => {
            refreshing = undefined;
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
      return refreshing.pipe(
        switchMap((tokens) =>
          next(req.clone({ setHeaders: { Authorization: 'Bearer ' + tokens.accessToken } })),
        ),
        catchError((refreshError) => {
          if (refreshError.status === 401 || refreshError.status === 403) expire();
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};

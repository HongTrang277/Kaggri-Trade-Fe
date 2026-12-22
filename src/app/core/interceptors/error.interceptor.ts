import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
let refreshing: { sessionId: string | null; request: Observable<{ accessToken: string; refreshToken?: string }> } | undefined;
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const sessionId = auth.getSessionId();
  const failedToken = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? null;
  const expire = () => {
    if (!auth.isSessionCurrent(sessionId)) return;
    void auth.clearSession(sessionId).then(cleared => {
      if (cleared && auth.isSessionCurrent(null)) {
        void router.navigate(['/auth/login'], { queryParams: { returnUrl: router.url } });
      }
    });
  };
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401 || /\/auth\/(login|register|refresh|logout)(?:$|\?)/.test(req.url))
        return throwError(() => error);
      if (!auth.isSessionCurrent(sessionId)) return throwError(() => error);
      if (!auth.getRefreshToken()) {
        expire();
        return throwError(() => error);
      }
      if (!refreshing || refreshing.sessionId !== sessionId) {
        const request = auth.refreshToken(failedToken, sessionId).pipe(
          finalize(() => {
            if (refreshing?.request === request) refreshing = undefined;
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
        refreshing = { sessionId, request };
      }
      return refreshing.request.pipe(
        switchMap((tokens) => auth.isSessionCurrent(sessionId)
          ? next(req.clone({ setHeaders: { Authorization: 'Bearer ' + tokens.accessToken } }))
          : throwError(() => error)),
        catchError((refreshError) => {
          if (refreshError.status === 401 || refreshError.status === 403) expire();
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};

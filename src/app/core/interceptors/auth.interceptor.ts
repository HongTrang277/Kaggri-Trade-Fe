import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();

  // Kiểm tra nếu request gửi tới API backend
  const isApiUrl = req.url.startsWith(environment.apiUrl) || req.url.includes('/api/v1/');

  const headers: Record<string, string> = {};
  if (token && isApiUrl) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const modifiedReq = req.clone({
    setHeaders: headers,
    // Luôn gửi kèm HTTP-Only Cookie (refresh token) đối với các request gọi tới API
    withCredentials: isApiUrl ? true : req.withCredentials,
  });

  return next(modifiedReq);
};

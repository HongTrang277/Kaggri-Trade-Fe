import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';

export interface SepayConfig {
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export interface PaymentInitiation {
  paymentId: string;
  attemptId: string;
  orderId: string;
  provider: string;
  paymentReference: string;
  amountVnd: number;
  currency: string;
  status: string;
  expiresAt: string;
  qrCodeUrl?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
}

export interface OrderPaymentStatus {
  orderId: string;
  orderNumber: string;
  paymentId: string | null;
  status: string;
  amountVnd: number;
  currency: string;
  provider: string | null;
  paymentReference: string | null;
  paidAt: string | null;
  paymentExpiresAt: string | null;
  remainingSeconds: number;
}

@Injectable({
  providedIn: 'root'
})
export class PaymentService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  readonly sepayConfig: SepayConfig = {
    bankName: 'VietinBank',
    accountNumber: '0934853814',
    accountName: 'VO HOANG VU'
  };

  /**
   * Sinh link ảnh QR VietQR chuẩn SePay
   */
  generateSepayQrUrl(amount: number, transferCode: string): string {
    const encodedDes = encodeURIComponent(transferCode);
    const encodedName = encodeURIComponent(this.sepayConfig.accountName);
    return `https://qr.sepay.vn/img?bank=${this.sepayConfig.bankName}&acc=${this.sepayConfig.accountNumber}&template=compact&amount=${amount}&des=${encodedDes}&accountName=${encodedName}`;
  }

  /**
   * Tạo mã tham chiếu SePay dạng KTB + 8 ký tự hex/alphanumeric khớp với Regex KTB[A-Z0-9]{8}
   */
  generateTransferCode(seed?: string): string {
    if (seed) {
      const clean = seed.replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase().padStart(8, '0');
      return `KTB${clean}`;
    }
    const rand = Math.random().toString(36).substring(2, 10).toUpperCase().padEnd(8, '9');
    return `KTB${rand}`;
  }

  /**
   * Khởi tạo thanh toán với Backend (POST /payments/orders/:orderId/initiate)
   */
  initiatePayment(orderId: string, idempotencyKey?: string): Observable<PaymentInitiation | null> {
    const headers: Record<string, string> = {};
    if (idempotencyKey) {
      headers['idempotency-key'] = idempotencyKey;
    }
    return this.http.post<ApiResponse<PaymentInitiation>>(`${this.baseUrl}/payments/orders/${orderId}/initiate`, {}, { headers }).pipe(
      map(res => res.data),
      catchError(err => {
        console.warn('Backend payment initiate skipped or failed:', err);
        return of(null);
      })
    );
  }

  /**
   * Kiểm tra tình trạng thanh toán của đơn hàng (GET /payments/orders/:orderId)
   */
  getOrderPaymentStatus(orderId: string): Observable<OrderPaymentStatus | null> {
    return this.http.get<ApiResponse<OrderPaymentStatus>>(`${this.baseUrl}/payments/orders/${orderId}`).pipe(
      map(res => res.data),
      catchError(() => of(null))
    );
  }
}

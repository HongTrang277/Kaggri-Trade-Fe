import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { PaymentApiService } from './payment-api.service';
import {
  PaymentInitiationResponse,
  OrderPaymentResponse,
  PaymentAttemptResponse,
  PaymentTransactionResponse,
  ProviderResultSummary,
  MockExpiredOrderResponse,
} from '../../shared/models/payment.model';

export type PaymentInitiation = PaymentInitiationResponse;
export type OrderPaymentStatus = OrderPaymentResponse;

@Injectable({
  providedIn: 'root'
})
export class PaymentService {
  private readonly paymentApi = inject(PaymentApiService);

  /**
   * Khởi tạo thanh toán với Backend (POST /payments/orders/:orderId/initiate)
   * Header Idempotency-Key bắt buộc
   */
  initiatePayment(orderId: string, idempotencyKey?: string): Observable<PaymentInitiationResponse | null> {
    return this.paymentApi.initiatePayment(orderId, idempotencyKey).pipe(
      catchError(err => {
        console.warn('Backend payment initiate skipped or failed:', err);
        return of(null);
      })
    );
  }

  /**
   * Kiểm tra tình trạng thanh toán của đơn hàng (GET /payments/orders/:orderId)
   */
  getOrderPaymentStatus(orderId: string): Observable<OrderPaymentResponse | null> {
    return this.paymentApi.getOrderPayment(orderId).pipe(
      catchError(() => of(null))
    );
  }

  /**
   * Danh sách lần thử thanh toán
   */
  listAttempts(paymentId: string): Observable<PaymentAttemptResponse[]> {
    return this.paymentApi.listAttempts(paymentId).pipe(
      catchError(() => of([]))
    );
  }

  /**
   * Lịch sử giao dịch thu và hoàn
   */
  listTransactions(paymentId: string): Observable<PaymentTransactionResponse[]> {
    return this.paymentApi.listTransactions(paymentId).pipe(
      catchError(() => of([]))
    );
  }

  /**
   * [DEV/TEST] Mô phỏng kết quả thanh toán từ cổng (SUCCESS, FAILURE, PENDING, EXPIRED)
   */
  resolveMockPayment(attemptId: string, result: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'EXPIRED' = 'SUCCESS'): Observable<ProviderResultSummary | null> {
    return this.paymentApi.resolveMockPayment(attemptId, { result }).pipe(
      catchError(err => {
        console.warn('Mock payment resolve error:', err);
        return of(null);
      })
    );
  }

  /**
   * [PayOS] Tạo link thanh toán PayOS VietQR
   */
  createPayosCheckout(orderId: string) {
    return this.paymentApi.createPayosCheckout(orderId);
  }

  /**
   * [DEV/TEST] Đưa đơn về hết hạn ngay để test (Module 6 test flow)
   */
  expireOrderNow(orderId: string): Observable<MockExpiredOrderResponse | null> {
    return this.paymentApi.expireOrderNow(orderId).pipe(
      catchError(err => {
        console.warn('Expire order now error:', err);
        return of(null);
      })
    );
  }
}

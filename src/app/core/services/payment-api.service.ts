import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  PaymentInitiationResponse,
  OrderPaymentResponse,
  PaymentAttemptResponse,
  PaymentTransactionResponse,
  AdminPaymentListItem,
  AdminPaymentDetail,
  AdminPaymentPaginationResponse,
  PaymentAuditEventResponse,
  PaymentRefundResponse,
  ProviderResultSummary,
  MockExpiredOrderResponse,
  AdminPaymentQueryParams,
  ReconcilePaymentPayload,
  RefundRequestPayload,
  ResolveMockPaymentPayload,
  ExecuteMockRefundPayload
} from '../../shared/models/payment.model';

@Injectable({
  providedIn: 'root'
})
export class PaymentApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  // ==============================================================
  // 1. BUYER PAYMENTS APIS (/api/v1/payments)
  // ==============================================================

  /**
   * Tạo hoặc lấy lần thử thanh toán đang hợp lệ của đơn hàng (Module 6)
   * Header Idempotency-Key bắt buộc
   * POST /api/v1/payments/orders/:orderId/initiate
   */
  initiatePayment(orderId: string, idempotencyKey?: string): Observable<PaymentInitiationResponse> {
    const key =
      idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'idemp-' + Math.random().toString(36).substring(2) + Date.now().toString(36));
    const headers = { 'Idempotency-Key': key };

    return this.http.post<ApiResponse<PaymentInitiationResponse>>(
      `${this.baseUrl}/payments/orders/${orderId}/initiate`,
      {},
      { headers }
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem tình trạng thanh toán của đơn hàng (status, thời gian còn lại, tóm tắt hoàn tiền)
   * GET /api/v1/payments/orders/:orderId
   */
  getOrderPayment(orderId: string): Observable<OrderPaymentResponse> {
    return this.http.get<ApiResponse<OrderPaymentResponse>>(
      `${this.baseUrl}/payments/orders/${orderId}`
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem các lần thử thanh toán của một thanh toán
   * GET /api/v1/payments/:paymentId/attempts
   */
  listAttempts(paymentId: string): Observable<PaymentAttemptResponse[]> {
    return this.http.get<ApiResponse<PaymentAttemptResponse[]>>(
      `${this.baseUrl}/payments/${paymentId}/attempts`
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem lịch sử giao dịch thanh toán và hoàn tiền
   * GET /api/v1/payments/:paymentId/transactions
   */
  listTransactions(paymentId: string): Observable<PaymentTransactionResponse[]> {
    return this.http.get<ApiResponse<PaymentTransactionResponse[]>>(
      `${this.baseUrl}/payments/${paymentId}/transactions`
    ).pipe(
      map(res => res.data)
    );
  }

  // ==============================================================
  // 2. ADMIN PAYMENTS APIS (/api/v1/admin/payments)
  // ==============================================================

  /**
   * Danh sách thanh toán phía Quản trị viên (lọc theo trạng thái, người mua, mã đơn, cờ đối soát)
   * GET /api/v1/admin/payments
   */
  listAdminPayments(query?: AdminPaymentQueryParams): Observable<AdminPaymentPaginationResponse> {
    let params = new HttpParams();
    if (query?.status) params = params.set('status', query.status);
    if (query?.buyerId) params = params.set('buyerId', query.buyerId);
    if (query?.orderNumber) params = params.set('orderNumber', query.orderNumber);
    if (query?.requiresReconciliation !== undefined) {
      params = params.set('requiresReconciliation', query.requiresReconciliation.toString());
    }
    if (query?.fromDate) params = params.set('fromDate', query.fromDate);
    if (query?.toDate) params = params.set('toDate', query.toDate);
    if (query?.page) params = params.set('page', query.page.toString());
    if (query?.limit) params = params.set('limit', query.limit.toString());

    return this.http.get<ApiResponse<AdminPaymentPaginationResponse>>(
      `${this.baseUrl}/admin/payments`,
      { params }
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Chi tiết thanh toán: lần thử, giao dịch, phân bổ theo đơn con, hoàn tiền, audit và cờ đối soát
   * GET /api/v1/admin/payments/:paymentId
   */
  getAdminPaymentDetail(paymentId: string): Observable<AdminPaymentDetail> {
    return this.http.get<ApiResponse<AdminPaymentDetail>>(
      `${this.baseUrl}/admin/payments/${paymentId}`
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem lịch sử audit của thanh toán
   * GET /api/v1/admin/payments/:paymentId/audit-trail
   */
  getAuditTrail(paymentId: string): Observable<PaymentAuditEventResponse[]> {
    return this.http.get<ApiResponse<PaymentAuditEventResponse[]>>(
      `${this.baseUrl}/admin/payments/${paymentId}/audit-trail`
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Ghi nhận quyết định đối soát cho khoản ngoại lệ (Chỉ gỡ cờ cần đối soát)
   * POST /api/v1/admin/payments/:paymentId/reconcile
   */
  reconcilePayment(paymentId: string, payload: ReconcilePaymentPayload): Observable<AdminPaymentListItem> {
    return this.http.post<ApiResponse<AdminPaymentListItem>>(
      `${this.baseUrl}/admin/payments/${paymentId}/reconcile`,
      payload
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Thực hiện hoàn toàn bộ phần còn lại của nghĩa vụ hoàn tiền (khi ở REFUND_REQUIRED)
   * Header Idempotency-Key bắt buộc
   * POST /api/v1/admin/payments/:paymentId/refunds
   */
  requestRefund(paymentId: string, payload: RefundRequestPayload, idempotencyKey?: string): Observable<PaymentRefundResponse> {
    const key = idempotencyKey || crypto.randomUUID();
    const headers = { 'Idempotency-Key': key };

    return this.http.post<ApiResponse<PaymentRefundResponse>>(
      `${this.baseUrl}/admin/payments/${paymentId}/refunds`,
      payload,
      { headers }
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Thử lại lệnh hoàn tiền đã thất bại
   * POST /api/v1/admin/payments/refunds/:refundId/retry
   */
  retryRefund(refundId: string): Observable<PaymentRefundResponse> {
    return this.http.post<ApiResponse<PaymentRefundResponse>>(
      `${this.baseUrl}/admin/payments/refunds/${refundId}/retry`,
      {}
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * [PayOS] Tạo link thanh toán PayOS VietQR (Tự động Return URL khi thanh toán xong)
   * POST /api/v1/payments/payos/orders/:orderId/checkout
   */
  createPayosCheckout(orderId: string): Observable<{
    orderId: string;
    orderCode: number;
    checkoutUrl: string;
    qrCode: string;
    accountNumber: string;
    accountName: string;
    amount: number;
    description: string;
  }> {
    return this.http.post<ApiResponse<any>>(
      `${this.baseUrl}/payments/payos/orders/${orderId}/checkout`,
      {}
    ).pipe(map(res => res.data));
  }

  /**
   * [DEV/TEST] Kích hoạt giả lập webhook SePay trực tiếp để duyệt đơn tức thì (Không cần Tunnel / Ngrok)
   * POST /api/v1/payments/sepay/webhook
   */
  simulateSepayWebhook(reference: string, amountVnd: number): Observable<any> {
    const payload = {
      id: Math.floor(Math.random() * 10000000),
      gateway: 'VietinBank',
      transactionDate: new Date().toISOString().replace('T', ' ').slice(0, 19),
      accountNumber: '0934853814',
      amountIn: amountVnd,
      code: reference,
      transactionContent: `Chuyen khoan ${reference}`,
      referenceNumber: `FT${Date.now()}`
    };
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/payments/sepay/webhook`, payload).pipe(
      map(res => res.data)
    );
  }

  // ==============================================================
  // 3. DEV / MOCK PAYMENTS SIMULATOR (/api/v1/dev/mock-payments)
  // ==============================================================

  /**
   * [DEV/TEST] Mô phỏng kết quả từ cổng thanh toán (SUCCESS, FAILURE, PENDING, EXPIRED)
   * POST /api/v1/dev/mock-payments/:attemptId/resolve
   */
  resolveMockPayment(attemptId: string, payload: ResolveMockPaymentPayload): Observable<ProviderResultSummary> {
    return this.http.post<ApiResponse<ProviderResultSummary>>(
      `${this.baseUrl}/dev/mock-payments/${attemptId}/resolve`,
      payload
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * [DEV/TEST] Đưa đơn về quá hạn thanh toán ngay (để demo/test không phải chờ 15 phút)
   * POST /api/v1/dev/mock-payments/orders/:orderId/expire-now
   */
  expireOrderNow(orderId: string): Observable<MockExpiredOrderResponse> {
    return this.http.post<ApiResponse<MockExpiredOrderResponse>>(
      `${this.baseUrl}/dev/mock-payments/orders/${orderId}/expire-now`,
      {}
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * [DEV/TEST] Thực hiện lệnh hoàn tiền mô phỏng chỉ định (SUCCESS, FAILURE)
   * POST /api/v1/dev/mock-payments/refunds/:refundId/execute
   */
  executeMockRefund(refundId: string, payload: ExecuteMockRefundPayload): Observable<PaymentRefundResponse> {
    return this.http.post<ApiResponse<PaymentRefundResponse>>(
      `${this.baseUrl}/dev/mock-payments/refunds/${refundId}/execute`,
      payload
    ).pipe(
      map(res => res.data)
    );
  }
}

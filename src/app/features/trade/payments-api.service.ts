import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import { Page } from './trade.models';

export const paymentStatuses = [
  'UNPAID',
  'PENDING',
  'PAID',
  'REFUND_REQUIRED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'CLOSED',
];
export interface Attempt {
  id: string;
  provider: string;
  paymentReference: string;
  status: string;
  amountVnd: number;
  expiresAt: string;
  completedAt: string | null;
  failureCode: string | null;
  createdAt: string;
}
export interface Transaction {
  id: string;
  providerTransactionId: string;
  transactionType: string;
  amountVnd: number;
  status: string;
  occurredAt: string;
}
export interface Initiation {
  paymentId: string;
  attemptId: string;
  orderId: string;
  provider: string;
  paymentReference: string;
  amountVnd: number;
  currency: string;
  status: string;
  expiresAt: string;
}
export interface OrderPayment {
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
  refund: { refundedVnd: number; pendingRefundVnd: number };
}
export interface Refund {
  id: string;
  paymentId: string;
  refundReference: string;
  amountVnd: number;
  reason: string;
  status: string;
  failureCode: string | null;
  executionCount: number;
  requestedAt: string;
  completedAt: string | null;
  allocations: { vendorOrderId: string; amountVnd: number }[];
}
export interface Audit {
  id: string;
  action: string;
  actorType: string;
  actorUserId: string | null;
  previousStatus: string | null;
  nextStatus: string | null;
  occurredAt: string;
  metadata: Record<string, unknown> | null;
}
export interface AdminPayment {
  id: string;
  orderId: string;
  buyerId: string;
  amountVnd: number;
  currency: string;
  status: string;
  paidAt: string | null;
  requiresReconciliation: boolean;
  reconciliationReason: string | null;
  createdAt: string;
  orderNumber: string;
  orderStatus: string;
  orderPaymentStatus: string;
}
export interface PaymentDetail extends AdminPayment {
  financialSummary: {
    capturedVnd: number;
    refundedVnd: number;
    pendingRefundVnd: number;
    remainingRefundableVnd: number;
    heldForFulfillmentVnd: number;
  };
  attempts: Attempt[];
  transactions: Transaction[];
  refunds: Refund[];
  auditTrail: Audit[];
  allocations: {
    id: string;
    vendorOrderId: string;
    vendorOrderNumber: string;
    vendorId: string;
    merchandiseAmountVnd: number;
    shippingAmountVnd: number;
    totalAllocatedVnd: number;
  }[];
  events: {
    id: string;
    eventType: string;
    processingStatus: string;
    occurredAt: string;
    sanitizedMetadata: unknown;
  }[];
}
export interface PaymentQuery {
  page: number;
  status?: string;
  orderNumber?: string;
  buyerId?: string;
  requiresReconciliation?: string;
  fromDate?: string;
  toDate?: string;
}
@Injectable({ providedIn: 'root' })
export class PaymentsApi {
  private http = inject(HttpClient);
  private base = environment.apiUrl;
  private get<T>(path: string, params?: HttpParams) {
    return this.http.get<ApiResponse<T>>(this.base + path, { params }).pipe(map((r) => r.data));
  }
  private post<T>(path: string, body: object, key?: string) {
    return this.http
      .post<ApiResponse<T>>(
        this.base + path,
        body,
        key ? { headers: { 'Idempotency-Key': key } } : {},
      )
      .pipe(map((r) => r.data));
  }
  order(id: string) {
    return this.get<OrderPayment>('/payments/orders/' + id);
  }
  initiate(id: string, key: string) {
    return this.post<Initiation>('/payments/orders/' + id + '/initiate', {}, key);
  }
  attempts(id: string) {
    return this.get<Attempt[]>('/payments/' + id + '/attempts');
  }
  transactions(id: string) {
    return this.get<Transaction[]>('/payments/' + id + '/transactions');
  }
  list(query: PaymentQuery) {
    let params = new HttpParams().set('limit', 20);
    for (const [k, v] of Object.entries(query))
      if (v !== '' && v !== undefined) params = params.set(k, v);
    return this.get<Page<AdminPayment>>('/admin/payments', params);
  }
  detail(id: string) {
    return this.get<PaymentDetail>('/admin/payments/' + id);
  }
  refund(id: string, reason: string, key: string) {
    return this.post<Refund>('/admin/payments/' + id + '/refunds', { reason }, key);
  }
  retry(id: string) {
    return this.post<Refund>('/admin/payments/refunds/' + id + '/retry', {});
  }
  reconcile(id: string, reason: string) {
    return this.post<AdminPayment>('/admin/payments/' + id + '/reconcile', { reason });
  }
  resolve(id: string, result: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'EXPIRED') {
    return this.post<{ outcome: string }>('/dev/mock-payments/' + id + '/resolve', { result });
  }
}

const labels: Record<string, string> = {
  UNPAID: 'Chưa thanh toán',
  PENDING: 'Đang chờ kết quả',
  PAID: 'Đã thanh toán',
  REFUND_REQUIRED: 'Cần hoàn tiền',
  PARTIALLY_REFUNDED: 'Đã hoàn một phần',
  REFUNDED: 'Đã hoàn tiền',
  CLOSED: 'Đã đóng',
  SUCCEEDED: 'Thành công',
  FAILED: 'Thất bại',
  EXPIRED: 'Đã hết hạn',
  PAYMENT_CAPTURE: 'Thu tiền',
  PAYMENT_REFUND: 'Hoàn tiền',
  MOCK: 'Mô phỏng',
  AMOUNT_MISMATCH: 'Sai số tiền',
  DUPLICATE_CAPTURE: 'Thu trùng',
  SUCCESS_AFTER_FAILURE: 'Tiền về sau lần thử thất bại',
  LATE_SUCCESS_ORDER_NOT_PAYABLE: 'Tiền về khi đơn không còn hợp lệ',
  ALLOCATION_MISMATCH: 'Sai phân bổ tiền',
  PAYMENT_INITIATED: 'Khởi tạo thanh toán',
  PAYMENT_SUCCEEDED: 'Thanh toán thành công',
  PAYMENT_FAILED: 'Thanh toán thất bại',
  PAYMENT_EXPIRED: 'Hết hạn thanh toán',
  PAYMENT_REQUIRES_RECONCILIATION: 'Cần đối soát',
  REFUND_REQUESTED: 'Yêu cầu hoàn tiền',
  REFUND_SUCCEEDED: 'Hoàn tiền thành công',
  REFUND_FAILED: 'Hoàn tiền thất bại',
  RECONCILIATION_RESOLVED: 'Đã ghi nhận kết luận đối soát',
  ORDER_CLOSED: 'Đóng đơn hàng',
  PAYMENT_EVENT_IGNORED: 'Bỏ qua thông báo đã xử lý',
};
export const paymentLabel = (value: string | null) => (value ? labels[value] || value : '—');

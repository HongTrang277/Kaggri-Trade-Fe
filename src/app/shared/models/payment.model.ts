// ==============================================================
// MODULE 6: PAYMENTS & SEPAY ENUMS
// ==============================================================

export type PaymentProviderCode = 'MOCK' | 'SEPAY';

export type PaymentSummaryStatus =
  | 'UNPAID'
  | 'PENDING'
  | 'PAID'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'REFUND_REQUIRED'
  | 'CLOSED';

export type PaymentAttemptStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED';

export type PaymentTransactionType = 'PAYMENT_CAPTURE' | 'PAYMENT_REFUND';

export type PaymentTransactionStatus = 'SUCCEEDED' | 'FAILED';

export type PaymentEventType =
  | 'PAYMENT_SUCCESS'
  | 'PAYMENT_FAILURE'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_EXPIRED';

export type PaymentEventProcessingStatus = 'PROCESSED' | 'IGNORED' | 'RECONCILIATION_REQUIRED';

export type PaymentReconciliationReason =
  | 'LATE_SUCCESS_ORDER_NOT_PAYABLE'
  | 'AMOUNT_MISMATCH'
  | 'DUPLICATE_CAPTURE'
  | 'SUCCESS_AFTER_FAILURE'
  | 'ALLOCATION_MISMATCH';

export type PaymentRefundStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';

// ==============================================================
// MODULE 6: BUYER PAYMENT DTOS
// ==============================================================

export interface PaymentInitiationResponse {
  paymentId: string;
  attemptId: string;
  orderId: string;
  provider: PaymentProviderCode;
  paymentReference: string;
  amountVnd: number;
  currency: string;
  status: PaymentAttemptStatus;
  expiresAt: string;
  qrCodeUrl?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
}

export interface PaymentRefundSummary {
  refundedVnd: number;
  pendingRefundVnd: number;
}

export interface OrderPaymentResponse {
  orderId: string;
  orderNumber: string;
  paymentId: string | null;
  status: PaymentSummaryStatus;
  amountVnd: number;
  currency: string;
  provider: PaymentProviderCode | null;
  paymentReference: string | null;
  paidAt: string | null;
  paymentExpiresAt: string | null;
  remainingSeconds: number;
  refund: PaymentRefundSummary;
}

export interface PaymentAttemptResponse {
  id: string;
  provider: PaymentProviderCode;
  paymentReference: string;
  status: PaymentAttemptStatus;
  amountVnd: number;
  expiresAt: string;
  completedAt: string | null;
  failureCode: string | null;
  createdAt: string;
}

export interface PaymentTransactionResponse {
  id: string;
  providerTransactionId: string;
  transactionType: PaymentTransactionType;
  amountVnd: number;
  status: PaymentTransactionStatus;
  occurredAt: string;
}

// ==============================================================
// MODULE 6: ADMIN PAYMENT DTOS
// ==============================================================

export interface AdminPaymentListItem {
  id: string;
  orderId: string;
  buyerId: string;
  amountVnd: number;
  currency: string;
  status: PaymentSummaryStatus;
  paidAt: string | null;
  requiresReconciliation: boolean;
  reconciliationReason: PaymentReconciliationReason | null;
  createdAt: string;
  orderNumber: string;
  orderStatus: string;
  orderPaymentStatus: string;
}

export interface AdminPaymentPaginationResponse {
  items: AdminPaymentListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaymentFinancialSummary {
  capturedVnd: number;
  refundedVnd: number;
  pendingRefundVnd: number;
  remainingRefundableVnd: number;
  heldForFulfillmentVnd: number;
}

export interface PaymentAllocationResponse {
  id: string;
  vendorOrderId: string;
  vendorOrderNumber: string;
  vendorId: string;
  merchandiseAmountVnd: number;
  shippingAmountVnd: number;
  totalAllocatedVnd: number;
}

export interface RefundAllocationResponse {
  vendorOrderId: string;
  amountVnd: number;
}

export interface PaymentRefundResponse {
  id: string;
  paymentId: string;
  refundReference: string;
  amountVnd: number;
  reason: string;
  status: PaymentRefundStatus;
  approvedByUserId: string | null;
  providerRefundReference: string | null;
  failureCode: string | null;
  executionCount: number;
  requestedAt: string;
  completedAt: string | null;
  allocations: RefundAllocationResponse[];
}

export interface PaymentEventResponse {
  id: string;
  attemptId: string;
  providerEventId: string;
  eventType: PaymentEventType;
  processingStatus: PaymentEventProcessingStatus;
  occurredAt: string;
  receivedAt: string;
  sanitizedMetadata?: unknown;
}

export interface PaymentAuditEventResponse {
  id: string;
  attemptId: string | null;
  refundId: string | null;
  actorType: string;
  actorUserId: string | null;
  action: string;
  previousStatus: string | null;
  nextStatus: string | null;
  requestId: string | null;
  occurredAt: string;
  metadata?: unknown;
}

export interface AdminPaymentDetail extends AdminPaymentListItem {
  financialSummary: PaymentFinancialSummary;
  attempts: PaymentAttemptResponse[];
  transactions: PaymentTransactionResponse[];
  allocations: PaymentAllocationResponse[];
  refunds: PaymentRefundResponse[];
  events: PaymentEventResponse[];
  auditTrail: PaymentAuditEventResponse[];
}

// ==============================================================
// MODULE 6: DEV / MOCK DTOS & SIMULATOR
// ==============================================================

export interface ProviderResultSummary {
  outcome: 'CAPTURED' | 'FAILED' | 'EXPIRED' | 'PENDING' | 'DUPLICATE' | 'IGNORED' | 'RECONCILIATION_REQUIRED';
  paymentId: string;
  attemptId: string;
  attemptStatus: PaymentAttemptStatus;
  paymentStatus: PaymentSummaryStatus;
  requiresReconciliation: boolean;
  orderId: string;
  orderStatus: string;
  orderPaymentStatus: string;
}

export interface MockExpiredOrderResponse {
  id: string;
  status: string;
  paymentStatus: string;
  paymentExpiresAt: string | null;
}

// ==============================================================
// MODULE 6: REQUEST PAYLOADS & QUERIES
// ==============================================================

export interface AdminPaymentQueryParams {
  page?: number;
  limit?: number;
  status?: PaymentSummaryStatus;
  buyerId?: string;
  orderNumber?: string;
  requiresReconciliation?: boolean;
  fromDate?: string;
  toDate?: string;
}

export interface ReconcilePaymentPayload {
  reason: string;
}

export interface RefundRequestPayload {
  reason: string;
}

export interface ResolveMockPaymentPayload {
  result: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'EXPIRED';
}

export interface ExecuteMockRefundPayload {
  result: 'SUCCESS' | 'FAILURE';
}

export interface SepayConfig {
  bankName: string;
  accountNumber: string;
  accountName: string;
}

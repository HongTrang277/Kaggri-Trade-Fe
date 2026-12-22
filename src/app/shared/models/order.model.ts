import { Product } from './product.model';
import { DeliveryAddress, CheckoutType } from './checkout.model';
import { SaleUnit } from './cart.model';
import type { DebtPaymentMode, OrderFinancialStatus } from './debt.model';

// ==============================================================
// MODULE 5: BACKEND PRISMA ENUMS & STATUSES
// ==============================================================

export type ParentOrderStatus =
  | 'PENDING_PAYMENT'
  | 'AWAITING_VENDOR_CONFIRMATION'
  | 'READY_FOR_PAYMENT'
  | 'FINANCIAL_AUTHORIZED'
  | 'PAID'
  | 'PROCESSING'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PAYMENT_EXPIRED'
  | 'CONFIRMATION_EXPIRED';

export type VendorOrderStatus =
  | 'AWAITING_CONFIRMATION'
  | 'CONFIRMED'
  | 'PENDING_PAYMENT'
  | 'FINANCIAL_AUTHORIZED'
  | 'PAID'
  | 'PREPARING'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'NOT_REQUESTED'
  | 'PENDING'
  | 'PARTIALLY_PAID'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'EXPIRED'
  | 'REFUND_REQUIRED'
  | 'REFUNDED';

// ==============================================================
// MODULE 5: ORDER RESPONSE DTOS
// ==============================================================

export interface OrderItem {
  id: string;
  productId: string;
  productNameSnapshot: string;
  saleUnitSnapshot: SaleUnit;
  unitPriceVnd: number;
  quantity: number;
  lineSubtotalVnd: number;
}

export interface VendorOrder {
  id: string;
  orderNumber: string; // e.g. "VO-20261106-ABCD1-01"
  vendorId: string;
  vendorDisplayName: string;
  trackingCode?: string | null;
  status: VendorOrderStatus;
  paymentMode?: DebtPaymentMode;
  financialStatus?: OrderFinancialStatus;
  merchandiseSubtotalVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  requiredUpfrontGoodsVnd?: number;
  requiredUpfrontTotalVnd?: number;
  creditAmountVnd?: number;
  confirmedAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  acceptedAt?: string | null;
  acceptedGoodsAmountVnd?: number | null;
  acceptanceRef?: string | null;
  rejectionReason?: string | null;
  estimatedReadyAt?: string | null;
  vendorNote?: string | null;
  items: OrderItem[];
}

export interface ParentOrder {
  id: string; // UUID
  orderNumber: string; // e.g. "PO-20261106-ABCD1"
  buyerId: string;
  checkoutType: CheckoutType;
  status: ParentOrderStatus;
  paymentStatus: PaymentStatus;
  paymentMode?: DebtPaymentMode;
  financialStatus?: OrderFinancialStatus;
  policyVersionId?: string | null;
  merchandiseSubtotalVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  requiredUpfrontGoodsVnd?: number;
  requiredUpfrontTotalVnd?: number;
  creditAmountVnd?: number;
  deliveryAddress: DeliveryAddress;
  paymentExpiresAt?: string | null;
  confirmationExpiresAt?: string | null;
  createdAt: string;
  vendorOrders: VendorOrder[];
}

export interface OrderStatusHistory {
  id: string;
  actorType: 'BUYER' | 'VENDOR' | 'ADMIN' | 'SYSTEM' | string;
  previousStatus: string;
  newStatus: string;
  reason?: string | null;
  createdAt: string;
}

export interface OrderPaginationResponse {
  items: ParentOrder[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface VendorOrderPaginationResponse {
  items: VendorOrder[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ==============================================================
// MODULE 5: REQUEST PAYLOADS & QUERIES
// ==============================================================

export interface CreateOrderPayload {
  checkoutQuoteId: string;
  vendorSelections?: Array<{
    vendorGroupId: string;
    paymentMode: DebtPaymentMode;
    upfrontBps: number;
    policyVersionId?: string;
    policyFingerprint: string;
  }>;
  paymentMode?: DebtPaymentMode;
  upfrontBps?: number;
  policyVersionId?: string;
}

export interface AcceptDeliveryPayload {
  acceptedGoodsAmountVnd?: number;
  acceptanceRef?: string;
  note?: string;
}

export interface OrderQueryParams {
  status?: ParentOrderStatus;
  checkoutType?: CheckoutType;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}

export interface VendorOrderQueryParams {
  status?: VendorOrderStatus;
  checkoutType?: CheckoutType;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}

export interface ConfirmPreorderPayload {
  estimatedReadyAt: string; // ISO date
  vendorNote?: string;
}

export interface RejectPreorderPayload {
  reason: string;
}

export interface CancelOrderPayload {
  reason?: string;
}

// ==============================================================
// LEGACY / COMPATIBILITY MODELS (to prevent breakages)
// ==============================================================

export type PaymentMethodId = 'vietqr' | 'va' | 'napas' | 'cod' | 'credit' | 'escrow_bank_transfer' | 'b2b_credit_line' | string;

export interface PaymentMethod {
  id: PaymentMethodId;
  title: string;
  name?: string;
  description: string;
  badge?: string;
  isEligible?: boolean;
  settlementType?: 'PREPAID' | 'COD' | 'CREDIT';
  icon?: string;
  type?: string;
  isDefault?: boolean;
}

export type SubOrderStatus = 
  | 'pending_confirmation' 
  | 'confirmed' 
  | 'preparing' 
  | 'shipped' 
  | 'delivered' 
  | 'completed' 
  | 'rejected' 
  | 'cancelled'
  | 'disputed';

export interface SubOrder {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorShortName: string;
  vendorAvatarCode: string;
  status: SubOrderStatus;
  statusLabel: string;
  statusBadgeClass: string;
  items: {
    productName: string;
    sku: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    image: string;
  }[];
  subtotal: number;
  shippingFee: number;
  totalAmount: number;
  trackingCode?: string;
  estimatedDelivery?: string;
  deliveredAt?: string;
  rejectionReason?: string;
  notes?: string;
}

export interface BuyerOrder {
  id: string;
  paymentId: string;
  createdAt: string;
  totalAmount: number;
  paymentMethod: PaymentMethodId;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  deliveryAddress: {
    companyName: string;
    recipientName: string;
    phone: string;
    address: string;
    receivingWindow?: string;
    deliveryNote?: string;
  };
  invoiceRequested?: boolean;
  invoiceProfile?: {
    companyName: string;
    taxCode: string;
    billingAddress: string;
    invoiceEmail: string;
  };
  subOrders: SubOrder[];
}

export interface DisputeRecord {
  id: string;
  orderId: string;
  subOrderId: string;
  productName: string;
  affectedQty: number;
  unit: string;
  issueType: 'damaged' | 'wrong_grade' | 'shortage' | 'late_delivery' | 'other';
  issueLabel: string;
  requestedSolution: 'refund_full' | 'refund_partial' | 'replacement' | 'return_goods';
  solutionLabel: string;
  status: 'pending' | 'vendor_review' | 'admin_arbitration' | 'resolved' | 'rejected';
  statusLabel: string;
  statusBadgeClass: string;
  evidenceImages: string[];
  description: string;
  refundAmount?: number;
  createdAt: string;
  resolvedAt?: string;
}

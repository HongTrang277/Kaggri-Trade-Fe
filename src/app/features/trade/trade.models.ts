export type SaleUnit = 'KG' | 'BAG' | 'BOX' | 'BUNCH' | 'PIECE';
export type CheckoutType = 'IN_STOCK' | 'PREORDER';
export type ParentStatus =
  | 'PENDING_PAYMENT'
  | 'AWAITING_VENDOR_CONFIRMATION'
  | 'READY_FOR_PAYMENT'
  | 'PAID'
  | 'PROCESSING'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PAYMENT_EXPIRED'
  | 'CONFIRMATION_EXPIRED';
export type VendorStatus =
  | 'AWAITING_CONFIRMATION'
  | 'CONFIRMED'
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PREPARING'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';
export type PaymentStatus =
  'NOT_REQUESTED' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED' | 'REFUND_REQUIRED' | 'REFUNDED';
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
export interface CartLine {
  id: string;
  productId: string;
  productName: string;
  slug: string;
  mainImageUrl: string | null;
  saleUnit: SaleUnit;
  unitPriceVnd: number;
  minimumOrderQuantity: number;
  quantity: number;
  lineSubtotalVnd: number;
  vendor: { id: string; displayName: string };
  availableQuantity: number;
  preorderEnabled: boolean;
  preorderLeadDays: number | null;
  availability: CheckoutType | 'UNAVAILABLE';
  isValidForCheckout: boolean;
  validationIssues: string[];
}
export interface Cart {
  id: string;
  buyerId: string;
  items: CartLine[];
  totalItems: number;
  totalVendors: number;
  estimatedMerchandiseSubtotalVnd: number;
}
export interface DeliveryAddress {
  recipientName: string;
  recipientPhone: string;
  province: string;
  district?: string;
  ward: string;
  addressLine: string;
  deliveryNote?: string;
}
export interface QuoteItem {
  id: string;
  productId: string;
  vendorId: string;
  productNameSnapshot: string;
  saleUnitSnapshot: SaleUnit;
  unitPriceVnd: number;
  quantity: number;
  lineSubtotalVnd: number;
  minimumOrderQuantitySnapshot: number;
  sourceCartItemId?: string | null;
}
export interface QuoteVendor {
  id: string;
  vendorId: string;
  vendorDisplayName: string;
  merchandiseSubtotalVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  items: QuoteItem[];
}
export interface Quote {
  id: string;
  buyerId: string;
  checkoutType: CheckoutType;
  deliveryAddress: DeliveryAddress;
  merchandiseSubtotalVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  expiresAt: string;
  consumedAt: string | null;
  isExpired: boolean;
  isConsumed: boolean;
  vendorGroups: QuoteVendor[];
  items: QuoteItem[];
}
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
  orderNumber: string;
  vendorId: string;
  vendorDisplayName: string;
  status: VendorStatus;
  merchandiseSubtotalVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  confirmedAt?: string | null;
  rejectionReason?: string | null;
  estimatedReadyAt?: string | null;
  vendorNote?: string | null;
  items: OrderItem[];
}
export interface ParentOrder {
  id: string;
  orderNumber: string;
  buyerId: string;
  checkoutType: CheckoutType;
  status: ParentStatus;
  paymentStatus: PaymentStatus;
  merchandiseSubtotalVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  deliveryAddress: DeliveryAddress;
  paymentExpiresAt?: string | null;
  confirmationExpiresAt?: string | null;
  createdAt: string;
  vendorOrders: VendorOrder[];
}
export interface OrderHistory {
  id: string;
  actorType: string;
  previousStatus: string;
  newStatus: string;
  reason?: string | null;
  createdAt: string;
}
export type Audience = 'buyer' | 'vendor' | 'admin';
export const parentStatuses: ParentStatus[] = [
  'PENDING_PAYMENT',
  'AWAITING_VENDOR_CONFIRMATION',
  'READY_FOR_PAYMENT',
  'PAID',
  'PROCESSING',
  'READY_TO_SHIP',
  'SHIPPED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
  'PAYMENT_EXPIRED',
  'CONFIRMATION_EXPIRED',
];
export const vendorStatuses: VendorStatus[] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PENDING_PAYMENT',
  'PAID',
  'PREPARING',
  'READY_TO_SHIP',
  'SHIPPED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];
const labels: Record<string, string> = {
  PENDING_PAYMENT: 'Chờ thanh toán',
  AWAITING_VENDOR_CONFIRMATION: 'Chờ nhà vườn xác nhận',
  READY_FOR_PAYMENT: 'Có thể thanh toán',
  PAID: 'Đã thanh toán',
  PROCESSING: 'Đang xử lý',
  PREPARING: 'Đang chuẩn bị',
  READY_TO_SHIP: 'Sẵn sàng giao',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  PAYMENT_EXPIRED: 'Hết hạn thanh toán',
  CONFIRMATION_EXPIRED: 'Hết hạn xác nhận',
  AWAITING_CONFIRMATION: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  NOT_REQUESTED: 'Chưa yêu cầu thanh toán',
  PENDING: 'Chờ thanh toán',
  SUCCEEDED: 'Đã thanh toán',
  FAILED: 'Thanh toán chưa thành công',
  EXPIRED: 'Hết hạn',
  REFUND_REQUIRED: 'Cần xử lý hoàn tiền',
  REFUNDED: 'Đã hoàn tiền',
  IN_STOCK: 'Hàng có sẵn',
  PREORDER: 'Đặt trước',
  UNAVAILABLE: 'Không khả dụng',
  BUYER: 'Người mua',
  VENDOR: 'Nhà vườn',
  ADMIN: 'Quản trị viên',
  SYSTEM: 'Hệ thống',
};
export const label = (value: string): string => labels[value] || 'Đang cập nhật';
export const unit = (value: SaleUnit): string =>
  ({ KG: 'kg', BAG: 'bao', BOX: 'thùng', BUNCH: 'bó', PIECE: 'cái' })[value];
export function quantityError(quantity: number, saleUnit: SaleUnit, moq: number): string {
  if (!Number.isFinite(quantity) || quantity <= 0) return 'Nhập số lượng lớn hơn 0.';
  if (saleUnit !== 'KG' && !Number.isInteger(quantity)) return 'Đơn vị này cần số lượng nguyên.';
  if (saleUnit === 'KG' && Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-7)
    return 'Khối lượng chỉ hỗ trợ tối đa 3 chữ số thập phân.';
  return quantity < moq ? `Đặt tối thiểu ${moq} ${unit(saleUnit)}.` : '';
}
const errors: Record<string, string> = {
  MINIMUM_ORDER_QUANTITY_NOT_MET: 'Số lượng chưa đạt mức đặt tối thiểu.',
  INVALID_UNIT_PRECISION: 'Số lượng chưa đúng định dạng đơn vị bán.',
  PRODUCT_NOT_AVAILABLE: 'Sản phẩm hiện không còn được bán.',
  PRODUCT_NOT_FOUND: 'Không tìm thấy sản phẩm.',
  CATEGORY_INACTIVE: 'Danh mục sản phẩm đã ngừng hoạt động.',
  VENDOR_NOT_ELIGIBLE: 'Nhà vườn hiện chưa thể nhận đơn.',
  INSUFFICIENT_STOCK_AND_PREORDER_DISABLED: 'Không đủ hàng và sản phẩm chưa nhận đặt trước.',
  INSUFFICIENT_STOCK: 'Tồn kho đã thay đổi. Hãy kiểm tra lại giỏ.',
  INVENTORY_INSUFFICIENT: 'Tồn kho hiện không đủ.',
  PRODUCT_PRICE_CHANGED: 'Giá đã thay đổi. Hãy lấy báo giá mới.',
  CHECKOUT_REVALIDATION_REQUIRED: 'Thông tin sản phẩm đã thay đổi. Hãy lấy báo giá mới.',
  CHECKOUT_QUOTE_EXPIRED: 'Báo giá đã hết hạn. Hãy lấy báo giá mới.',
  CHECKOUT_QUOTE_ALREADY_CONSUMED: 'Báo giá đã được dùng. Kiểm tra đơn mua trước khi đặt lại.',
  CHECKOUT_QUOTE_NOT_FOUND: 'Không tìm thấy báo giá.',
  IDEMPOTENCY_KEY_CONFLICT: 'Yêu cầu đặt hàng không khớp. Hãy kiểm tra đơn mua.',
  ORDER_NOT_FOUND: 'Không tìm thấy đơn hàng.',
  ORDER_NOT_CANCELLABLE: 'Đơn hàng hiện không thể hủy.',
  ORDER_ALREADY_CREATED: 'Báo giá đã được dùng. Hãy kiểm tra đơn mua trước khi đặt lại.',
  ORDER_CREATION_CONFLICT: 'Yêu cầu đặt hàng đang được xử lý. Kiểm tra đơn mua trước khi gửi lại.',
  INVALID_CHECKOUT_QUOTE: 'Báo giá không còn phù hợp. Hãy lấy báo giá mới.',
  INVALID_ORDER_TRANSITION:
    'Trạng thái đơn đã thay đổi hoặc chưa đáp ứng điều kiện. Hãy cập nhật đơn.',
  PREORDER_NOT_SUPPORTED: 'Sản phẩm chưa hỗ trợ đặt trước.',
  PREORDER_CONFIRMATION_EXPIRED: 'Đã qua thời hạn xác nhận đặt trước. Hãy cập nhật đơn.',
  ORDER_INVALID_STATUS: 'Trạng thái đơn đã thay đổi. Hãy tải lại.',
  VALIDATION_ERROR: 'Kiểm tra lại các trường đã nhập.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  CART_ITEM_NOT_FOUND: 'Dòng hàng không còn trong giỏ. Hãy cập nhật giỏ.',
  PAYMENT_NOT_ALLOWED: 'Đơn chưa đủ điều kiện thanh toán hoặc đã được xử lý. Hãy cập nhật trạng thái.',
  PAYMENT_EXPIRED: 'Đã hết hạn thanh toán. Hãy kiểm tra lại đơn hàng.',
  PAYMENT_NOT_FOUND: 'Chưa tìm thấy khoản thanh toán.',
  PAYMENT_ATTEMPT_NOT_FOUND: 'Không tìm thấy lần thanh toán này.',
  INVALID_PAYMENT_TRANSITION: 'Trạng thái thanh toán đã thay đổi. Hãy cập nhật để tiếp tục.',
  REFUND_NOT_ALLOWED: 'Khoản tiền chưa đủ điều kiện hoàn hoặc đã có lệnh hoàn. Hãy xem lại chi tiết.',
  REFUND_AMOUNT_EXCEEDED: 'Số tiền hoàn vượt phần còn có thể hoàn. Hãy cập nhật dữ liệu.',
  REFUND_NOT_FOUND: 'Không tìm thấy lệnh hoàn tiền.',
  MOCK_PAYMENT_DISABLED: 'BE chưa bật công cụ thanh toán mô phỏng trong môi trường này.',
};
export const issueLabel = (code: string): string =>
  errors[code] || 'Thông tin đã thay đổi. Hãy kiểm tra lại hoặc tải lại trang.';
export function errorMessage(error: unknown): string {
  const e = error as { status?: number; error?: { error?: { code?: string; message?: string } } };
  if (e.status === 0) return 'Chưa kết nối được máy chủ. Kiểm tra kết nối rồi thử lại.';
  if (e.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (e.status === 403) return 'Bạn không có quyền truy cập thông tin này.';
  if (e.status === 404) return 'Không tìm thấy thông tin hoặc bạn không có quyền xem.';
  if (e.status === 429) return 'Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại nhé.';
  const code = e.error?.error?.code;
  return code ? issueLabel(code) : 'Chưa hoàn tất thao tác. Hãy thử tải lại thông tin.';
}

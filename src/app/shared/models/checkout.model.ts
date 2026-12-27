import { SaleUnit } from './cart.model';

export type CheckoutType = 'IN_STOCK' | 'PREORDER';

/** Tỉnh/thành kèm phường/xã hiện hành để chọn địa chỉ giao hàng. */
export interface DeliveryArea {
  province: string;
  wards: string[];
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
  publishedRevisionId: string;
  productNameSnapshot: string;
  saleUnitSnapshot: SaleUnit;
  unitPriceVnd: number;
  quantity: number;
  minimumOrderQuantitySnapshot: number;
  lineSubtotalVnd: number;
  availabilityAtPreview: CheckoutType;
  sourceCartItemId?: string | null;
  sourceCartItemUpdatedAt?: string | null;
}

export interface QuoteVendorGroup {
  id: string;
  vendorId: string;
  vendorDisplayName: string;
  merchandiseSubtotalVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  items: QuoteItem[];
}

export interface CheckoutQuote {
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
  vendorGroups: QuoteVendorGroup[];
  items: QuoteItem[];
}

export interface CheckoutPreviewPayload {
  cartItemIds?: string[];
  deliveryAddress: DeliveryAddress;
}

export interface CheckoutPreviewResponse {
  quotes: CheckoutQuote[];
  totalQuotes: number;
}

export type QuoteFilterStatus = 'ACTIVE' | 'EXPIRED' | 'CONSUMED';

export interface ListQuotesQuery {
  status?: QuoteFilterStatus;
  page?: number;
  limit?: number;
}

export interface CheckoutQuotePaginationResponse {
  items: CheckoutQuote[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

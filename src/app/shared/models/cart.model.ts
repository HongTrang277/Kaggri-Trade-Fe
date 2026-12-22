export type SaleUnit = 'KG' | 'BAG' | 'BOX' | 'BUNCH' | 'PIECE';
export type ItemAvailability = 'IN_STOCK' | 'PREORDER' | 'UNAVAILABLE';

export interface CartItemVendor {
  id: string;
  displayName: string;
}

export interface CartItem {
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
  vendor: CartItemVendor;
  availableQuantity: number;
  preorderEnabled: boolean;
  preorderLeadDays: number | null;
  availability: ItemAvailability;
  isValidForCheckout: boolean;
  validationIssues: string[];
}

export interface Cart {
  id: string;
  buyerId: string;
  items: CartItem[];
  totalItems: number;
  totalVendors: number;
  estimatedMerchandiseSubtotalVnd: number;
}

export interface AddToCartPayload {
  productId: string;
  quantity: number;
}

export interface UpdateCartItemPayload {
  quantity: number;
}

export interface BulkUpdateCartItemEntry {
  itemId: string;
  quantity: number;
}

export interface BulkUpdateCartItemsPayload {
  items: BulkUpdateCartItemEntry[];
}

export interface BulkDeleteCartItemsPayload {
  itemIds: string[];
}

export interface CartVendorGroup {
  vendorId: string;
  vendorDisplayName: string;
  items: CartItem[];
  subtotalVnd: number;
  hasInvalidItems: boolean;
}

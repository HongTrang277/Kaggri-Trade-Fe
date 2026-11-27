export interface PriceTier {
  minQty: number;
  maxQty: number | null;
  unitPrice: number;
}

export interface ProductImage {
  id: string;
  src: string;
  url?: string;
  icon?: string;
  label?: string;
  alt?: string;
  altText?: string | null;
  isMain?: boolean;
  credit?: string;
}

export interface ProductQualityItem {
  key: string;
  value: string;
}

export interface VendorSummary {
  id: string;
  name: string;
  displayName?: string;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  shortName?: string;
  location?: string;
  province?: string;
  businessType?: string;
  businessDescription?: string;
  certification?: string;
  status?: 'verified' | 'pending' | 'unverified';
  avatarCode: string;
  rating?: number;
  ordersFulfilled?: number;
}

export type SaleUnit = 'KG' | 'BAG' | 'BOX' | 'BUNCH' | 'PIECE' | 'kg' | 'tấn' | 'hộp' | 'thùng' | 'bó';
export type ProductAvailability = 'IN_STOCK' | 'PREORDER_AVAILABLE' | 'OUT_OF_STOCK';
export type ProductVisibility = 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
export type ProductRevisionStatus = 'DRAFT' | 'PENDING_REVIEW' | 'NEEDS_CHANGES' | 'APPROVED' | 'REJECTED';

export interface ProductInventory {
  availableQuantity: number;
  availability: ProductAvailability;
  reservedQuantity?: number;
  totalQuantity?: number;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface Product {
  id: string;
  vendorId: string;
  publicPaymentPolicy?: {
    supportedModes: DebtPaymentMode[];
    receiptDepositMinBps: number;
    partialMinUpfrontBps: number | null;
    partialMaxTermDays: number | null;
    fullMaxTermDays: number | null;
  };
  name: string;
  sku: string;
  slug?: string;
  category: string | ProductCategory;
  unit: string;
  saleUnit?: SaleUnit;
  unitPriceVnd?: number;
  availableQty: number;
  minOrderQty: number;
  minimumOrderQuantity?: string | number;
  basePrice: number;
  priceTiers: PriceTier[];
  images: ProductImage[];
  featuredImage: string;
  qualitySpecs?: ProductQualityItem[];
  origin?: string;
  originProvince?: string;
  originDistrict?: string;
  variety?: string;
  grade?: string;
  packagingDescription?: string;
  storageCondition?: string;
  shelfLifeDays?: number;
  preorderEnabled?: boolean;
  preorderLeadDays?: number | null;
  certificationVerified?: boolean;
  certificationClaims?: Record<string, unknown>;
  inventory?: ProductInventory;
  visibility?: ProductVisibility;
  harvestDate?: string;
  shelfLife?: string;
  description?: string;
  vendor?: VendorSummary;
}
import type { DebtPaymentMode } from './debt.model';

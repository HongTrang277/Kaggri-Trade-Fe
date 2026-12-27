export interface PriceTier {
  minQty: number;
  /** Mốc bắt đầu của khung kế tiếp (không bao gồm); null ở khung cuối. */
  maxQty: number | null;
  unitPrice: number;
}

/** Khung giá nhà cung cấp khai báo thêm ngoài đơn giá gốc. */
export interface PriceTierInput {
  minQuantity: number;
  unitPriceVnd: number;
}

/** Bảng giá đầy đủ: khung đầu là đơn giá gốc từ số lượng tối thiểu. */
export function buildPriceTiers(minQty: number, unitPrice: number, tiers: PriceTierInput[] | null | undefined): PriceTier[] {
  const steps = [{ minQuantity: minQty, unitPriceVnd: unitPrice }, ...(tiers ?? [])];
  return steps.map((step, index) => ({
    minQty: step.minQuantity,
    maxQty: steps[index + 1]?.minQuantity ?? null,
    unitPrice: step.unitPriceVnd,
  }));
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
  commodityCount?: number;
  productCount?: number;
  vendorCount?: number;
}

export interface CommodityItem {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  slug: string;
  description?: string | null;
  defaultSaleUnit?: SaleUnit;
  forecastEligible?: boolean;
  excludeReason?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  category?: { id: string; name: string; slug: string; isActive?: boolean };
  varietyCount?: number;
  productCount?: number;
  vendorCount?: number;
}

export interface CommodityVarietyItem {
  id: string;
  commodityId: string;
  code: string;
  name: string;
  slug: string;
  description?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  commodity?: { id: string; name: string; code: string; categoryId?: string; isActive?: boolean };
  productCount?: number;
  vendorCount?: number;
}

export interface ProductGradeItem {
  id: string;
  code: string;
  name: string;
  rankOrder: number;
  description?: string | null;
  isActive?: boolean;
  productCount?: number;
}

export interface ProvinceOption {
  code: string;
  name: string;
  regionCode: string;
}

export interface MarketRegionItem {
  code: string;
  name: string;
  displayOrder: number;
  provinces: ProvinceOption[];
}

export interface VendorWarehouseItem {
  id: string;
  vendorId: string;
  code: string;
  name: string;
  provinceCode: string;
  district?: string | null;
  addressLine?: string | null;
  isPrimary: boolean;
  isActive: boolean;
  province?: ProvinceOption;
}

export interface ProductPriceHistoryPoint {
  id: string;
  unitPriceVnd: number;
  saleUnit: SaleUnit;
  effectiveFrom: string;
  effectiveTo?: string | null;
  sourceType: 'EXTERNAL_REFERENCE' | 'DEMO_TRANSACTION' | 'SIMULATED';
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
  categoryId?: string;
  category: string | ProductCategory;
  commodityId?: string | null;
  commodity?: { id: string; code: string; name: string; slug: string } | null;
  varietyId?: string | null;
  commodityVariety?: { id: string; code: string; name: string; slug: string } | null;
  gradeId?: string | null;
  productGrade?: { id: string; code: string; name: string } | null;
  originProvinceCode?: string | null;
  warehouseId?: string | null;
  catalogItemCode?: string | null;
  processingForm?: string | null;
  packWeightKg?: number | null;
  priceHistory?: ProductPriceHistoryPoint[];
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

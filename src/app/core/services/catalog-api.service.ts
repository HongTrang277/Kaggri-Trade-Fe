import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PaginatedResult } from '../models/api-response.model';
import {
  CommodityItem,
  CommodityVarietyItem,
  MarketRegionItem,
  Product,
  ProductCategory,
  ProductGradeItem,
  ProvinceOption,
} from '../../shared/models/product.model';

export interface CatalogQuery {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  commodityId?: string;
  varietyId?: string;
  gradeId?: string;
  originProvinceCode?: string;
  regionCode?: string;
  vendorId?: string;
  province?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'newest' | 'priceAsc' | 'priceDesc' | 'stockDesc';
  certification?: string;
  availability?: 'IN_STOCK' | 'PREORDER_AVAILABLE' | 'OUT_OF_STOCK';
  preorderEnabled?: boolean;
}

export interface CatalogFiltersResponse {
  vendors: Array<{ id: string; name: string }>;
  provinces: string[];
  certifications: string[];
  commodities?: Array<{ id: string; code: string; name: string; slug: string; categoryId: string }>;
  varieties?: Array<{ id: string; code: string; name: string; slug: string; commodityId: string }>;
  grades?: Array<{ id: string; code: string; name: string; rankOrder: number }>;
  regions?: Array<{ code: string; name: string; displayOrder: number }>;
  provinceOptions?: ProvinceOption[];
}

@Injectable({
  providedIn: 'root'
})
export class CatalogApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  /**
   * Xem các danh mục đang hoạt động GET /categories
   */
  getCategories(): Observable<ProductCategory[]> {
    return this.http.get<ApiResponse<ProductCategory[]>>(`${this.baseUrl}/categories`).pipe(
      map(res => res.data || [])
    );
  }

  getVendorCategories(): Observable<ProductCategory[]> {
    return this.http.get<ApiResponse<ProductCategory[]>>(`${this.baseUrl}/vendor/categories`).pipe(
      map(res => res.data || []),
    );
  }

  getCommodities(categoryId?: string): Observable<CommodityItem[]> {
    let params = new HttpParams();
    if (categoryId) params = params.set('categoryId', categoryId);
    return this.http.get<ApiResponse<CommodityItem[]>>(`${this.baseUrl}/commodities`, { params }).pipe(
      map(res => res.data || [])
    );
  }

  getVarieties(commodityId: string): Observable<CommodityVarietyItem[]> {
    return this.http.get<ApiResponse<CommodityVarietyItem[]>>(`${this.baseUrl}/commodities/${encodeURIComponent(commodityId)}/varieties`).pipe(
      map(res => res.data || [])
    );
  }

  getGrades(): Observable<ProductGradeItem[]> {
    return this.http.get<ApiResponse<ProductGradeItem[]>>(`${this.baseUrl}/product-grades`).pipe(
      map(res => res.data || [])
    );
  }

  getMarketRegions(): Observable<MarketRegionItem[]> {
    return this.http.get<ApiResponse<MarketRegionItem[]>>(`${this.baseUrl}/market-regions`).pipe(
      map(res => res.data || [])
    );
  }

  /**
   * Danh mục hàng hóa công khai GET /products
   */
  getFilters(): Observable<CatalogFiltersResponse> {
    return this.http.get<ApiResponse<CatalogFiltersResponse>>(`${this.baseUrl}/products/catalog/filters`).pipe(map(response => response.data));
  }

  getCatalog(query?: CatalogQuery): Observable<PaginatedResult<Product>> {
    let params = new HttpParams();
    if (query) {
      if (query.page) params = params.set('page', query.page.toString());
      if (query.limit) params = params.set('limit', query.limit.toString());
      if (query.search) params = params.set('search', query.search);
      if (query.categoryId) params = params.set('categoryId', query.categoryId);
      if (query.commodityId) params = params.set('commodityId', query.commodityId);
      if (query.varietyId) params = params.set('varietyId', query.varietyId);
      if (query.gradeId) params = params.set('gradeId', query.gradeId);
      if (query.originProvinceCode) params = params.set('originProvinceCode', query.originProvinceCode);
      if (query.regionCode) params = params.set('regionCode', query.regionCode);
      if (query.vendorId) params = params.set('vendorId', query.vendorId);
      if (query.province) params = params.set('province', query.province);
      if (query.minPrice !== undefined) params = params.set('minPrice', query.minPrice.toString());
      if (query.maxPrice !== undefined) params = params.set('maxPrice', query.maxPrice.toString());
      if (query.certification) params = params.set('certification', query.certification);
      if (query.sort) params = params.set('sort', query.sort);
      if (query.availability) params = params.set('availability', query.availability);
      if (query.preorderEnabled !== undefined) params = params.set('preorderEnabled', query.preorderEnabled.toString());
    }

    return this.http.get<ApiResponse<{ items: any[]; pagination: any }>>(`${this.baseUrl}/products`, { params }).pipe(
      map(res => {
        const payload = res.data || { items: [], pagination: { page: 1, limit: 20, total: 0, pages: 1 } };
        const mappedItems: Product[] = (payload.items || []).map((item: any) => this.mapProductFromBackend(item));
        return {
          items: mappedItems,
          pagination: payload.pagination,
          total: payload.pagination?.total || 0,
          page: payload.pagination?.page || 1,
          pageSize: payload.pagination?.limit || 20,
          totalPages: payload.pagination?.pages || 1
        };
      })
    );
  }

  /**
   * Chi tiết sản phẩm công khai theo slug GET /products/:slug
   */
  getProductDetail(slug: string): Observable<Product> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/products/${encodeURIComponent(slug)}`).pipe(
      map(res => this.mapProductFromBackend(res.data || res))
    );
  }

  /**
   * Lấy URL ảnh sản phẩm công khai
   */
  getProductImageUrl(productId: string, imageId: string): string {
    return `${this.baseUrl}/products/${productId}/images/${imageId}`;
  }

  /**
   * Chuẩn hóa dữ liệu trả về từ backend sang model frontend
   */
  private mapProductFromBackend(raw: any): Product {
    const rawImages = raw.images || [];
    const mainImg = rawImages.find((img: any) => img.isMain) || rawImages[0];
    const featuredUrl = mainImg ? (mainImg.url?.startsWith('http') ? mainImg.url : `${this.baseUrl}/products/${raw.id}/images/${mainImg.id}`) : 'https://placehold.co/600x400/png?text=N%C3%B4ng+s%E1%BA%A3n';

    const images = rawImages.map((img: any) => ({
      id: img.id,
      src: img.url?.startsWith('http') ? img.url : `${this.baseUrl}/products/${raw.id}/images/${img.id}`,
      url: img.url,
      label: img.altText || raw.name,
      alt: img.altText || raw.name,
      isMain: !!img.isMain
    }));

    const categoryName = typeof raw.category === 'object' ? raw.category?.name || 'Nông sản' : raw.category || 'Nông sản';
    const unitPrice = raw.unitPriceVnd || raw.basePrice || 0;
    const moqNumber = Number(raw.minimumOrderQuantity) || 1;
    const availableQty = raw.inventory?.availableQuantity ?? raw.availableQty ?? 0;
    const displayUnit = this.mapSaleUnitToVietnamese(raw.saleUnit || raw.unit, categoryName, raw.attributes?.originalSaleUnit);

    return {
      id: raw.id,
      vendorId: raw.vendorId,
      publicPaymentPolicy: raw.publicPaymentPolicy,
      sku: raw.sku || '',
      slug: raw.slug || '',
      name: raw.name || '',
      description: raw.description || '',
      categoryId: raw.categoryId,
      category: categoryName,
      commodityId: raw.commodityId ?? raw.commodity?.id ?? null,
      commodity: raw.commodity ?? null,
      varietyId: raw.varietyId ?? raw.commodityVariety?.id ?? null,
      commodityVariety: raw.commodityVariety ?? null,
      gradeId: raw.gradeId ?? raw.productGrade?.id ?? null,
      productGrade: raw.productGrade ?? null,
      originProvinceCode: raw.originProvinceCode ?? raw.originProvinceRef?.code ?? null,
      warehouseId: raw.warehouseId ?? null,
      catalogItemCode: raw.catalogItemCode ?? null,
      processingForm: raw.processingForm ?? null,
      packWeightKg: raw.packWeightKg != null ? Number(raw.packWeightKg) : null,
      priceHistory: raw.priceHistory ?? [],
      unit: displayUnit,
      saleUnit: raw.saleUnit || 'KG',
      basePrice: unitPrice,
      unitPriceVnd: unitPrice,
      priceTiers: raw.priceTiers || [{ minQty: moqNumber, maxQty: null, unitPrice: unitPrice }],
      availableQty: availableQty,
      minOrderQty: moqNumber,
      minimumOrderQuantity: raw.minimumOrderQuantity,
      preorderEnabled: !!raw.preorderEnabled,
      preorderLeadDays: raw.preorderLeadDays,
      certificationVerified: !!raw.certificationVerified,
      inventory: raw.inventory,
      featuredImage: featuredUrl,
      images: images.length ? images : [{ id: '1', src: featuredUrl, label: raw.name, alt: raw.name, isMain: true }],
      origin: raw.originProvince ? `${raw.originDistrict ? raw.originDistrict + ', ' : ''}${raw.originProvince}` : (raw.vendor?.province || 'Việt Nam'),
      originProvince: raw.originProvince || raw.vendor?.province,
      originDistrict: raw.originDistrict,
      variety: raw.variety,
      grade: raw.grade,
      packagingDescription: raw.packagingDescription,
      storageCondition: raw.storageCondition,
      shelfLifeDays: raw.shelfLifeDays,
      vendor: raw.vendor ? {
        id: raw.vendor.id || raw.vendorId || '',
        name: raw.vendor.displayName || raw.vendor.name || 'Nhà cung cấp Kaggri',
        displayName: raw.vendor.displayName,
        logoUrl: raw.vendor.logoUrl || null,
        coverImageUrl: raw.vendor.coverImageUrl || null,
        shortName: raw.vendor.displayName || raw.vendor.name,
        location: raw.vendor.province || '',
        province: raw.vendor.province,
        businessType: raw.vendor.businessType,
        businessDescription: raw.vendor.businessDescription,
        certification: raw.certificationVerified ? 'Chứng nhận hợp lệ' : 'Đang cập nhật',
        status: 'verified',
        avatarCode: (raw.vendor.displayName || 'VN').slice(0, 2).toUpperCase()
      } : undefined,
      qualitySpecs: [
        { key: 'Đơn vị bán', value: displayUnit },
        { key: 'Số lượng tối thiểu (MOQ)', value: `${moqNumber} ${displayUnit}` },
        { key: 'Tình trạng', value: raw.inventory?.availability === 'IN_STOCK' ? 'Sẵn hàng tại kho' : raw.inventory?.availability === 'PREORDER_AVAILABLE' ? 'Nhận đặt trước' : 'Hết hàng' },
        ...(raw.attributes?.shelfLifeDescription || raw.shelfLifeDays ? [{
          key: 'Hạn sử dụng', value: raw.attributes?.shelfLifeDescription || `${raw.shelfLifeDays} ngày`
        }] : []),
        ...(raw.packagingDescription ? [{key:'Quy cách',value:raw.packagingDescription}] : []),
        ...(raw.grade ? [{key:'Phân loại',value:raw.grade}] : []),
        ...(raw.variety ? [{key:'Giống',value:raw.variety}] : []),
        ...(raw.storageCondition ? [{ key: 'Điều kiện bảo quản', value: raw.storageCondition }] : [])
      ]
    };
  }

  private mapSaleUnitToVietnamese(unit?: string, categoryName?: string, originalUnit?: string): string {
    if (originalUnit) return originalUnit;
    if (!unit) return 'kg';
    const u = String(unit).toUpperCase();
    switch (u) {
      case 'KG': return 'kg';
      case 'PIECE':
        if (categoryName?.includes('Hoa') || categoryName?.includes('cây')) return 'chậu';
        return 'cây/chậu';
      case 'BOX': return 'thùng';
      case 'BUNCH': return 'bó';
      case 'BAG': return 'bao';
      default: return unit.toLowerCase();
    }
  }
}

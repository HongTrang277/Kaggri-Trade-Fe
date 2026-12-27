import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PaginatedResult } from '../models/api-response.model';
import { PriceTierInput, Product, ProductVisibility, SaleUnit, VendorWarehouseItem } from '../../shared/models/product.model';
import type { PaymentPolicyDraft, ProductPaymentPolicy, StorePaymentPolicy } from '../../shared/models/payment-policy.model';

export interface VendorOnboardingProgress {
  application: any | null;
  requiredDocuments: string[];
  missingDocuments: string[];
  nextActions: string[];
}

export interface VendorSellingEligibility {
  eligible: boolean;
  requirements: {
    applicationApproved: boolean;
    agreementSigned: boolean;
    accountActive: boolean;
  };
  reasons: string[];
}

export interface VendorProductInput {
  name: string;
  categoryId: string;
  commodityId?: string | null;
  varietyId?: string | null;
  gradeId?: string | null;
  originProvinceCode?: string | null;
  warehouseId?: string | null;
  processingForm?: string | null;
  packWeightKg?: number | null;
  description: string;
  originProvince?: string;
  originDistrict?: string;
  variety?: string;
  grade?: string;
  packagingDescription?: string;
  storageCondition?: string;
  shelfLifeDays?: number;
  saleUnit: SaleUnit;
  unitPriceVnd: number;
  priceTiers?: PriceTierInput[];
  minimumOrderQuantity: number;
  certificationClaims?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
}

@Injectable({
  providedIn: 'root'
})
export class VendorApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  // ----------------------------------------------------
  // MODULE 2: VENDOR ONBOARDING
  // ----------------------------------------------------

  /**
   * Xem tiến độ tiếp nhận GET /vendor/onboarding
   */
  getOnboardingProgress(): Observable<VendorOnboardingProgress> {
    return this.http.get<ApiResponse<VendorOnboardingProgress>>(`${this.baseUrl}/vendor/onboarding`).pipe(
      map(res => res.data)
    );
  }

  getWarehouses(): Observable<VendorWarehouseItem[]> {
    return this.http.get<ApiResponse<VendorWarehouseItem[]>>(`${this.baseUrl}/vendor/warehouses`).pipe(
      map(res => res.data || [])
    );
  }

  /**
   * Tạo hoặc cập nhật hồ sơ tiếp nhận nháp PATCH /vendor/onboarding
   */
  upsertOnboarding(dto: any): Observable<any> {
    return this.http.patch<ApiResponse<any>>(`${this.baseUrl}/vendor/onboarding`, dto).pipe(
      map(res => res.data)
    );
  }

  /**
   * Tải lên tài liệu xác minh POST /vendor/onboarding/documents
   */
  uploadDocument(file: File, documentType: string, issuedAt?: string, expiresAt?: string): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    if (issuedAt) formData.append('issuedAt', issuedAt);
    if (expiresAt) formData.append('expiresAt', expiresAt);

    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/vendor/onboarding/documents`, formData).pipe(
      map(res => res.data)
    );
  }

  /**
   * Liệt kê tài liệu hiện tại GET /vendor/onboarding/documents
   */
  listDocuments(): Observable<any[]> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/vendor/onboarding/documents`).pipe(
      map(res => res.data || [])
    );
  }

  /**
   * Tải xuống tài liệu GET /vendor/onboarding/documents/:id/download
   */
  downloadDocument(documentId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/vendor/onboarding/documents/${documentId}/download`, {
      responseType: 'blob'
    });
  }

  /**
   * Xóa tài liệu DELETE /vendor/onboarding/documents/:id
   */
  deleteDocument(documentId: string): Observable<any> {
    return this.http.delete<ApiResponse<any>>(`${this.baseUrl}/vendor/onboarding/documents/${documentId}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Gửi duyệt hồ sơ tiếp nhận POST /vendor/onboarding/submit
   */
  submitOnboarding(): Observable<any> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/vendor/onboarding/submit`, {}).pipe(
      map(res => res.data)
    );
  }

  // ----------------------------------------------------
  // MODULE 2: SELLING ELIGIBILITY
  // ----------------------------------------------------

  /**
   * Kiểm tra điều kiện bán hàng GET /vendor/selling-eligibility
   */
  getSellingEligibility(): Observable<VendorSellingEligibility> {
    return this.http.get<ApiResponse<VendorSellingEligibility>>(`${this.baseUrl}/vendor/selling-eligibility`).pipe(
      map(res => res.data)
    );
  }

  // ----------------------------------------------------
  // MODULE 2: VENDOR AGREEMENTS (ký số: SigningApiService)
  // ----------------------------------------------------

  /**
   * Liệt kê các thỏa thuận GET /vendor/agreements
   */
  listAgreements(): Observable<any[]> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/vendor/agreements`).pipe(
      map(res => res.data || [])
    );
  }

  /**
   * Xem chi tiết thỏa thuận GET /vendor/agreements/:id
   */
  getAgreementDetail(id: string): Observable<any> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/vendor/agreements/${id}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Tải bản PDF thỏa thuận GET /vendor/agreements/:id/document
   */
  downloadAgreementPdf(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/vendor/agreements/${id}/document`, {
      responseType: 'blob'
    });
  }

  /**
   * Xem lịch sử audit thỏa thuận GET /vendor/agreements/:id/audit-trail
   */
  getAgreementAudit(id: string): Observable<any[]> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/vendor/agreements/${id}/audit-trail`).pipe(
      map(res => res.data || [])
    );
  }

  // ----------------------------------------------------
  // MODULE 3: VENDOR PRODUCTS & INVENTORY
  // ----------------------------------------------------

  /**
   * Liệt kê sản phẩm của Vendor GET /vendor/products
   */
  listProducts(query?: { page?: number; limit?: number; search?: string; visibility?: ProductVisibility }): Observable<PaginatedResult<any>> {
    let params = new HttpParams();
    if (query) {
      if (query.page) params = params.set('page', query.page.toString());
      if (query.limit) params = params.set('limit', query.limit.toString());
      if (query.search) params = params.set('search', query.search);
      if (query.visibility) params = params.set('visibility', query.visibility);
    }
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/vendor/products`, { params }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Tạo sản phẩm nháp mới POST /vendor/products
   */
  createProduct(dto: VendorProductInput): Observable<any> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/vendor/products`, dto).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem chi tiết sản phẩm vendor GET /vendor/products/:id
   */
  getProductDetail(id: string): Observable<any> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${id}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Chính sách thanh toán của cửa hàng, hoặc của một sản phẩm khi có productId
   */
  getPaymentPolicy(productId: string | null): Observable<StorePaymentPolicy | ProductPaymentPolicy> {
    return this.http.get<ApiResponse<StorePaymentPolicy | ProductPaymentPolicy>>(this.paymentPolicyUrl(productId)).pipe(
      map(res => res.data)
    );
  }

  savePaymentPolicy(productId: string | null, payload: ReturnType<PaymentPolicyDraft['payload']>): Observable<StorePaymentPolicy | ProductPaymentPolicy> {
    return this.http.put<ApiResponse<StorePaymentPolicy | ProductPaymentPolicy>>(this.paymentPolicyUrl(productId), payload).pipe(
      map(res => res.data)
    );
  }

  private paymentPolicyUrl(productId: string | null): string {
    return `${this.baseUrl}/vendor/${productId ? `products/${productId}/` : ''}payment-policy`;
  }

  /**
   * Cập nhật revision sản phẩm PATCH /vendor/products/:id
   */
  updateProduct(id: string, dto: Partial<VendorProductInput>): Observable<any> {
    return this.http.patch<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${id}`, dto).pipe(
      map(res => res.data)
    );
  }

  /**
   * Gửi revision để quản trị viên xét duyệt POST /vendor/products/:id/submit
   */
  submitProduct(id: string): Observable<any> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${id}/submit`, {}).pipe(
      map(res => res.data)
    );
  }

  /**
   * Tải ảnh vào revision đang chỉnh sửa POST /vendor/products/:id/images
   */
  uploadProductImage(productId: string, file: File, meta?: { altText?: string; displayOrder?: number; isMain?: boolean }): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    if (meta?.altText) formData.append('altText', meta.altText);
    if (meta?.displayOrder !== undefined) formData.append('displayOrder', meta.displayOrder.toString());
    if (meta?.isMain !== undefined) formData.append('isMain', meta.isMain ? 'true' : 'false');

    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${productId}/images`, formData).pipe(
      map(res => res.data)
    );
  }

  /**
   * Cập nhật metadata ảnh PATCH /vendor/products/:id/images/:imageId
   */
  updateProductImage(productId: string, imageId: string, meta: { altText?: string; displayOrder?: number; isMain?: boolean }): Observable<any> {
    return this.http.patch<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${productId}/images/${imageId}`, meta).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xóa ảnh DELETE /vendor/products/:id/images/:imageId
   */
  deleteProductImage(productId: string, imageId: string): Observable<any> {
    return this.http.delete<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${productId}/images/${imageId}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem tồn kho GET /vendor/products/:id/inventory
   */
  getInventory(productId: string): Observable<any> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${productId}/inventory`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Điều chỉnh tồn kho PATCH /vendor/products/:id/inventory
   */
  adjustInventory(productId: string, changeQuantity: number, reason: string): Observable<any> {
    return this.http.patch<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${productId}/inventory`, {
      changeQuantity,
      reason
    }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem lịch sử tồn kho GET /vendor/products/:id/inventory/history
   */
  getInventoryHistory(productId: string): Observable<any[]> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/vendor/products/${productId}/inventory/history`).pipe(
      map(res => res.data || [])
    );
  }

  /**
   * Cấu hình đặt trước PATCH /vendor/products/:id/preorder
   */
  updatePreorder(productId: string, preorderEnabled: boolean, preorderLeadDays?: number): Observable<any> {
    return this.http.patch<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${productId}/preorder`, {
      preorderEnabled,
      preorderLeadDays
    }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Cập nhật trạng thái hiển thị PATCH /vendor/products/:id/visibility
   */
  updateVisibility(productId: string, visibility: ProductVisibility): Observable<any> {
    return this.http.patch<ApiResponse<any>>(`${this.baseUrl}/vendor/products/${productId}/visibility`, {
      visibility
    }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Lịch sử revision sản phẩm GET /vendor/products/:id/revisions
   */
  getProductRevisions(productId: string): Observable<any[]> {
    return this.http.get<ApiResponse<any[]>>(`${this.baseUrl}/vendor/products/${productId}/revisions`).pipe(
      map(res => res.data || [])
    );
  }
}

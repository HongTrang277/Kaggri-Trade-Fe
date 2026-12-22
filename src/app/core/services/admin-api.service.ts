import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PaginatedResult } from '../models/api-response.model';
import {
  CommodityItem,
  CommodityVarietyItem,
  ProductCategory,
  ProductGradeItem,
  ProductRevisionStatus,
  SaleUnit,
} from '../../shared/models/product.model';

export type ApplicationDecision = 'APPROVE' | 'REQUEST_INFORMATION' | 'REJECT';
export type ProductDecision = 'APPROVE' | 'NEEDS_CHANGES' | 'REJECT';

export interface CategoryPayload {
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface CommodityPayload {
  categoryId: string;
  code: string;
  name: string;
  slug: string;
  description?: string;
  defaultSaleUnit?: SaleUnit;
  forecastEligible?: boolean;
  excludeReason?: string | null;
  displayOrder?: number;
  isActive?: boolean;
}

export interface CommodityVarietyPayload {
  commodityId: string;
  code: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface ProductGradePayload {
  code: string;
  name: string;
  rankOrder?: number;
  description?: string;
  isActive?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  // ----------------------------------------------------
  // MODULE 2: ADMIN VENDOR APPLICATIONS REVIEW
  // ----------------------------------------------------

  /**
   * Liệt kê hồ sơ nhà cung cấp GET /admin/vendor-applications
   */
  listVendorApplications(query?: { page?: number; limit?: number; search?: string; status?: string }): Observable<PaginatedResult<any>> {
    let params = new HttpParams();
    if (query) {
      if (query.page) params = params.set('page', query.page.toString());
      if (query.limit) params = params.set('limit', query.limit.toString());
      if (query.search) params = params.set('search', query.search);
      if (query.status) params = params.set('status', query.status);
    }

    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/admin/vendor-applications`, { params }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem chi tiết hồ sơ nhà cung cấp GET /admin/vendor-applications/:id
   */
  getVendorApplicationDetail(id: string): Observable<any> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/admin/vendor-applications/${id}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Tải tài liệu xác minh GET /admin/vendor-applications/:appId/documents/:docId/download
   */
  downloadApplicationDocument(appId: string, documentId: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/admin/vendor-applications/${appId}/documents/${documentId}/download`, {
      responseType: 'blob'
    });
  }

  /**
   * Phê duyệt, từ chối hoặc yêu cầu bổ sung POST /admin/vendor-applications/:id/decision
   */
  decideVendorApplication(id: string, decision: ApplicationDecision, reason?: string, requestedDocumentTypes?: string[]): Observable<any> {
    const body: any = { decision };
    if (reason) body.reason = reason;
    if (requestedDocumentTypes?.length) body.requestedDocumentTypes = requestedDocumentTypes;

    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/admin/vendor-applications/${id}/decision`, body).pipe(
      map(res => res.data)
    );
  }

  // ----------------------------------------------------
  // MODULE 2: ADMIN AGREEMENTS & SIGNING
  // ----------------------------------------------------

  /**
   * Xem chi tiết và tiến độ ký thỏa thuận GET /admin/vendor-agreements/:id
   */
  getAgreementDetail(id: string): Observable<any> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/admin/vendor-agreements/${id}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Tải bản PDF thỏa thuận GET /admin/vendor-agreements/:id/document
   */
  downloadAgreementPdf(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/admin/vendor-agreements/${id}/document`, {
      responseType: 'blob'
    });
  }

  /**
   * Tạo phiên ký đại diện Kaggri POST /admin/vendor-agreements/:id/signing-sessions
   */
  createSigningSession(agreementId: string): Observable<any> {
    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/admin/vendor-agreements/${agreementId}/signing-sessions`, {}).pipe(
      map(res => res.data)
    );
  }

  /**
   * Hoàn tất chữ ký đại diện POST /admin/signing-sessions/:id/complete
   */
  completeSigning(sessionId: string, signatureFile: File, expectedDocumentHash: string, method: 'DRAWN' | 'UPLOADED' = 'UPLOADED'): Observable<any> {
    const formData = new FormData();
    formData.append('file', signatureFile);
    formData.append('method', method);
    formData.append('expectedDocumentHash', expectedDocumentHash);
    formData.append('consent', 'true');

    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/admin/signing-sessions/${sessionId}/complete`, formData).pipe(
      map(res => res.data)
    );
  }

  // ----------------------------------------------------
  // MODULE 3: ADMIN CATEGORIES
  // ----------------------------------------------------

  /**
   * Xem danh mục GET /categories
   */
  getCategories(): Observable<ProductCategory[]> {
    return this.http.get<ApiResponse<ProductCategory[]>>(`${this.baseUrl}/categories`).pipe(
      map(res => res.data || [])
    );
  }

  listAdminCategories(): Observable<ProductCategory[]> {
    return this.http.get<ApiResponse<ProductCategory[]>>(`${this.baseUrl}/admin/categories`).pipe(
      map(res => res.data || [])
    );
  }

  /**
   * Quản trị viên tạo danh mục POST /admin/categories
   */
  createCategory(payload: CategoryPayload): Observable<ProductCategory> {
    return this.http.post<ApiResponse<ProductCategory>>(`${this.baseUrl}/admin/categories`, payload).pipe(
      map(res => res.data)
    );
  }

  /**
   * Quản trị viên cập nhật danh mục PATCH /admin/categories/:id
   */
  updateCategory(id: string, payload: Partial<CategoryPayload>): Observable<ProductCategory> {
    return this.http.patch<ApiResponse<ProductCategory>>(`${this.baseUrl}/admin/categories/${id}`, payload).pipe(
      map(res => res.data)
    );
  }

  listAdminCommodities(categoryId?: string): Observable<CommodityItem[]> {
    let params = new HttpParams();
    if (categoryId) params = params.set('categoryId', categoryId);
    return this.http.get<ApiResponse<CommodityItem[]>>(`${this.baseUrl}/admin/commodities`, { params }).pipe(
      map(res => res.data || [])
    );
  }

  createCommodity(payload: CommodityPayload): Observable<CommodityItem> {
    return this.http.post<ApiResponse<CommodityItem>>(`${this.baseUrl}/admin/commodities`, payload).pipe(
      map(res => res.data)
    );
  }

  updateCommodity(id: string, payload: Partial<CommodityPayload>): Observable<CommodityItem> {
    return this.http.patch<ApiResponse<CommodityItem>>(`${this.baseUrl}/admin/commodities/${id}`, payload).pipe(
      map(res => res.data)
    );
  }

  listAdminVarieties(commodityId?: string): Observable<CommodityVarietyItem[]> {
    let params = new HttpParams();
    if (commodityId) params = params.set('commodityId', commodityId);
    return this.http.get<ApiResponse<CommodityVarietyItem[]>>(`${this.baseUrl}/admin/commodity-varieties`, { params }).pipe(
      map(res => res.data || [])
    );
  }

  createVariety(payload: CommodityVarietyPayload): Observable<CommodityVarietyItem> {
    return this.http.post<ApiResponse<CommodityVarietyItem>>(`${this.baseUrl}/admin/commodity-varieties`, payload).pipe(
      map(res => res.data)
    );
  }

  updateVariety(id: string, payload: Partial<CommodityVarietyPayload>): Observable<CommodityVarietyItem> {
    return this.http.patch<ApiResponse<CommodityVarietyItem>>(`${this.baseUrl}/admin/commodity-varieties/${id}`, payload).pipe(
      map(res => res.data)
    );
  }

  listAdminGrades(): Observable<ProductGradeItem[]> {
    return this.http.get<ApiResponse<ProductGradeItem[]>>(`${this.baseUrl}/admin/product-grades`).pipe(
      map(res => res.data || [])
    );
  }

  createGrade(payload: ProductGradePayload): Observable<ProductGradeItem> {
    return this.http.post<ApiResponse<ProductGradeItem>>(`${this.baseUrl}/admin/product-grades`, payload).pipe(
      map(res => res.data)
    );
  }

  updateGrade(id: string, payload: Partial<ProductGradePayload>): Observable<ProductGradeItem> {
    return this.http.patch<ApiResponse<ProductGradeItem>>(`${this.baseUrl}/admin/product-grades/${id}`, payload).pipe(
      map(res => res.data)
    );
  }

  // ----------------------------------------------------
  // MODULE 3: ADMIN PRODUCTS MODERATION
  // ----------------------------------------------------

  /**
   * Liệt kê sản phẩm đang chờ duyệt GET /admin/products
   */
  getReviewImage(productId: string, imageId: string) {
    return this.http.get(`${this.baseUrl}/admin/products/${productId}/review-images/${imageId}`, {responseType:'blob'});
  }

  listProducts(query?: { page?: number; limit?: number; search?: string; reviewStatus?: ProductRevisionStatus }): Observable<PaginatedResult<any>> {
    let params = new HttpParams();
    if (query) {
      if (query.page) params = params.set('page', query.page.toString());
      if (query.limit) params = params.set('limit', query.limit.toString());
      if (query.search) params = params.set('search', query.search);
      if (query.reviewStatus) params = params.set('reviewStatus', query.reviewStatus);
    }

    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/admin/products`, { params }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem toàn bộ revision và lịch sử xét duyệt GET /admin/products/:id
   */
  getProductDetail(productId: string): Observable<any> {
    return this.http.get<ApiResponse<any>>(`${this.baseUrl}/admin/products/${productId}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Phê duyệt, yêu cầu sửa hoặc từ chối revision POST /admin/products/:id/decision
   */
  decideProductRevision(productId: string, revisionId: string, decision: ProductDecision, reason?: string): Observable<any> {
    const body: any = {
      revisionId,
      decision
    };
    if (reason) body.reason = reason;

    return this.http.post<ApiResponse<any>>(`${this.baseUrl}/admin/products/${productId}/decision`, body).pipe(
      map(res => res.data)
    );
  }
}

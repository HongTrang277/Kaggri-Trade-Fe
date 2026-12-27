import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  CheckoutPreviewPayload,
  CheckoutPreviewResponse,
  CheckoutQuote,
  CheckoutQuotePaginationResponse,
  DeliveryArea,
  ListQuotesQuery
} from '../../shared/models/checkout.model';

@Injectable({
  providedIn: 'root'
})
export class CheckoutApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/checkout`;

  /**
   * Tạo báo giá thanh toán (Checkout Preview) cho các sản phẩm đã chọn
   * POST /api/v1/checkout/preview
   */
  createPreview(payload: CheckoutPreviewPayload): Observable<CheckoutPreviewResponse> {
    return this.http.post<ApiResponse<CheckoutPreviewResponse>>(`${this.baseUrl}/preview`, payload).pipe(
      map(res => res.data)
    );
  }

  /**
   * Danh sách tỉnh/thành và phường/xã để chọn địa chỉ giao hàng
   * GET /api/v1/checkout/delivery-areas
   */
  listDeliveryAreas(): Observable<DeliveryArea[]> {
    return this.http.get<ApiResponse<DeliveryArea[]>>(`${this.baseUrl}/delivery-areas`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Lấy danh sách báo giá của Buyer kèm phân trang và lọc trạng thái
   * GET /api/v1/checkout/quotes
   */
  listQuotes(query?: ListQuotesQuery): Observable<CheckoutQuotePaginationResponse> {
    let params = new HttpParams();
    if (query?.status) params = params.set('status', query.status);
    if (query?.page) params = params.set('page', query.page.toString());
    if (query?.limit) params = params.set('limit', query.limit.toString());

    return this.http.get<ApiResponse<CheckoutQuotePaginationResponse>>(`${this.baseUrl}/quotes`, { params }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem chi tiết báo giá thanh toán theo ID kèm trạng thái hết hạn / đã sử dụng
   * GET /api/v1/checkout/quotes/:quoteId
   */
  getQuote(quoteId: string): Observable<CheckoutQuote> {
    return this.http.get<ApiResponse<CheckoutQuote>>(`${this.baseUrl}/quotes/${quoteId}`).pipe(
      map(res => res.data)
    );
  }
}

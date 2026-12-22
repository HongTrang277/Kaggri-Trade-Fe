import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  ParentOrder,
  VendorOrder,
  OrderStatusHistory,
  OrderPaginationResponse,
  VendorOrderPaginationResponse,
  OrderQueryParams,
  VendorOrderQueryParams,
  ConfirmPreorderPayload,
  RejectPreorderPayload,
  CancelOrderPayload,
  CreateOrderPayload,
  AcceptDeliveryPayload,
} from '../../shared/models/order.model';

@Injectable({
  providedIn: 'root'
})
export class OrderApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  // ==============================================================
  // 1. BUYER ORDERS APIS (/api/v1/orders)
  // ==============================================================

  /**
   * Tạo đơn hàng từ CheckoutQuote (Module 5 + Module Công nợ)
   * Yêu cầu truyền Header Idempotency-Key
   * POST /api/v1/orders
   */
  createOrder(
    quoteOrPayload: string | CreateOrderPayload,
    idempotencyKey?: string,
  ): Observable<ParentOrder> {
    const key =
      idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'idemp-' + Math.random().toString(36).substring(2) + Date.now().toString(36));
    const headers = { 'Idempotency-Key': key };
    const body: CreateOrderPayload =
      typeof quoteOrPayload === 'string'
        ? { checkoutQuoteId: quoteOrPayload }
        : quoteOrPayload;

    return this.http.post<ApiResponse<ParentOrder>>(
      `${this.baseUrl}/orders`,
      body,
      { headers }
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Buyer nghiệm thu đơn hàng con (DELIVERED/SHIPPED/READY_TO_SHIP -> COMPLETED, ghi AR/AP)
   * POST /api/v1/orders/vendor-orders/:vendorOrderId/accept
   */
  acceptDelivery(vendorOrderId: string, payload?: AcceptDeliveryPayload): Observable<VendorOrder> {
    return this.http
      .post<ApiResponse<VendorOrder>>(
        `${this.baseUrl}/orders/vendor-orders/${vendorOrderId}/accept`,
        payload || {},
      )
      .pipe(map((res) => res.data));
  }

  /**
   * Xem danh sách đơn hàng đã đặt của người mua kèm phân trang và bộ lọc
   * GET /api/v1/orders
   */
  listBuyerOrders(query?: OrderQueryParams): Observable<OrderPaginationResponse> {
    let params = new HttpParams();
    if (query?.status) params = params.set('status', query.status);
    if (query?.checkoutType) params = params.set('checkoutType', query.checkoutType);
    if (query?.fromDate) params = params.set('fromDate', query.fromDate);
    if (query?.toDate) params = params.set('toDate', query.toDate);
    if (query?.page) params = params.set('page', query.page.toString());
    if (query?.limit) params = params.set('limit', query.limit.toString());

    return this.http.get<ApiResponse<OrderPaginationResponse>>(`${this.baseUrl}/orders`, { params }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem chi tiết đơn hàng (đơn cha và các đơn con theo Vendor)
   * GET /api/v1/orders/:orderId
   */
  getBuyerOrderDetail(orderId: string): Observable<ParentOrder> {
    return this.http.get<ApiResponse<ParentOrder>>(`${this.baseUrl}/orders/${orderId}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Người mua hủy đơn hàng khi chưa thanh toán hoặc đang chờ xác nhận
   * POST /api/v1/orders/:orderId/cancel
   */
  cancelBuyerOrder(orderId: string, payload?: CancelOrderPayload): Observable<ParentOrder> {
    return this.http.post<ApiResponse<ParentOrder>>(`${this.baseUrl}/orders/${orderId}/cancel`, payload || {}).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem dòng thời gian và nhật ký thay đổi trạng thái của đơn hàng
   * GET /api/v1/orders/:orderId/history
   */
  getOrderHistory(orderId: string): Observable<OrderStatusHistory[]> {
    return this.http.get<ApiResponse<OrderStatusHistory[]>>(`${this.baseUrl}/orders/${orderId}/history`).pipe(
      map(res => res.data)
    );
  }

  // ==============================================================
  // 2. VENDOR ORDERS APIS (/api/v1/vendor/orders)
  // ==============================================================

  /**
   * Danh sách đơn hàng con thuộc phạm vi của Vendor đăng nhập
   * GET /api/v1/vendor/orders
   */
  listVendorOrders(query?: VendorOrderQueryParams): Observable<VendorOrderPaginationResponse> {
    let params = new HttpParams();
    if (query?.status) params = params.set('status', query.status);
    if (query?.checkoutType) params = params.set('checkoutType', query.checkoutType);
    if (query?.fromDate) params = params.set('fromDate', query.fromDate);
    if (query?.toDate) params = params.set('toDate', query.toDate);
    if (query?.page) params = params.set('page', query.page.toString());
    if (query?.limit) params = params.set('limit', query.limit.toString());

    return this.http.get<ApiResponse<VendorOrderPaginationResponse>>(`${this.baseUrl}/vendor/orders`, { params }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Xem chi tiết đơn hàng con của Vendor
   * GET /api/v1/vendor/orders/:id
   */
  getVendorOrderDetail(id: string): Observable<VendorOrder> {
    return this.http.get<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}`).pipe(
      map(res => res.data)
    );
  }

  /**
   * Vendor xác nhận nguồn cung cho đơn đặt trước (All-or-Nothing rule)
   * POST /api/v1/vendor/orders/:id/confirm
   */
  confirmPreorder(id: string, payload: ConfirmPreorderPayload): Observable<VendorOrder> {
    return this.http.post<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}/confirm`, payload).pipe(
      map(res => res.data)
    );
  }

  /**
   * Vendor từ chối cung ứng đơn đặt trước (Hủy toàn bộ đơn cha và các đơn con)
   * POST /api/v1/vendor/orders/:id/reject
   */
  rejectPreorder(id: string, payload: RejectPreorderPayload): Observable<VendorOrder> {
    return this.http.post<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}/reject`, payload).pipe(
      map(res => res.data)
    );
  }

  /**
   * Bắt đầu chuẩn bị hàng đóng gói (khi đơn đã thanh toán 100% PAID)
   * POST /api/v1/vendor/orders/:id/prepare
   */
  prepareOrder(id: string): Observable<VendorOrder> {
    return this.http.post<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}/prepare`, {}).pipe(
      map(res => res.data)
    );
  }

  /**
   * Phân bổ kho thực tế cho đơn đặt trước khi hàng đã về
   * POST /api/v1/vendor/orders/:id/allocate-stock
   */
  allocateStock(id: string): Observable<VendorOrder> {
    return this.http.post<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}/allocate-stock`, {}).pipe(
      map(res => res.data)
    );
  }

  /**
   * Báo sẵn sàng giao hàng xe lạnh (READY_TO_SHIP)
   * POST /api/v1/vendor/orders/:id/ready-to-ship
   */
  readyToShip(id: string): Observable<VendorOrder> {
    return this.http.post<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}/ready-to-ship`, {}).pipe(
      map(res => res.data)
    );
  }

  shipOrder(id: string, trackingCode?: string): Observable<VendorOrder> {
    return this.http.post<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}/ship`, {trackingCode}).pipe(
      map(res => res.data)
    );
  }

  deliverOrder(id: string): Observable<VendorOrder> {
    return this.http.post<ApiResponse<VendorOrder>>(`${this.baseUrl}/vendor/orders/${id}/deliver`, {}).pipe(
      map(res => res.data)
    );
  }

  // ==============================================================
  // 3. ADMIN ORDERS APIS (/api/v1/admin/orders)
  // ==============================================================

  /**
   * Tra cứu toàn bộ đơn hàng trong hệ thống (ADMIN)
   * GET /api/v1/admin/orders
   */
  listAdminOrders(query?: any): Observable<OrderPaginationResponse> {
    let params = new HttpParams();
    if (query) {
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          params = params.set(k, String(v));
        }
      });
    }

    return this.http.get<ApiResponse<OrderPaginationResponse>>(`${this.baseUrl}/admin/orders`, { params }).pipe(
      map(res => res.data)
    );
  }

  /**
   * Admin can thiệp hủy đơn hàng (kèm lý do ghi nhận lịch sử kiểm toán)
   * POST /api/v1/admin/orders/:id/cancel
   */
  cancelAdminOrder(id: string, reason: string): Observable<ParentOrder> {
    return this.http.post<ApiResponse<ParentOrder>>(`${this.baseUrl}/admin/orders/${id}/cancel`, { reason }).pipe(
      map(res => res.data)
    );
  }
}

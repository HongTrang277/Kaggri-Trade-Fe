import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  Cart,
  AddToCartPayload,
  UpdateCartItemPayload,
  BulkUpdateCartItemsPayload,
  BulkDeleteCartItemsPayload
} from '../../shared/models/cart.model';

@Injectable({
  providedIn: 'root'
})
export class CartApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/cart`;
  private readonly apiOrigin = environment.apiUrl.replace(/\/api\/v1\/?$/, '');

  private resolveImageUrl(url: string | null): string | null {
    if (!url) return null;
    if (/^https?:\/\//i.test(url) || url.startsWith('//')) return url;
    return `${this.apiOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  private normalizeCart(cart: Cart): Cart {
    return {
      ...cart,
      items: (cart.items || []).map(item => ({
        ...item,
        mainImageUrl: this.resolveImageUrl(item.mainImageUrl),
      })),
    };
  }

  /**
   * Xem giỏ hàng hiện tại kèm kiểm tra tính khả dụng, giá và tồn kho
   * GET /api/v1/cart
   */
  getCart(): Observable<Cart> {
    return this.http.get<ApiResponse<Cart>>(this.baseUrl).pipe(
      map(res => this.normalizeCart(res.data))
    );
  }

  /**
   * Thêm sản phẩm vào giỏ hàng (cộng dồn nếu đã có)
   * POST /api/v1/cart/items
   */
  addItem(payload: AddToCartPayload): Observable<Cart> {
    return this.http.post<ApiResponse<Cart>>(`${this.baseUrl}/items`, payload).pipe(
      map(res => this.normalizeCart(res.data))
    );
  }

  /**
   * Cập nhật số lượng của một dòng sản phẩm trong giỏ hàng
   * PATCH /api/v1/cart/items/:itemId
   */
  updateItem(itemId: string, payload: UpdateCartItemPayload): Observable<Cart> {
    return this.http.patch<ApiResponse<Cart>>(`${this.baseUrl}/items/${itemId}`, payload).pipe(
      map(res => this.normalizeCart(res.data))
    );
  }

  /**
   * Xóa một sản phẩm khỏi giỏ hàng
   * DELETE /api/v1/cart/items/:itemId
   */
  removeItem(itemId: string): Observable<Cart> {
    return this.http.delete<ApiResponse<Cart>>(`${this.baseUrl}/items/${itemId}`).pipe(
      map(res => this.normalizeCart(res.data))
    );
  }

  /**
   * Xóa sạch toàn bộ sản phẩm trong giỏ hàng
   * DELETE /api/v1/cart
   */
  clearCart(): Observable<Cart> {
    return this.http.delete<ApiResponse<Cart>>(this.baseUrl).pipe(
      map(res => this.normalizeCart(res.data))
    );
  }

  /**
   * Cập nhật số lượng nhiều dòng sản phẩm cùng lúc
   * PATCH /api/v1/cart/items
   */
  bulkUpdateItems(payload: BulkUpdateCartItemsPayload): Observable<Cart> {
    return this.http.patch<ApiResponse<Cart>>(`${this.baseUrl}/items`, payload).pipe(
      map(res => this.normalizeCart(res.data))
    );
  }

  /**
   * Xóa nhiều dòng sản phẩm được chọn
   * POST /api/v1/cart/items/bulk-delete
   */
  bulkDeleteItems(payload: BulkDeleteCartItemsPayload): Observable<Cart> {
    return this.http.post<ApiResponse<Cart>>(`${this.baseUrl}/items/bulk-delete`, payload).pipe(
      map(res => this.normalizeCart(res.data))
    );
  }
}

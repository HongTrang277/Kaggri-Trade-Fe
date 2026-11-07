import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/models/api-response.model';
import {
  Cart,
  DeliveryAddress,
  Quote,
  Page,
  ParentOrder,
  VendorOrder,
  OrderHistory,
  Audience,
} from './trade.models';
@Injectable({ providedIn: 'root' })
export class CartApi {
  private http = inject(HttpClient);
  private base = environment.apiUrl + '/cart';
  get() {
    return this.http.get<ApiResponse<Cart>>(this.base).pipe(map((r) => r.data));
  }
  add(productId: string, quantity: number) {
    return this.http
      .post<ApiResponse<Cart>>(this.base + '/items', { productId, quantity })
      .pipe(map((r) => r.data));
  }
  update(id: string, quantity: number) {
    return this.http
      .patch<ApiResponse<Cart>>(this.base + '/items/' + id, { quantity })
      .pipe(map((r) => r.data));
  }
  remove(id: string) {
    return this.http.delete<ApiResponse<Cart>>(this.base + '/items/' + id).pipe(map((r) => r.data));
  }
  clear() {
    return this.http.delete<ApiResponse<Cart>>(this.base).pipe(map((r) => r.data));
  }
}
@Injectable({ providedIn: 'root' })
export class CheckoutApi {
  private http = inject(HttpClient);
  private base = environment.apiUrl + '/checkout';
  preview(cartItemIds: string[], deliveryAddress: DeliveryAddress) {
    return this.http
      .post<ApiResponse<{ quotes: Quote[]; totalQuotes: number }>>(this.base + '/preview', {
        cartItemIds,
        deliveryAddress,
      })
      .pipe(map((r) => r.data));
  }
  quote(id: string) {
    return this.http.get<ApiResponse<Quote>>(this.base + '/quotes/' + id).pipe(map((r) => r.data));
  }
  list(page: number, status: string) {
    return this.http
      .get<ApiResponse<Page<Quote>>>(this.base + '/quotes', {
        params: { page, limit: 10, ...(status ? { status } : {}) },
      })
      .pipe(map((r) => r.data));
  }
}
export interface OrderQuery {
  page: number;
  status?: string;
  checkoutType?: string;
  fromDate?: string;
  toDate?: string;
}
@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private http = inject(HttpClient);
  private base = environment.apiUrl;
  private path(a: Audience) {
    return this.base + (a === 'buyer' ? '' : '/' + a) + '/orders';
  }
  list<T extends ParentOrder | VendorOrder>(a: Audience, query: OrderQuery): Observable<Page<T>> {
    let params = new HttpParams().set('page', query.page).set('limit', 20);
    for (const [key, value] of Object.entries(query))
      if (key !== 'page' && value) params = params.set(key, value);
    return this.http.get<ApiResponse<Page<T>>>(this.path(a), { params }).pipe(map((r) => r.data));
  }
  detail<T extends ParentOrder | VendorOrder>(a: Audience, id: string): Observable<T> {
    return this.http.get<ApiResponse<T>>(this.path(a) + '/' + id).pipe(map((r) => r.data));
  }
  history(a: 'buyer' | 'admin', id: string) {
    return this.http
      .get<ApiResponse<OrderHistory[]>>(this.path(a) + '/' + id + '/history')
      .pipe(map((r) => r.data));
  }
  create(checkoutQuoteId: string, key: string) {
    return this.http
      .post<ApiResponse<ParentOrder>>(
        this.path('buyer'),
        { checkoutQuoteId },
        { headers: { 'Idempotency-Key': key } },
      )
      .pipe(map((r) => r.data));
  }
  cancel(a: 'buyer' | 'admin', id: string, reason: string) {
    return this.http
      .post<ApiResponse<ParentOrder>>(this.path(a) + '/' + id + '/cancel', { reason })
      .pipe(map((r) => r.data));
  }
  vendorAction(
    id: string,
    action: 'confirm' | 'reject' | 'prepare' | 'allocate-stock' | 'ready-to-ship',
    body: object = {},
  ) {
    return this.http
      .post<ApiResponse<VendorOrder>>(this.path('vendor') + '/' + id + '/' + action, body)
      .pipe(map((r) => r.data));
  }
}

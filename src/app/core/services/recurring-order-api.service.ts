import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { CheckoutQuote } from '../../shared/models/checkout.model';
import { CreateRecurringOrderPayload, RecurringOrder } from '../../shared/models/recurring-order.model';

@Injectable({ providedIn: 'root' })
export class RecurringOrderApiService {
  private readonly http = inject(HttpClient);
  private readonly buyerUrl = `${environment.apiUrl}/recurring-orders`;
  private readonly vendorUrl = `${environment.apiUrl}/vendor/recurring-orders`;

  list(): Observable<RecurringOrder[]> {
    return this.http.get<ApiResponse<{ items: RecurringOrder[] }>>(this.buyerUrl).pipe(map((res) => res.data.items));
  }

  create(payload: CreateRecurringOrderPayload): Observable<RecurringOrder> {
    return this.post(this.buyerUrl, payload);
  }

  changeState(id: string, action: 'pause' | 'resume' | 'cancel'): Observable<RecurringOrder> {
    return this.post(`${this.buyerUrl}/${id}/${action}`);
  }

  skipOccurrence(occurrenceId: string): Observable<RecurringOrder> {
    return this.post(`${this.buyerUrl}/occurrences/${occurrenceId}/skip`);
  }

  /** Tạo báo giá của một kỳ; tiếp tục tại trang checkout như đơn thông thường. */
  quoteOccurrence(occurrenceId: string): Observable<CheckoutQuote> {
    return this.post(`${this.buyerUrl}/occurrences/${occurrenceId}/quote`);
  }

  listForVendor(): Observable<RecurringOrder[]> {
    return this.http.get<ApiResponse<{ items: RecurringOrder[] }>>(this.vendorUrl).pipe(map((res) => res.data.items));
  }

  accept(id: string): Observable<RecurringOrder> {
    return this.post(`${this.vendorUrl}/${id}/accept`);
  }

  reject(id: string, reason: string): Observable<RecurringOrder> {
    return this.post(`${this.vendorUrl}/${id}/reject`, { reason });
  }

  private post<T>(url: string, body: object = {}): Observable<T> {
    return this.http.post<ApiResponse<T>>(url, body).pipe(map((res) => res.data));
  }
}

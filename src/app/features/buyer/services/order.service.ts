import { Injectable, signal, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import {
  ParentOrder,
  VendorOrder,
  OrderQueryParams,
  OrderStatusHistory,
  DisputeRecord,
  CreateOrderPayload,
  AcceptDeliveryPayload,
} from '../../../shared/models/order.model';
import { OrderApiService } from '../../../core/services/order-api.service';
import { StorageService } from '../../../core/services/storage.service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { AuthService } from '../../../core/auth/auth.service';

@Injectable({
  providedIn: 'root'
})
export class OrderService {
  private readonly orderApi = inject(OrderApiService);
  private readonly auth = inject(AuthService);
  private readonly storage = inject(StorageService);
  private readonly notification = inject(ToastService);

  private readonly DISPUTES_STORAGE_KEY = 'kaggri_buyer_disputes';

  // State signals
  readonly orders = signal<ParentOrder[]>([]);
  readonly selectedOrder = signal<ParentOrder | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly pagination = signal<{ total: number; page: number; limit: number; totalPages: number }>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1
  });

  readonly disputes = signal<DisputeRecord[]>(this.loadInitialDisputes());

  constructor() {
    this.loadBuyerOrders();
  }

  /**
   * Tải danh sách đơn hàng thực tế của Buyer từ Backend (GET /api/v1/orders)
   */
  loadBuyerOrders(query?: OrderQueryParams): void {
    if (!this.auth.isAuthenticated()) return;

    this.isLoading.set(true);
    this.orderApi.listBuyerOrders(query).subscribe({
      next: (res) => {
        this.orders.set(res.items);
        this.pagination.set({
          total: res.total,
          page: res.page,
          limit: res.limit,
          totalPages: res.totalPages
        });
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        console.warn('Chưa nạp được danh sách đơn hàng từ BE:', err);
      }
    });
  }

  /**
   * Tạo đơn hàng từ CheckoutQuote (POST /api/v1/orders)
   * Yêu cầu Header Idempotency-Key
   */
  createOrder(quoteOrPayload: string | CreateOrderPayload, idempotencyKey?: string): Observable<ParentOrder> {
    this.isLoading.set(true);
    return this.orderApi.createOrder(quoteOrPayload, idempotencyKey).pipe(
      tap((newOrder) => {
        this.isLoading.set(false);
        this.orders.set([newOrder, ...this.orders()]);
        this.selectedOrder.set(newOrder);
        this.notification.success(`Đơn hàng #${newOrder.orderNumber} đã được tạo thành công!`, 'Tạo đơn thành công');
      }),
      catchError((err) => {
        this.isLoading.set(false);
        const msg = err.error?.error?.message || err.message || 'Không thể tạo đơn hàng từ báo giá';
        this.notification.error(msg, 'Lỗi đặt hàng');
        throw err;
      })
    );
  }

  acceptVendorDelivery(vendorOrderId: string, payload?: AcceptDeliveryPayload): Observable<VendorOrder> {
    return this.orderApi.acceptDelivery(vendorOrderId, payload).pipe(
      tap(() => {
        this.loadBuyerOrders();
        this.notification.success('Đã xác nhận nghiệm thu hàng hóa thành công!', 'Nghiệm thu thành công');
      }),
      catchError((err) => {
        const msg = err.error?.error?.message || err.message || 'Không thể xác nhận nghiệm thu';
        this.notification.error(msg, 'Lỗi nghiệm thu');
        throw err;
      })
    );
  }

  /**
   * Lấy chi tiết đơn hàng (GET /api/v1/orders/:orderId)
   */
  getOrderDetail(orderId: string): Observable<ParentOrder> {
    this.isLoading.set(true);
    return this.orderApi.getBuyerOrderDetail(orderId).pipe(
      tap((order) => {
        this.isLoading.set(false);
        this.selectedOrder.set(order);
      }),
      catchError((err) => {
        this.isLoading.set(false);
        this.notification.error('Không tìm thấy chi tiết đơn hàng', 'Lỗi');
        throw err;
      })
    );
  }

  /**
   * Người mua hủy đơn hàng khi chưa thanh toán (POST /api/v1/orders/:orderId/cancel)
   */
  cancelOrder(orderId: string, reason?: string): Observable<ParentOrder> {
    this.isLoading.set(true);
    return this.orderApi.cancelBuyerOrder(orderId, { reason }).pipe(
      tap((updatedOrder) => {
        this.isLoading.set(false);
        this.orders.set(this.orders().map(o => o.id === orderId ? updatedOrder : o));
        if (this.selectedOrder()?.id === orderId) {
          this.selectedOrder.set(updatedOrder);
        }
        this.notification.info(`Đơn hàng #${updatedOrder.orderNumber} đã được hủy thành công. Tồn kho đã được giải phóng.`, 'Đã hủy đơn');
      }),
      catchError((err) => {
        this.isLoading.set(false);
        const msg = err.error?.error?.message || err.message || 'Không thể hủy đơn hàng';
        this.notification.error(msg, 'Lỗi hủy đơn');
        throw err;
      })
    );
  }

  /**
   * Lấy lịch sử dòng thời gian trạng thái đơn hàng (GET /api/v1/orders/:orderId/history)
   */
  getOrderHistory(orderId: string): Observable<OrderStatusHistory[]> {
    return this.orderApi.getOrderHistory(orderId);
  }

  /**
   * Tạo khiếu nại (Dispute)
   */
  createDispute(disputeData: Omit<DisputeRecord, 'id' | 'createdAt' | 'status' | 'statusLabel' | 'statusBadgeClass'>): Observable<DisputeRecord> {
    const id = 'DISP-' + Date.now().toString(36).toUpperCase();
    const createdAt = new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    const newDispute: DisputeRecord = {
      ...disputeData,
      id,
      createdAt,
      status: 'pending',
      statusLabel: 'Chờ Người bán & Admin xử lý',
      statusBadgeClass: 'bg-amber-100 text-amber-800 border-amber-200'
    };

    const updated = [newDispute, ...this.disputes()];
    this.disputes.set(updated);
    this.persistDisputes();

    this.notification.success(
      `Yêu cầu khiếu nại #${id} đã được gửi thành công. Admin sẽ phân xử trong 24 giờ làm việc.`,
      'Đã mở khiếu nại'
    );

    return of(newDispute);
  }

  private loadInitialDisputes(): DisputeRecord[] {
    const saved = this.storage.getItem<DisputeRecord[]>(this.DISPUTES_STORAGE_KEY);
    return saved || [];
  }

  private persistDisputes(): void {
    this.storage.setItem(this.DISPUTES_STORAGE_KEY, this.disputes());
  }
}

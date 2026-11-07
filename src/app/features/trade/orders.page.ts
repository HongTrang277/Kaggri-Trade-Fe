import {
  Component,
  inject,
  signal,
  computed,
  DestroyRef,
  ElementRef,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { combineLatest, firstValueFrom } from 'rxjs';
import { OrdersApi, OrderQuery } from './trade-api.service';
import {
  Audience,
  Page,
  ParentOrder,
  VendorOrder,
  OrderHistory,
  parentStatuses,
  vendorStatuses,
  label,
  unit,
  errorMessage,
} from './trade.models';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { CartService } from '../buyer/services/cart.service';
type Action = 'cancel' | 'confirm' | 'reject' | 'prepare' | 'allocate-stock' | 'ready-to-ship';
@Component({
  selector: 'app-trade-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PricePipe],
  templateUrl: './orders.page.html',
  host: { class: 'trade-ui' },
})
export class OrdersPage {
  private api = inject(OrdersApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroy = inject(DestroyRef);
  private cart = inject(CartService);
  readonly audience: Audience = this.route.snapshot.data['audience'] || 'buyer';
  readonly base = '/' + this.audience + '/orders';
  readonly statuses = this.audience === 'vendor' ? vendorStatuses : parentStatuses;
  data = signal<Page<ParentOrder | VendorOrder> | null>(null);
  detail = signal<ParentOrder | VendorOrder | null>(null);
  history = signal<OrderHistory[]>([]);
  historyError = signal('');
  error = signal('');
  loading = signal(false);
  sending = signal(false);
  now = signal(Date.now());
  action = signal<Action | null>(null);
  dialogError = signal('');
  dialog = viewChild<ElementRef<HTMLDialogElement>>('actionDialog');
  label = label;
  unit = unit;
  id = '';
  page = 1;
  status = '';
  checkoutType = '';
  fromDate = '';
  toDate = '';
  reason = '';
  estimatedReadyAt = '';
  vendorNote = '';
  remainingQuotes = '';
  private generation = 0;
  private alive = true;
  private ticks = 0;
  private expiredChecked = new Set<string>();
  parent = computed(() =>
    this.audience === 'vendor' ? null : (this.detail() as ParentOrder | null),
  );
  vendors = computed(() =>
    this.audience === 'vendor'
      ? this.detail()
        ? [this.detail() as VendorOrder]
        : []
      : this.parent()?.vendorOrders || [],
  );
  canCancel = computed(() => {
    const order = this.parent();
    return (
      !!order &&
      (this.audience === 'admin'
        ? order.status !== 'CANCELLED'
        : ['PENDING_PAYMENT', 'AWAITING_VENDOR_CONFIRMATION', 'READY_FOR_PAYMENT'].includes(
            order.status,
          ) && order.paymentStatus !== 'SUCCEEDED')
    );
  });
  readonly actionTitles: Record<Action, string> = {
    cancel: 'Hủy đơn hàng',
    confirm: 'Xác nhận nguồn hàng',
    reject: 'Từ chối đặt trước',
    prepare: 'Bắt đầu chuẩn bị',
    'allocate-stock': 'Phân bổ tồn kho',
    'ready-to-ship': 'Sẵn sàng giao',
  };
  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed())
      .subscribe(([params, query]) => {
        this.id = params.get('orderId') || params.get('vendorOrderId') || '';
        this.page = Math.max(1, Number(query.get('page')) || 1);
        this.status = query.get('status') || '';
        this.checkoutType = query.get('checkoutType') || '';
        this.fromDate = query.get('from') || '';
        this.toDate = query.get('to') || '';
        this.remainingQuotes = query.get('remainingQuotes') || '';
        this.detail.set(null);
        this.data.set(null);
        this.historyError.set('');
        this.history.set([]);
        void this.load();
      });
    const timer = setInterval(() => {
      this.now.set(Date.now());
      this.ticks++;
      if (this.ticks % 30 === 0 && this.shouldPoll()) void this.load(true);
      const deadline = this.deadline();
      if (
        deadline &&
        Date.parse(deadline) <= this.now() &&
        !this.expiredChecked.has(this.id) &&
        this.shouldPoll()
      ) {
        this.expiredChecked.add(this.id);
        void this.load(true);
      }
    }, 1000);
    const focus = () => {
      if (this.shouldPoll()) void this.load(true);
    };
    document.addEventListener('visibilitychange', focus);
    window.addEventListener('focus', focus);
    this.destroy.onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', focus);
      window.removeEventListener('focus', focus);
      this.alive = false;
      this.generation++;
    });
  }
  private shouldPoll() {
    return (
      !!this.id &&
      !!this.detail() &&
      !this.sending() &&
      document.visibilityState === 'visible' &&
      !['CANCELLED', 'COMPLETED', 'PAYMENT_EXPIRED', 'CONFIRMATION_EXPIRED'].includes(
        this.detail()!.status,
      )
    );
  }
  private query(): OrderQuery {
    return {
      page: this.page,
      ...(this.status ? { status: this.status } : {}),
      ...(this.audience !== 'vendor' && this.checkoutType
        ? { checkoutType: this.checkoutType }
        : {}),
      ...(this.fromDate
        ? { fromDate: new Date(this.fromDate + 'T00:00:00+07:00').toISOString() }
        : {}),
      ...(this.toDate
        ? { toDate: new Date(this.toDate + 'T23:59:59.999+07:00').toISOString() }
        : {}),
    };
  }
  applyFilters() {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.error.set('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      return;
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: 1,
        status: this.status || null,
        checkoutType: this.checkoutType || null,
        from: this.fromDate || null,
        to: this.toDate || null,
      },
    });
  }
  changePage(page: number) {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }
  async load(quiet = false) {
    if (this.sending()) return;
    const version = ++this.generation;
    if (!quiet) this.loading.set(true);
    this.error.set('');
    try {
      if (this.id) {
        if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(this.id)) {
          this.error.set('Không tìm thấy đơn hàng.');
          return;
        }
        const order = await firstValueFrom(this.api.detail(this.audience, this.id));
        if (version !== this.generation) return;
        this.detail.set(order);
        if (this.audience !== 'vendor') {
          try {
            const history = await firstValueFrom(this.api.history(this.audience, this.id));
            if (version === this.generation) {
              this.history.set(history);
              this.historyError.set('');
            }
          } catch (e) {
            if (version === this.generation) this.historyError.set(errorMessage(e));
          }
        }
      } else {
        const data = await firstValueFrom(this.api.list(this.audience, this.query()));
        if (version === this.generation) this.data.set(data);
      }
    } catch (e) {
      if (version === this.generation) this.error.set(errorMessage(e));
    } finally {
      if (version === this.generation) this.loading.set(false);
    }
  }
  deadline() {
    const order = this.parent();
    return order?.status === 'AWAITING_VENDOR_CONFIRMATION'
      ? order.confirmationExpiresAt
      : order && ['PENDING_PAYMENT', 'READY_FOR_PAYMENT'].includes(order.status)
        ? order.paymentExpiresAt
        : null;
  }
  deadlineText() {
    const date = this.deadline();
    if (!date) return '';
    const seconds = Math.max(0, Math.floor((Date.parse(date) - this.now()) / 1000));
    if (!seconds)
      return 'Đã qua thời hạn. Đang chờ hệ thống cập nhật; tồn kho chưa được xác nhận giải phóng.';
    return `Còn ${Math.floor(seconds / 3600) ? Math.floor(seconds / 3600) + ' giờ ' : ''}${Math.floor((seconds % 3600) / 60)} phút ${seconds % 60} giây`;
  }
  payment(order: ParentOrder | VendorOrder) {
    return 'paymentStatus' in order ? label(order.paymentStatus) : '';
  }
  created(order: ParentOrder | VendorOrder) {
    return 'createdAt' in order ? order.createdAt : null;
  }
  kind(order: ParentOrder | VendorOrder) {
    return 'checkoutType' in order ? label(order.checkoutType) : '';
  }
  open(action: Action) {
    this.action.set(action);
    this.reason = '';
    this.vendorNote = '';
    this.estimatedReadyAt = '';
    this.dialogError.set('');
    this.dialog()?.nativeElement.showModal();
  }
  close(event?: Event) {
    if (this.sending()) {
      event?.preventDefault();
      return;
    }
    this.dialog()?.nativeElement.close();
    this.action.set(null);
  }
  async submit() {
    const action = this.action();
    if (!action || this.sending()) return;
    if (
      (action === 'reject' || (action === 'cancel' && this.audience === 'admin')) &&
      !this.reason.trim()
    ) {
      this.dialogError.set('Vui lòng nhập lý do.');
      return;
    }
    if (
      action === 'confirm' &&
      (!this.estimatedReadyAt || Date.parse(this.estimatedReadyAt) <= Date.now())
    ) {
      this.dialogError.set('Chọn thời điểm dự kiến có hàng trong tương lai.');
      return;
    }
    this.sending.set(true);
    this.dialogError.set('');
    try {
      if (action === 'cancel' && this.audience !== 'vendor')
        await firstValueFrom(this.api.cancel(this.audience, this.id, this.reason.trim()));
      else if (this.audience === 'vendor' && action !== 'cancel')
        await firstValueFrom(
          this.api.vendorAction(
            this.id,
            action,
            action === 'confirm'
              ? {
                  estimatedReadyAt: new Date(this.estimatedReadyAt).toISOString(),
                  ...(this.vendorNote.trim() ? { vendorNote: this.vendorNote.trim() } : {}),
                }
              : action === 'reject'
                ? { reason: this.reason.trim() }
                : {},
          ),
        );
      if (!this.alive) return;
      this.sending.set(false);
      this.close();
      await this.load();
      if (this.audience === 'buyer') await this.cart.refresh();
    } catch (e) {
      if (this.alive) {
        this.dialogError.set(errorMessage(e));
        this.sending.set(false);
      }
    } finally {
      if (this.alive) this.sending.set(false);
    }
  }
}

import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { OrdersApi } from './trade-api.service';
import { ParentOrder, Page, errorMessage, label } from './trade.models';
import {
  PaymentsApi,
  AdminPayment,
  PaymentDetail,
  OrderPayment,
  Attempt,
  Transaction,
  paymentLabel,
  paymentStatuses,
  PaymentQuery,
} from './payments-api.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PricePipe],
  host: { class: 'trade-ui' },
  templateUrl: './payments.page.html',
})
export class PaymentsPage {
  private api = inject(PaymentsApi);
  private orders = inject(OrdersApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AuthService);
  private destroy = inject(DestroyRef);
  readonly admin = this.route.snapshot.data['audience'] === 'admin';
  readonly mockEnabled = !environment.production;
  readonly statuses = paymentStatuses;
  pl = paymentLabel;
  label = label;
  list = signal<Page<AdminPayment> | null>(null);
  detail = signal<PaymentDetail | null>(null);
  payment = signal<OrderPayment | null>(null);
  order = signal<ParentOrder | null>(null);
  attempts = signal<Attempt[]>([]);
  transactions = signal<Transaction[]>([]);
  loading = signal(false);
  busy = signal(false);
  error = signal('');
  actionError = signal('');
  notice = signal('');
  now = signal(Date.now());
  confirmation = signal<'refund' | 'reconcile' | null>(null);
  reason = '';
  id = '';
  page = 1;
  status = '';
  orderNumber = '';
  buyerId = '';
  reconciliation = '';
  fromDate = '';
  toDate = '';
  private generation = 0;
  private alive = true;
  private ticks = 0;
  private expiryChecked = '';
  private owner = this.auth.currentUser()?.id;
  private refundInstruction: { reason: string; key: string } | null = null;
  activeAttempt = computed(() => this.attempts().find((a) => a.status === 'PENDING') || null);
  canPay = computed(() => {
    const o = this.order(),
      p = this.payment();
    return (
      !this.error() &&
      !!o &&
      !!p &&
      ['PENDING_PAYMENT', 'READY_FOR_PAYMENT'].includes(o.status) &&
      ['UNPAID', 'PENDING'].includes(p.status) &&
      !!o.paymentExpiresAt &&
      Date.parse(o.paymentExpiresAt) > this.now()
    );
  });
  remaining = computed(() => {
    const date = this.order()?.paymentExpiresAt;
    if (!date) return 0;
    return Math.max(0, Math.floor((Date.parse(date) - this.now()) / 1000));
  });
  countdown = computed(
    () => `${Math.floor(this.remaining() / 60)}:${String(this.remaining() % 60).padStart(2, '0')}`,
  );

  readonly bankName = 'VietinBank';
  readonly accountNumber = '0934853814';
  readonly accountName = 'VO HOANG VU';

  qrCodeUrl = computed(() => {
    const att = this.activeAttempt();
    if (!att) return '';
    const p = this.payment();
    const amount = att.amountVnd || p?.amountVnd || 0;
    const des = att.paymentReference;
    const name = encodeURIComponent(this.accountName);
    return `https://qr.sepay.vn/img?bank=${this.bankName}&acc=${this.accountNumber}&template=compact&amount=${amount}&des=${encodeURIComponent(des)}&accountName=${name}`;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.id = params.get(this.admin ? 'paymentId' : 'orderId') || '';
      this.confirmation.set(null);
      this.refundInstruction = null;
      this.reason = '';
      this.detail.set(null);
      this.payment.set(null);
      this.order.set(null);
      this.attempts.set([]);
      this.transactions.set([]);
      void this.load();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
      if (!this.admin || this.id) return;
      this.page = Math.max(1, Number(q.get('page')) || 1);
      this.status = q.get('status') || '';
      this.orderNumber = q.get('orderNumber') || '';
      this.buyerId = q.get('buyerId') || '';
      this.reconciliation = q.get('requiresReconciliation') || '';
      this.fromDate = q.get('fromDate') || '';
      this.toDate = q.get('toDate') || '';
      void this.load();
    });
    const refresh = () => {
      if (document.visibilityState === 'visible' && this.id && !this.busy()) void this.load(true);
    };
    const timer = setInterval(() => {
      this.now.set(Date.now());
      if (document.visibilityState !== 'visible' || !this.id || this.busy()) return;
      if (this.activeAttempt() ? ++this.ticks % 3 === 0 : ++this.ticks % 30 === 0) refresh();
      const o = this.order();
      if (
        o?.paymentExpiresAt &&
        this.remaining() === 0 &&
        ['PENDING_PAYMENT', 'READY_FOR_PAYMENT'].includes(o.status) &&
        this.expiryChecked !== o.id
      ) {
        this.expiryChecked = o.id;
        refresh();
      }
    }, 1000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    this.destroy.onDestroy(() => {
      this.alive = false;
      this.generation++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    });
  }
  private validSession() {
    return this.alive && this.owner === this.auth.currentUser()?.id;
  }
  async load(quiet = false) {
    if (this.busy()) return;
    const generation = ++this.generation;
    if (!quiet) {
      this.loading.set(true);
      this.error.set('');
    }
    try {
      if (this.id && !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(this.id))
        throw new Error('INVALID_ID');
      if (this.admin) {
        if (this.id) {
          const d = await firstValueFrom(this.api.detail(this.id));
          if (generation === this.generation && this.validSession()) this.detail.set(d);
        } else {
          this.list.set(null);
          const query: PaymentQuery = {
            page: this.page,
            status: this.status,
            orderNumber: this.orderNumber.trim(),
            buyerId: this.buyerId.trim(),
            requiresReconciliation: this.reconciliation,
            fromDate: this.fromDate ? this.fromDate + 'T00:00:00+07:00' : '',
            toDate: this.toDate ? this.toDate + 'T23:59:59.999+07:00' : '',
          };
          const d = await firstValueFrom(this.api.list(query));
          if (generation === this.generation && this.validSession()) this.list.set(d);
        }
      } else {
        const [p, o] = await Promise.all([
          firstValueFrom(this.api.order(this.id)),
          firstValueFrom(this.orders.detail<ParentOrder>('buyer', this.id)),
        ]);
        const [attempts, transactions] = p.paymentId
          ? await Promise.all([
              firstValueFrom(this.api.attempts(p.paymentId)),
              firstValueFrom(this.api.transactions(p.paymentId)),
            ])
          : [[], []];
        if (generation === this.generation && this.validSession()) {
          this.payment.set(p);
          this.order.set(o);
          this.attempts.set(attempts);
          this.transactions.set(transactions);
        }
      }
      if (generation === this.generation) this.error.set('');
    } catch (e) {
      if (generation === this.generation && this.validSession())
        this.error.set(
          e instanceof Error && e.message === 'INVALID_ID'
            ? 'Mã thanh toán hoặc đơn hàng không hợp lệ.'
            : errorMessage(e),
        );
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  filter(page = 1) {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.error.set('Ngày bắt đầu phải trước ngày kết thúc.');
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page,
        status: this.status || null,
        orderNumber: this.orderNumber.trim() || null,
        buyerId: this.buyerId.trim() || null,
        requiresReconciliation: this.reconciliation || null,
        fromDate: this.fromDate || null,
        toDate: this.toDate || null,
      },
    });
  }
  private storageKey(type: string) {
    return `kaggri-payment:${this.owner}:${this.id}:${type}`;
  }
  private key(type: string) {
    const storageKey = this.storageKey(type);
    const key = sessionStorage.getItem(storageKey) || crypto.randomUUID();
    sessionStorage.setItem(storageKey, key);
    return key;
  }
  private async act(action: () => Promise<void>) {
    if (this.busy() || this.error() || !this.validSession()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.notice.set('');
    this.generation++;
    try {
      await action();
    } catch (e) {
      if (this.validSession()) this.actionError.set(errorMessage(e));
    } finally {
      if (this.alive) {
        this.busy.set(false);
        this.loading.set(false);
        if (this.validSession()) await this.load(true);
      }
    }
  }
  pay() {
    if (!this.canPay()) return;
    return this.act(async () => {
      const terminal = this.attempts().find((a) => ['FAILED', 'EXPIRED'].includes(a.status));
      const key = this.key('initiate:' + (terminal?.id || 'initial'));
      const response = await firstValueFrom(this.api.initiate(this.id, key));
      if (this.validSession()) {
        // Keep the same key through network ambiguity; only discard after a known terminal attempt.
        this.notice.set(
          response.status === 'PENDING'
            ? 'Mã VietQR thanh toán đã sẵn sàng. Vui lòng quét mã bên dưới để chuyển khoản.'
            : 'Đã tải lại kết quả lần thanh toán.',
        );
      }
    });
  }
  newAttempt() {
    if (!this.canPay() || this.activeAttempt() || this.busy()) return;
    return this.pay();
  }
  simulate(result: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'EXPIRED') {
    const attempt = this.activeAttempt();
    if (!this.mockEnabled || !attempt || attempt.provider !== 'MOCK' || !this.canPay()) return;
    return this.act(async () => {
      const response = await firstValueFrom(this.api.resolve(attempt.id, result));
      if (this.validSession())
        this.notice.set(
          response.outcome === 'CAPTURED'
            ? 'BE đã xác nhận thanh toán mô phỏng thành công.'
            : 'Đã gửi kết quả mô phỏng. Trạng thái được tải lại từ BE.',
        );
    });
  }
  open(action: 'refund' | 'reconcile') {
    this.confirmation.set(action);
    this.actionError.set('');
    const stored = action === 'refund' ? sessionStorage.getItem(this.storageKey('refund')) : null;
    try {
      this.refundInstruction = stored ? JSON.parse(stored) : null;
    } catch {
      this.actionError.set(
        'Không đọc được yêu cầu đang chờ. Hãy kiểm tra lịch sử hoàn tiền trước khi tiếp tục.',
      );
      return;
    }
    this.reason = this.refundInstruction?.reason || '';
  }
  submit() {
    const d = this.detail(),
      action = this.confirmation(),
      reason = this.reason.trim();
    if (!d || !action || !reason || reason.length > 1000) {
      this.actionError.set('Nhập lý do từ 1 đến 1.000 ký tự.');
      return;
    }
    return this.act(async () => {
      if (action === 'refund') {
        // Persist the exact request for retries, including after refresh.
        const storageKey = this.storageKey('refund');
        const stored = sessionStorage.getItem(storageKey);
        const instruction: { reason: string; key: string } = stored
          ? JSON.parse(stored)
          : { reason, key: crypto.randomUUID() };
        if (instruction.reason !== reason) {
          this.actionError.set(
            'Hãy giữ nguyên lý do của yêu cầu hoàn tiền đang chờ xác định kết quả.',
          );
          return;
        }
        this.refundInstruction = instruction;
        sessionStorage.setItem(storageKey, JSON.stringify(instruction));
        const refund = await firstValueFrom(
          this.api.refund(d.id, instruction.reason, instruction.key),
        );
        if (this.validSession()) {
          sessionStorage.removeItem(storageKey);
          this.refundInstruction = null;
          this.notice.set(
            refund.status === 'SUCCEEDED'
              ? 'Đã hoàn tiền mô phỏng thành công.'
              : 'Lệnh hoàn chưa thành công. Kiểm tra và thử lại tại danh sách hoàn tiền.',
          );
        }
      } else {
        await firstValueFrom(this.api.reconcile(d.id, reason));
        if (this.validSession())
          this.notice.set(
            'Đã ghi nhận kết luận đối soát. Thao tác này không tạo khoản thu hay hoàn tiền.',
          );
      }
      if (this.validSession()) this.confirmation.set(null);
    });
  }
  retryRefund(id: string) {
    return this.act(async () => {
      const r = await firstValueFrom(this.api.retry(id));
      if (this.validSession())
        this.notice.set(
          r.status === 'SUCCEEDED'
            ? 'Hoàn tiền mô phỏng thành công.'
            : 'Hoàn tiền chưa thành công. Bạn có thể thử lại.',
        );
    });
  }
}

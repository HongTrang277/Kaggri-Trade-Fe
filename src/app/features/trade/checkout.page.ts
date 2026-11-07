import { Component, inject, signal, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, forkJoin } from 'rxjs';
import { CheckoutApi, OrdersApi } from './trade-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { CartService } from '../buyer/services/cart.service';
import { DeliveryAddress, Quote, errorMessage, label, unit } from './trade.models';
import { PricePipe } from '../../shared/pipes/price.pipe';
@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, PricePipe],
  templateUrl: './checkout.page.html',
  host: { class: 'trade-ui' },
})
export class CheckoutPage {
  private api = inject(CheckoutApi);
  private orders = inject(OrdersApi);
  private auth = inject(AuthService);
  readonly cart = inject(CartService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroy = inject(DestroyRef);
  private fb = inject(FormBuilder);
  quotes = signal<Quote[]>([]);
  loading = signal(false);
  sending = signal(false);
  error = signal('');
  requiresRefresh = signal<string[]>([]);
  now = signal(Date.now());
  quoteRoute = signal(false);
  itemIds: string[] = [];
  private generation = 0;
  private expired = new Set<string>();
  private alive = true;
  label = label;
  unit = unit;
  form = this.fb.nonNullable.group({
    recipientName: ['', [Validators.required, Validators.maxLength(150)]],
    recipientPhone: ['', [Validators.required, Validators.maxLength(32)]],
    province: ['', [Validators.required, Validators.maxLength(100)]],
    district: ['', [Validators.maxLength(100)]],
    ward: ['', [Validators.required, Validators.maxLength(100)]],
    addressLine: ['', [Validators.required, Validators.maxLength(255)]],
    deliveryNote: ['', [Validators.maxLength(500)]],
  });
  constructor() {
    const user = this.auth.currentUser();
    this.form.patchValue({
      recipientName: user?.fullName || '',
      recipientPhone: user?.phone || '',
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const quotes = (params.get('quotes') || '').split(',').filter(Boolean);
      this.itemIds = (params.get('items') || '').split(',').filter(Boolean);
      void this.load(quotes);
    });
    const timer = setInterval(() => {
      this.now.set(Date.now());
      for (const q of this.quotes())
        if (!q.isConsumed && Date.parse(q.expiresAt) <= this.now() && !this.expired.has(q.id)) {
          this.expired.add(q.id);
          void this.refreshQuote(q.id);
        }
    }, 1000);
    this.destroy.onDestroy(() => {
      clearInterval(timer);
      this.alive = false;
      this.generation++;
    });
  }
  private async load(ids: string[]) {
    const version = ++this.generation;
    this.loading.set(true);
    this.error.set('');
    this.quotes.set([]);
    this.quoteRoute.set(ids.length > 0);
    try {
      if (ids.length) {
        if (ids.length > 2) throw new Error('invalid');
        const quotes = await firstValueFrom(forkJoin(ids.map((id) => this.api.quote(id))));
        if (version !== this.generation) return;
        this.quotes.set(quotes);
        this.form.patchValue(quotes[0].deliveryAddress);
      } else {
        await this.cart.refresh();
        if (version !== this.generation) return;
        if (this.cart.error()) this.error.set(this.cart.error());
        if (!this.itemIds.length)
          this.itemIds = this.cart
            .items()
            .filter((i) => i.isValidForCheckout)
            .map((i) => i.id);
      }
    } catch (e) {
      if (version === this.generation) this.error.set(errorMessage(e));
    } finally {
      if (version === this.generation) this.loading.set(false);
    }
  }
  retry() {
    void this.load(
      (this.route.snapshot.queryParamMap.get('quotes') || '').split(',').filter(Boolean),
    );
  }
  async preview() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.sending()) return;
    const address = Object.fromEntries(
      Object.entries(this.form.getRawValue()).map(([k, v]) => [k, v.trim()]),
    ) as unknown as DeliveryAddress;
    if (
      ['recipientName', 'recipientPhone', 'province', 'ward', 'addressLine'].some(
        (k) => !address[k as keyof DeliveryAddress],
      )
    ) {
      this.error.set('Điền đủ các trường nhận hàng, không chỉ khoảng trắng.');
      return;
    }
    if (
      !this.itemIds.length ||
      this.itemIds.some((id) => !this.cart.items().some((i) => i.id === id && i.isValidForCheckout))
    ) {
      this.error.set('Một số dòng hàng đã thay đổi. Hãy quay lại kiểm tra giỏ.');
      return;
    }
    this.sending.set(true);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.api.preview(this.itemIds, address));
      await this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { quotes: result.quotes.map((q) => q.id).join(',') },
        replaceUrl: true,
      });
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      if (this.alive) this.sending.set(false);
    }
  }
  isExpired(q: Quote) {
    return q.isExpired || Date.parse(q.expiresAt) <= this.now();
  }
  remaining(q: Quote) {
    const seconds = Math.max(0, Math.floor((Date.parse(q.expiresAt) - this.now()) / 1000));
    return seconds
      ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
      : 'Đã qua hạn';
  }
  private key(q: Quote) {
    const slot = `kaggri_order_key:${this.auth.currentUser()!.id}:${q.id}`;
    let key = sessionStorage.getItem(slot);
    if (!key) {
      key = crypto.randomUUID();
      sessionStorage.setItem(slot, key);
    }
    return key;
  }
  knownOrder(q: Quote) {
    return sessionStorage.getItem(`kaggri_order_result:${this.auth.currentUser()!.id}:${q.id}`);
  }
  async place(q: Quote) {
    if (
      this.sending() ||
      this.isExpired(q) ||
      q.isConsumed ||
      this.requiresRefresh().includes(q.id)
    )
      return;
    this.sending.set(true);
    this.error.set('');
    try {
      const order = await firstValueFrom(this.orders.create(q.id, this.key(q)));
      sessionStorage.setItem(
        `kaggri_order_result:${this.auth.currentUser()!.id}:${q.id}`,
        order.id,
      );
      await this.cart.refresh();
      const remaining = this.quotes()
        .filter((other) => other.id !== q.id && !other.isConsumed)
        .map((other) => other.id)
        .join(',');
      await this.router.navigate(['/buyer/orders', order.id], {
        queryParams: remaining ? { remainingQuotes: remaining } : {},
      });
    } catch (e) {
      this.error.set(
        errorMessage(e) +
          ((e as { status?: number }).status === 0
            ? ' Đơn có thể đã được tạo. Kiểm tra đơn mua hoặc thử lại để nhận kết quả.'
            : ''),
      );
      const code = (e as { error?: { error?: { code?: string } } }).error?.error?.code;
      if (
        code &&
        [
          'PRODUCT_PRICE_CHANGED',
          'CHECKOUT_REVALIDATION_REQUIRED',
          'INSUFFICIENT_STOCK',
          'VENDOR_NOT_ELIGIBLE',
          'INVALID_CHECKOUT_QUOTE',
        ].includes(code)
      )
        this.requiresRefresh.update((ids) => [...new Set([...ids, q.id])]);
      if ((e as { status?: number }).status !== 0) await this.refreshQuote(q.id);
    } finally {
      if (this.alive) this.sending.set(false);
    }
  }
  private async refreshQuote(id: string) {
    try {
      const q = await firstValueFrom(this.api.quote(id));
      if (this.alive) this.quotes.update((list) => list.map((item) => (item.id === id ? q : item)));
    } catch {
      /* Keep the previous server state; the deadline is informational. */
    }
  }
  edit() {
    const q = this.quotes()[0];
    if (!q) return;
    const items = this.quotes().flatMap((quote) =>
      quote.items.map((item) => item.sourceCartItemId).filter((id): id is string => !!id),
    );
    this.form.patchValue(q.deliveryAddress);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: items.length ? { items: items.join(',') } : {},
      replaceUrl: true,
    });
  }
}

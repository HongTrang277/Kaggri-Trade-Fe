import { TestBed } from '@angular/core/testing';
import { provideHttpClient, HttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Router } from '@angular/router';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import { CartApi, CheckoutApi, OrdersApi } from './trade-api.service';
import { quantityError, errorMessage, label, Cart } from './trade.models';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { CartService } from '../buyer/services/cart.service';

const base = environment.apiUrl;
const empty = (buyerId: string): Cart => ({
  id: 'cart',
  buyerId,
  items: [],
  totalItems: 0,
  totalVendors: 0,
  estimatedMerchandiseSubtotalVnd: 0,
});
describe('Expired authentication', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  const clearSession = vi.fn();
  const navigate = vi.fn();
  beforeEach(() => {
    clearSession.mockClear();
    navigate.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            getRefreshToken: () => 'fixture-refresh',
            clearSession,
            refreshToken: () => client.post(base + '/auth/refresh', {}),
          },
        },
        { provide: Router, useValue: { url: '/buyer/cart', navigate } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });
  afterEach(() => http.verify());
  it('shares one token refresh across simultaneous 401s', () => {
    client.get(base + '/one').subscribe();
    client.get(base + '/two').subscribe();
    http.expectOne(base + '/one').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(base + '/two').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(base + '/auth/refresh').flush({ accessToken: 'new-token' });
    for (const path of ['/one', '/two']) {
      const retry = http.expectOne(base + path);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
      retry.flush({});
    }
    expect(clearSession).not.toHaveBeenCalled();
  });
  it('expires the session after a failed refresh without recursing through logout', () => {
    client.get(base + '/cart').subscribe({ error: () => {} });
    http.expectOne(base + '/cart').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(base + '/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    http.expectNone(base + '/auth/logout');
  });
  it('does not refresh or erase the session on 403 or invalid login', () => {
    client.get(base + '/admin/orders').subscribe({ error: () => {} });
    http.expectOne(base + '/admin/orders').flush({}, { status: 403, statusText: 'Forbidden' });
    client.post(base + '/auth/login', {}).subscribe({ error: () => {} });
    http.expectOne(base + '/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectNone(base + '/auth/refresh');
    expect(clearSession).not.toHaveBeenCalled();
  });
});
describe('Trade API contract', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses cart item UUID for updates, not product ID', () => {
    TestBed.inject(CartApi).update('line-uuid', 2.125).subscribe();
    const req = http.expectOne(base + '/cart/items/line-uuid');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ quantity: 2.125 });
    req.flush({ data: empty('buyer') });
  });
  it('sends only selected cart lines and the supported address to preview', () => {
    const address = {
      recipientName: 'Buyer',
      recipientPhone: '0901234567',
      province: 'Đà Nẵng',
      ward: 'Hải Châu',
      addressLine: '1 Demo',
    };
    TestBed.inject(CheckoutApi).preview(['line-uuid'], address).subscribe();
    const req = http.expectOne(base + '/checkout/preview');
    expect(req.request.body).toEqual({ cartItemIds: ['line-uuid'], deliveryAddress: address });
    req.flush({ data: { quotes: [], totalQuotes: 0 } });
  });
  it('reuses the explicit idempotency key and the same payload on a retry', () => {
    const api = TestBed.inject(OrdersApi);
    for (let i = 0; i < 2; i++) {
      api.create('quote-uuid', 'one-logical-order').subscribe({ error: () => {} });
      const req = http.expectOne(base + '/orders');
      expect(req.request.headers.get('Idempotency-Key')).toBe('one-logical-order');
      expect(req.request.body).toEqual({ checkoutQuoteId: 'quote-uuid' });
      if (!i) req.error(new ProgressEvent('error'));
      else req.flush({ data: { id: 'order' } });
    }
  });
  it('uses actual vendor confirm/reject endpoints', () => {
    const api = TestBed.inject(OrdersApi);
    api.vendorAction('order', 'confirm', { estimatedReadyAt: '2030-01-01T00:00:00Z' }).subscribe();
    const req = http.expectOne(base + '/vendor/orders/order/confirm');
    expect(req.request.method).toBe('POST');
    req.flush({ data: {} });
    api.vendorAction('order', 'reject', { reason: 'Hết nguồn cung' }).subscribe();
    http.expectOne(base + '/vendor/orders/order/reject').flush({ data: {} });
  });
  it('uses admin authorization scope and preserves the cancellation reason', () => {
    TestBed.inject(OrdersApi).cancel('admin', 'order', 'Theo yêu cầu người mua').subscribe();
    const req = http.expectOne(base + '/admin/orders/order/cancel');
    expect(req.request.body).toEqual({ reason: 'Theo yêu cầu người mua' });
    req.flush({ data: {} });
  });
});
describe('Cart ownership', () => {
  const currentUser = signal<{ id: string; role: string } | null>(null);
  let http: HttpTestingController;
  let cart: CartService;
  beforeEach(() => {
    currentUser.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    cart = TestBed.inject(CartService);
    TestBed.tick();
  });
  afterEach(() => http.verify());
  it('does not load a guest or vendor cart', () => {
    expect(cart.items()).toEqual([]);
    currentUser.set({ id: 'vendor', role: 'vendor' });
    TestBed.tick();
    http.expectNone(base + '/cart');
  });
  it('drops late responses from an account that has logged out', async () => {
    currentUser.set({ id: 'buyer-a', role: 'buyer' });
    TestBed.tick();
    const old = http.expectOne(base + '/cart');
    currentUser.set(null);
    TestBed.tick();
    old.flush({ data: { ...empty('buyer-a'), totalItems: 9 } });
    await Promise.resolve();
    expect(cart.data()).toBeNull();
    expect(cart.uniqueProductsCount()).toBe(0);
  });
  it('switches accounts without reusing the previous cart', async () => {
    currentUser.set({ id: 'buyer-a', role: 'buyer' });
    TestBed.tick();
    http.expectOne(base + '/cart').flush({ data: { ...empty('buyer-a'), totalItems: 2 } });
    await Promise.resolve();
    expect(cart.uniqueProductsCount()).toBe(2);
    currentUser.set({ id: 'buyer-b', role: 'buyer' });
    TestBed.tick();
    expect(cart.data()).toBeNull();
    http.expectOne(base + '/cart').flush({ data: empty('buyer-b') });
    await Promise.resolve();
    expect(cart.data()?.buyerId).toBe('buyer-b');
  });
  it('clears the old cart before a new-account mutation, even before effects run', async () => {
    currentUser.set({ id: 'buyer-a', role: 'buyer' });
    TestBed.tick();
    http.expectOne(base + '/cart').flush({ data: { ...empty('buyer-a'), totalItems: 9 } });
    await Promise.resolve();
    currentUser.set({ id: 'buyer-b', role: 'buyer' });
    const mutation = cart.add('product', 1);
    expect(cart.data()).toBeNull();
    http.expectOne(base + '/cart/items').flush({ data: empty('buyer-b') });
    await mutation;
    TestBed.tick();
    expect(cart.data()?.buyerId).toBe('buyer-b');
  });
  it('does not let a background refresh invalidate an in-flight cart mutation', async () => {
    currentUser.set({ id: 'buyer-a', role: 'buyer' });
    TestBed.tick();
    http.expectOne(base + '/cart').flush({ data: empty('buyer-a') });
    await Promise.resolve();
    const mutation = cart.add('product', 1);
    await cart.refresh();
    http.expectNone(base + '/cart');
    http.expectOne(base + '/cart/items').flush({ data: { ...empty('buyer-a'), totalItems: 1 } });
    await mutation;
    expect(cart.busy()).toBe(false);
    expect(cart.uniqueProductsCount()).toBe(1);
  });
  it('blocks duplicate add submissions and never retries a failed additive request', async () => {
    currentUser.set({ id: 'buyer-a', role: 'buyer' });
    TestBed.tick();
    http.expectOne(base + '/cart').flush({ data: empty('buyer-a') });
    await Promise.resolve();
    const first = cart.add('product', 2);
    const second = await cart.add('product', 2);
    expect(second).toBeNull();
    const req = http.expectOne(base + '/cart/items');
    req.error(new ProgressEvent('error'));
    await first;
    expect(cart.busy()).toBe(false);
    expect(cart.error()).toContain('Chưa kết nối');
    http.expectNone(base + '/cart/items');
  });
});
describe('Trade UX rules', () => {
  it.each([
    [0, 'KG', 1],
    [-1, 'KG', 1],
    [1.0011, 'KG', 1],
    [1.5, 'BOX', 1],
    [2, 'KG', 5],
  ] as const)('rejects unsupported quantity %s %s', (qty, saleUnit, moq) =>
    expect(quantityError(qty, saleUnit, moq)).not.toBe(''),
  );
  it.each([
    [1.125, 'KG', 1],
    [2, 'BOX', 1],
    [0.001, 'KG', 0.001],
  ] as const)('accepts %s %s', (qty, saleUnit, moq) =>
    expect(quantityError(qty, saleUnit, moq)).toBe(''),
  );
  it('does not label refund required as refunded', () => {
    expect(label('REFUND_REQUIRED')).toBe('Cần xử lý hoàn tiền');
    expect(label('REFUNDED')).toBe('Đã hoàn tiền');
  });
  it('explains stale price and authorization errors', () => {
    expect(errorMessage({ error: { error: { code: 'PRODUCT_PRICE_CHANGED' } } })).toContain(
      'báo giá mới',
    );
    expect(errorMessage({ status: 403 })).toContain('không có quyền');
  });
});

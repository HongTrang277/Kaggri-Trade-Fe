import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { beforeEach, afterEach, describe, it, expect } from 'vitest';
import { PaymentsApi, paymentLabel } from './payments-api.service';
import { environment } from '../../../environments/environment';

describe('Payment API contracts', () => {
  let api: PaymentsApi, http: HttpTestingController;
  const base = environment.apiUrl;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PaymentsApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('initiates without a client amount and keeps the supplied retry key', () => {
    for (let i = 0; i < 2; i++) {
      api.initiate('order', 'stable-key').subscribe();
      const r = http.expectOne(base + '/payments/orders/order/initiate');
      expect(r.request.body).toEqual({});
      expect(r.request.headers.get('Idempotency-Key')).toBe('stable-key');
      r.flush({ data: { attemptId: 'attempt' } });
    }
  });
  it('requests full refunds with a reason and no client-controlled amount', () => {
    api.refund('payment', 'Hủy đơn', 'refund-key').subscribe();
    const r = http.expectOne(base + '/admin/payments/payment/refunds');
    expect(r.request.body).toEqual({ reason: 'Hủy đơn' });
    expect(r.request.headers.get('Idempotency-Key')).toBe('refund-key');
    r.flush({ data: {} });
  });
  it('passes false reconciliation filters and pagination to BE', () => {
    api.list({ page: 2, requiresReconciliation: 'false', status: 'PAID' }).subscribe();
    const r = http.expectOne((r) => r.url === base + '/admin/payments');
    expect(r.request.params.get('requiresReconciliation')).toBe('false');
    expect(r.request.params.get('page')).toBe('2');
    r.flush({ data: {} });
  });
  it('separates simulation, refund retry and reconciliation endpoints', () => {
    api.resolve('attempt', 'FAILURE').subscribe();
    const simulation = http.expectOne(base + '/dev/mock-payments/attempt/resolve');
    expect(simulation.request.body).toEqual({ result: 'FAILURE' });
    simulation.flush({ data: {} });
    api.retry('refund').subscribe();
    http.expectOne(base + '/admin/payments/refunds/refund/retry').flush({ data: {} });
    api.reconcile('payment', 'Đã kiểm tra').subscribe();
    const r = http.expectOne(base + '/admin/payments/payment/reconcile');
    expect(r.request.body).toEqual({ reason: 'Đã kiểm tra' });
    r.flush({ data: {} });
  });
  it('distinguishes refunds due, completed refunds and vendor allocations', () => {
    expect(paymentLabel('REFUND_REQUIRED')).toBe('Cần hoàn tiền');
    expect(paymentLabel('REFUNDED')).toBe('Đã hoàn tiền');
    expect(paymentLabel('FAILED')).toBe('Thất bại');
  });
});

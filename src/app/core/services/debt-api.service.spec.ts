import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { DebtApiService } from './debt-api.service';

describe('DebtApiService', () => {
  let service: DebtApiService;
  let httpMock: HttpTestingController;
  const baseUrl = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DebtApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('unwraps { data, meta } for buyer credit account and checkout payment options', () => {
    const accountPayload = {
      id: 'ca-1',
      status: 'ACTIVE',
      applicationStatus: 'APPROVED',
      creditLimitVnd: 50_000_000,
      outstandingAmountVnd: 0,
      reservedAmountVnd: 0,
      availableCreditVnd: 50_000_000,
      overdueAmountVnd: 0,
      policy: null,
      blockedReasons: [],
      allowedActions: ['CHECKOUT'],
      version: 1,
    };

    let actualAccount: any;
    service.getBuyerCreditAccount().subscribe((res) => (actualAccount = res));
    const req1 = httpMock.expectOne(`${baseUrl}/buyer/credit-account`);
    expect(req1.request.method).toBe('GET');
    req1.flush({ data: accountPayload, meta: { requestId: 'req-1' } });
    expect(actualAccount).toEqual(accountPayload);

    const optionsPayload = {
      checkoutQuoteId: 'q-1',
      goodsAmountVnd: 10_000_000,
      shippingFeeVnd: 500_000,
      totalVnd: 10_500_000,
      availableCreditVnd: 50_000_000,
      expiresAt: '2026-11-27T15:00:00.000Z',
      options: [],
    };
    let actualOpts: any;
    service.getCheckoutPaymentOptions('q-1').subscribe((res) => (actualOpts = res));
    const req2 = httpMock.expectOne(`${baseUrl}/buyer/checkout/payment-options`);
    expect(req2.request.method).toBe('POST');
    expect(req2.request.body).toEqual({ checkoutQuoteId: 'q-1' });
    req2.flush({ data: optionsPayload, meta: {} });
    expect(actualOpts).toEqual(optionsPayload);
  });

  it('passes non-empty query params on listBuyerDebts and unwraps pagination data', () => {
    const pageData = { items: [], total: 0, page: 2, limit: 10, totalPages: 1 };
    let actual: any;

    service
      .listBuyerDebts({
        dueStatus: 'OVERDUE',
        paymentStatus: 'UNPAID',
        status: '',
        vendorOrderId: undefined,
        page: 2,
        limit: 10,
      })
      .subscribe((res) => (actual = res));

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${baseUrl}/buyer/debts` &&
        r.params.get('dueStatus') === 'OVERDUE' &&
        r.params.get('paymentStatus') === 'UNPAID' &&
        r.params.get('page') === '2' &&
        r.params.get('limit') === '10' &&
        !r.params.has('status') &&
        !r.params.has('vendorOrderId'),
    );
    expect(req.request.method).toBe('GET');
    req.flush({ data: pageData, meta: {} });
    expect(actual).toEqual(pageData);
  });

  it('sends explicit or auto-generated Idempotency-Key header on createDebtPayment', () => {
    const payload = {
      purpose: 'RECEIPT_BALANCE' as const,
      strategy: 'SELECTED' as const,
      amountVnd: 7_000_000,
      receivableIds: ['ar-1'],
      provider: 'MOCK' as const,
    };

    let res1: any;
    service.createDebtPayment(payload, 'custom-key-123').subscribe((r) => (res1 = r));
    const req1 = httpMock.expectOne(`${baseUrl}/buyer/debt-payments`);
    expect(req1.request.method).toBe('POST');
    expect(req1.request.headers.get('Idempotency-Key')).toBe('custom-key-123');
    expect(req1.request.body).toEqual(payload);
    req1.flush({ data: { id: 'dp-1', status: 'PENDING' }, meta: {} });
    expect(res1).toEqual({ id: 'dp-1', status: 'PENDING' });

    let res2: any;
    service.createDebtPayment(payload).subscribe((r) => (res2 = r));
    const req2 = httpMock.expectOne(`${baseUrl}/buyer/debt-payments`);
    expect(req2.request.method).toBe('POST');
    const autoKey = req2.request.headers.get('Idempotency-Key');
    expect(autoKey).toBeTruthy();
    expect(autoKey!.length).toBeGreaterThan(8);
    req2.flush({ data: { id: 'dp-2', status: 'PENDING' }, meta: {} });
    expect(res2).toEqual({ id: 'dp-2', status: 'PENDING' });
  });

  it('passes type query param on getAdminDebtAging and unwraps aging report', () => {
    const agingReport = { type: 'AR', asOf: '2026-11-27T00:00:00Z', totalAmountVnd: 7_000_000, buckets: [] };
    let actual: any;

    service.getAdminDebtAging('AR').subscribe((r) => (actual = r));
    const req = httpMock.expectOne(
      (r) => r.url === `${baseUrl}/admin/debts/aging` && r.params.get('type') === 'AR',
    );
    expect(req.request.method).toBe('GET');
    req.flush({ data: agingReport, meta: {} });
    expect(actual).toEqual(agingReport);
  });

  it('sends Idempotency-Key header on initiateAdminPayout and supports reconcileAdminPayout', () => {
    let payoutRes: any;
    service
      .initiateAdminPayout('set-1', { revision: 2, amountVnd: 7_000_000 }, 'payout-key-1')
      .subscribe((r) => (payoutRes = r));

    const req1 = httpMock.expectOne(`${baseUrl}/admin/settlements/set-1/payout`);
    expect(req1.request.method).toBe('POST');
    expect(req1.request.headers.get('Idempotency-Key')).toBe('payout-key-1');
    expect(req1.request.body).toEqual({ revision: 2, amountVnd: 7_000_000 });
    req1.flush({ data: { id: 'po-1', status: 'PROCESSING' }, meta: {} });
    expect(payoutRes).toEqual({ id: 'po-1', status: 'PROCESSING' });

    // Auto-generated key when omitted
    service.initiateAdminPayout('set-1', { revision: 2 }).subscribe();
    const req2 = httpMock.expectOne(`${baseUrl}/admin/settlements/set-1/payout`);
    expect(req2.request.headers.get('Idempotency-Key')).toBeTruthy();
    req2.flush({ data: { id: 'po-2', status: 'PROCESSING' }, meta: {} });

    // Reconcile payout
    let recRes: any;
    service
      .reconcileAdminPayout('po-1', {
        version: 1,
        outcome: 'REVERSED',
        reason: 'Bank bounced',
      })
      .subscribe((r) => (recRes = r));
    const req3 = httpMock.expectOne(`${baseUrl}/admin/payouts/po-1/reconcile`);
    expect(req3.request.method).toBe('POST');
    expect(req3.request.body).toEqual({
      version: 1,
      outcome: 'REVERSED',
      reason: 'Bank bounced',
    });
    req3.flush({ data: { id: 'po-1', status: 'REVERSED' }, meta: {} });
    expect(recRes).toEqual({ id: 'po-1', status: 'REVERSED' });
  });

  it('uses PATCH on updateAdminCreditAccount and updateAdminCreditBudget, and handles blob CSV downloads', () => {
    service
      .updateAdminCreditAccount('ca-1', { version: 1, action: 'SUSPEND', reason: 'Overdue' })
      .subscribe();
    const reqAcc = httpMock.expectOne(`${baseUrl}/admin/credit-accounts/ca-1`);
    expect(reqAcc.request.method).toBe('PATCH');
    reqAcc.flush({ data: { id: 'ca-1', status: 'SUSPENDED' }, meta: {} });

    service
      .updateAdminCreditBudget({ version: 2, limitAmountVnd: 200_000_000, enabled: true, reason: 'Scale' })
      .subscribe();
    const reqBudget = httpMock.expectOne(`${baseUrl}/admin/credit-budget`);
    expect(reqBudget.request.method).toBe('PATCH');
    reqBudget.flush({ data: { id: 'b-1', limitAmountVnd: 200_000_000 }, meta: {} });

    let csvBlob: Blob | undefined;
    service.downloadBuyerStatementCsv({ from: '2026-11-01', to: '2026-11-30' }).subscribe((b) => (csvBlob = b));
    const reqCsv = httpMock.expectOne(
      (r) =>
        r.url === `${baseUrl}/buyer/debt-statements` &&
        r.params.get('format') === 'csv' &&
        r.params.get('from') === '2026-11-01' &&
        r.params.get('to') === '2026-11-30',
    );
    expect(reqCsv.request.responseType).toBe('blob');
    reqCsv.flush(new Blob(['col1,col2'], { type: 'text/csv' }));
    expect(csvBlob).toBeInstanceOf(Blob);
  });
});

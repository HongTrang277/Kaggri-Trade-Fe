// HTTP fixtures only. No requests reach a real database.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.UI_BASE_URL || 'http://localhost:4200';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const expiry = () => new Date(Date.now() + 600000).toISOString();
const initial = () => ({
  id: id(1),
  orderNumber: 'PO-PAYMENT-TEST',
  buyerId: id(2),
  checkoutType: 'IN_STOCK',
  status: 'PENDING_PAYMENT',
  paymentStatus: 'PENDING',
  totalVnd: 54000,
  paymentExpiresAt: expiry(),
  vendorOrders: [],
});
(async () => {
  const executablePath =
    process.env.BROWSER_EXECUTABLE ||
    (fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
      : undefined);
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  const context = await browser.newContext();
  let order = initial(),
    attempts = [],
    transactions = [],
    payStatus = 'UNPAID',
    initiated = false;
  let keys = [],
    lost = true,
    failure = '',
    refunded = false,
    refundLost = true,
    refundKeys = [];
  let recon = true,
    refundAttempts = 0;
  const detail = () => ({
    id: id(3),
    orderId: id(1),
    buyerId: id(2),
    orderNumber: order.orderNumber,
    amountVnd: 54000,
    currency: 'VND',
    status: refunded ? 'REFUNDED' : 'REFUND_REQUIRED',
    orderStatus: 'CANCELLED',
    orderPaymentStatus: refunded ? 'REFUNDED' : 'REFUND_REQUIRED',
    createdAt: new Date().toISOString(),
    paidAt: new Date().toISOString(),
    requiresReconciliation: recon,
    reconciliationReason: 'LATE_SUCCESS_ORDER_NOT_PAYABLE',
    financialSummary: {
      capturedVnd: 54000,
      refundedVnd: refunded ? 54000 : 0,
      pendingRefundVnd: 0,
      remainingRefundableVnd: refunded ? 0 : 54000,
      heldForFulfillmentVnd: 0,
    },
    attempts,
    transactions,
    allocations: [],
    events: [],
    auditTrail: [
      {
        id: id(7),
        action: 'PAYMENT_SUCCEEDED',
        actorType: 'SYSTEM',
        previousStatus: 'PENDING',
        nextStatus: 'PAID',
        occurredAt: new Date().toISOString(),
        metadata: null,
      },
    ],
    refunds: refunded
      ? [
          {
            id: id(8),
            paymentId: id(3),
            amountVnd: 54000,
            reason: 'Hủy đơn',
            status: 'SUCCEEDED',
            requestedAt: new Date().toISOString(),
            executionCount: 1,
            allocations: [],
          },
        ]
      : [],
  });
  await context.route('**/api/v1/**', async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.replace('/api/v1', ''),
      method = req.method();
    const ok = (data) => route.fulfill({ json: { data } });
    const bad = (status, code) =>
      route.fulfill({ status, json: { error: { code, message: code } } });
    if (path === '/cart') return ok({ items: [], totalItems: 0 });
    if (path === '/categories') return ok([]);
    if (path === '/auth/logout') return ok({});
    if (path === '/orders/' + id(1)) return ok(order);
    if (path === '/payments/orders/' + id(1) && method === 'GET') {
      if (failure)
        return bad(Number(failure), failure === '403' ? 'FORBIDDEN' : 'PAYMENT_NOT_FOUND');
      return ok({
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentId: initiated ? id(3) : null,
        status: payStatus,
        amountVnd: 54000,
        currency: 'VND',
        provider: initiated ? 'MOCK' : null,
        paidAt: payStatus === 'PAID' ? new Date().toISOString() : null,
        paymentExpiresAt: order.paymentExpiresAt,
        remainingSeconds: 600,
        refund: { refundedVnd: 0, pendingRefundVnd: 0 },
      });
    }
    if (path.endsWith('/initiate')) {
      keys.push(req.headers()['idempotency-key']);
      assert.deepEqual(req.postDataJSON(), {});
      if (lost) {
        lost = false;
        return route.abort('failed');
      }
      initiated = true;
      payStatus = 'PENDING';
      if (!attempts.length || attempts[0].status !== 'PENDING')
        attempts.unshift({
          id: id(10 + attempts.length),
          provider: 'MOCK',
          paymentReference: 'mock-test',
          status: 'PENDING',
          amountVnd: 54000,
          expiresAt: expiry(),
          createdAt: new Date().toISOString(),
          failureCode: null,
        });
      return ok({
        paymentId: id(3),
        attemptId: attempts[0].id,
        orderId: order.id,
        provider: 'MOCK',
        amountVnd: 54000,
        currency: 'VND',
        status: 'PENDING',
        expiresAt: expiry(),
      });
    }
    if (path.endsWith('/attempts')) return ok(attempts);
    if (path.endsWith('/transactions')) return ok(transactions);
    if (path.endsWith('/resolve')) {
      const result = req.postDataJSON().result;
      attempts[0].status =
        result === 'SUCCESS'
          ? 'SUCCEEDED'
          : result === 'FAILURE'
            ? 'FAILED'
            : result === 'EXPIRED'
              ? 'EXPIRED'
              : 'PENDING';
      payStatus = result === 'SUCCESS' ? 'PAID' : result === 'PENDING' ? 'PENDING' : 'UNPAID';
      if (result === 'SUCCESS') {
        order.status = 'PAID';
        order.paymentStatus = 'SUCCEEDED';
        transactions.push({
          id: id(20),
          providerTransactionId: 'mock-txn-test',
          transactionType: 'PAYMENT_CAPTURE',
          status: 'SUCCEEDED',
          amountVnd: 54000,
          occurredAt: new Date().toISOString(),
        });
      }
      return ok({ outcome: result === 'SUCCESS' ? 'CAPTURED' : result });
    }
    if (path === '/admin/payments')
      return ok({ items: [detail()], page: 1, total: 1, totalPages: 1, limit: 20 });
    if (path === '/admin/payments/' + id(3)) return ok(detail());
    if (path.endsWith('/reconcile')) {
      assert.ok(req.postDataJSON().reason);
      recon = false;
      return ok(detail());
    }
    if (path.endsWith('/refunds')) {
      refundKeys.push(req.headers()['idempotency-key']);
      refundAttempts++;
      assert.deepEqual(Object.keys(req.postDataJSON()), ['reason']);
      if (refundLost) {
        refundLost = false;
        return route.abort('failed');
      }
      refunded = true;
      return ok(detail().refunds[0]);
    }
    return bad(404, 'NOT_FOUND');
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  async function login(role) {
    await page.goto(base + '/auth/login');
    await page.evaluate(
      ({ role, userId }) => {
        sessionStorage.setItem('kaggri_access_token', 'fixture');
        sessionStorage.setItem(
          'kaggri_auth_user',
          JSON.stringify({
            id: userId,
            role,
            fullName: 'Kiểm thử thanh toán',
            email: 'test@example.test',
          }),
        );
      },
      { role, userId: id(role === 'buyer' ? 2 : 99) },
    );
  }
  try {
    await login('buyer');
    const url = base + '/buyer/orders/' + id(1) + '/payment';
    await page.goto(url);
    await page.getByRole('button', { name: 'Thanh toán mô phỏng', exact: true }).click();
    await page.getByRole('alert').waitFor();
    await page.getByRole('button', { name: 'Thanh toán mô phỏng', exact: true }).click();
    await page.getByText('Công cụ thử nghiệm', { exact: true }).click();
    assert.equal(keys[0], keys[1], 'ambiguous initiation retries keep the key');
    await page.getByRole('button', { name: 'Mô phỏng thất bại', exact: true }).click();
    await page.getByRole('button', { name: 'Thử thanh toán lại', exact: true }).click();
    await page.getByText('Công cụ thử nghiệm', { exact: true }).click();
    assert.notEqual(keys[1], keys[2], 'known failed attempt permits a new key');
    await page.getByRole('button', { name: 'Mô phỏng thành công', exact: true }).click();
    await page.getByText('Đã thanh toán', { exact: true }).waitFor();
    assert.equal(transactions.length, 1);
    await page.reload();
    await page.getByText('Đã thanh toán', { exact: true }).waitFor();
    fs.mkdirSync('test-results/payments', { recursive: true });
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        true,
        'buyer overflow ' + width,
      );
      if (width === 390)
        await page.screenshot({ path: 'test-results/payments/buyer-mobile.png', fullPage: true });
    }
    failure = '403';
    await page.reload();
    await page.getByRole('alert').waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Thanh toán mô phỏng', exact: true }).count(),
      0,
    );
    failure = '';
    order = { ...initial(), checkoutType: 'PREORDER', status: 'AWAITING_VENDOR_CONFIRMATION' };
    payStatus = 'UNPAID';
    initiated = false;
    attempts = [];
    await page.reload();
    await page.getByText('Chờ tất cả nhà vườn xác nhận nguồn hàng trước khi thanh toán.').waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Thanh toán mô phỏng', exact: true }).count(),
      0,
    );
    order = { ...initial(), paymentExpiresAt: new Date(Date.now() - 10000).toISOString() };
    await page.reload();
    await page.getByText(/Đã qua hạn thanh toán/).waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Thanh toán mô phỏng', exact: true }).count(),
      0,
    );
    await login('admin');
    await page.goto(base + '/admin/payments');
    await page.getByRole('link', { name: order.orderNumber, exact: true }).click();
    await page.getByRole('button', { name: 'Ghi kết luận', exact: true }).click();
    await page.getByLabel('Lý do và kết luận xử lý').fill('Đã kiểm tra khoản tiền về muộn');
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.getByText(/Đã ghi nhận kết luận đối soát/).waitFor();
    await page.getByRole('button', { name: 'Hoàn phần tiền còn lại', exact: true }).click();
    await page.getByLabel('Lý do hoàn tiền').fill('Hủy đơn');
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.getByRole('alert').waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Hoàn phần tiền còn lại', exact: true }).click();
    assert.equal(await page.getByLabel('Lý do hoàn tiền').inputValue(), 'Hủy đơn');
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.getByText('Đã hoàn tiền', { exact: true }).waitFor();
    assert.equal(refundKeys[0], refundKeys[1]);
    assert.equal(refundAttempts, 2);
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        true,
        'admin overflow ' + width,
      );
    }
    await page.screenshot({ path: 'test-results/payments/admin-desktop.png', fullPage: true });
    assert.deepEqual(errors, []);
    console.log(
      'PASS payment UI: initiation retry keys, failure/new attempt/success, refresh, preorder, expiry, 403, admin reconciliation/refund retry, responsive 360–1440.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

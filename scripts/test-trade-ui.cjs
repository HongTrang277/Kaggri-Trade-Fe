// HTTP fixtures only: this suite never writes to a real backend/database.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:4200';
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const buyer = {
  id: uuid(1),
  email: 'fixture.buyer@example.test',
  fullName: 'Người mua kiểm thử',
  role: 'buyer',
  phone: '0901234567',
};
const address = {
  recipientName: buyer.fullName,
  recipientPhone: buyer.phone,
  province: 'Đà Nẵng',
  ward: 'Hải Châu',
  addressLine: '1 Đường kiểm thử',
};
const line = (n, type = 'IN_STOCK') => ({
  id: uuid(n),
  productId: uuid(n + 100),
  productName: n === 11 ? 'Cà chua kiểm thử' : 'Cam kiểm thử',
  slug: 'fixture-' + n,
  mainImageUrl: null,
  saleUnit: 'KG',
  unitPriceVnd: 12000,
  minimumOrderQuantity: 1,
  quantity: 2,
  lineSubtotalVnd: 24000,
  vendor: { id: uuid(n + 200), displayName: 'Nhà vườn ' + n },
  availableQuantity: type === 'IN_STOCK' ? 100 : 0,
  preorderEnabled: true,
  preorderLeadDays: 3,
  availability: type,
  isValidForCheckout: true,
  validationIssues: [],
});
const product = {
  id: uuid(111),
  vendorId: uuid(211),
  name: 'Cà chua kiểm thử',
  slug: 'fixture-11',
  sku: 'FIX-11',
  category: { id: uuid(70), name: 'Rau củ' },
  saleUnit: 'KG',
  unitPriceVnd: 12000,
  minimumOrderQuantity: 1,
  originProvince: 'Đà Nẵng',
  images: [],
  inventory: { availableQuantity: 100, availability: 'IN_STOCK' },
  vendor: { id: uuid(211), displayName: 'Nhà vườn 11' },
};
const initialOrder = (id, status = 'PENDING_PAYMENT') => ({
  id,
  orderNumber: 'PO-FIXTURE-' + id.slice(-2),
  buyerId: buyer.id,
  checkoutType: 'IN_STOCK',
  status,
  paymentStatus: status === 'PAID' ? 'SUCCEEDED' : 'PENDING',
  merchandiseSubtotalVnd: 24000,
  shippingFeeVnd: 30000,
  totalVnd: 54000,
  deliveryAddress: address,
  paymentExpiresAt: new Date(Date.now() + 600000).toISOString(),
  createdAt: new Date().toISOString(),
  vendorOrders: [
    {
      id: uuid(61),
      orderNumber: 'VO-FIXTURE-01',
      vendorId: uuid(211),
      vendorDisplayName: 'Nhà vườn 11',
      status: status === 'PAID' ? 'PAID' : 'PENDING_PAYMENT',
      merchandiseSubtotalVnd: 24000,
      shippingFeeVnd: 30000,
      totalVnd: 54000,
      items: [
        {
          id: uuid(62),
          productId: product.id,
          productNameSnapshot: product.name,
          saleUnitSnapshot: 'KG',
          unitPriceVnd: 12000,
          quantity: 2,
          lineSubtotalVnd: 24000,
        },
      ],
    },
  ],
});
async function main() {
  const executablePath =
    process.env.BROWSER_EXECUTABLE ||
    (process.platform === 'win32' &&
    fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
      : undefined);
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  let items = [
    line(11),
    line(12, 'PREORDER'),
    {
      ...line(13),
      isValidForCheckout: false,
      validationIssues: ['MINIMUM_ORDER_QUANTITY_NOT_MET'],
      minimumOrderQuantity: 3,
    },
  ];
  let quotes = [];
  let orders = [];
  let failCreate = true;
  const keys = [];
  const actions = [];
  let networkError = '';
  const cart = () => ({
    id: uuid(2),
    buyerId: buyer.id,
    items,
    totalItems: items.length,
    totalVendors: items.length,
    estimatedMerchandiseSubtotalVnd: items
      .filter((i) => i.isValidForCheckout)
      .reduce((n, i) => n + i.lineSubtotalVnd, 0),
  });
  const pageData = (items) => ({ items, total: items.length, page: 1, limit: 20, totalPages: 1 });
  const context = await browser.newContext();
  fs.mkdirSync('test-results/trade', { recursive: true });
  await context.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace('/api/v1', '');
    const method = req.method();
    const body = req.postDataJSON();
    const ok = (data) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data, meta: { requestId: 'fixture' } }),
      });
    const bad = (status, code) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code, message: code }, meta: { requestId: 'fixture' } }),
      });
    if (path === '/auth/login')
      return ok({ accessToken: 'fixture-access', refreshToken: 'fixture-refresh', user: buyer });
    if (path === '/auth/logout') return ok({ message: 'ok' });
    if (path === '/categories') return ok([product.category]);
    if (path === '/products')
      return ok({ items: [product], pagination: { page: 1, limit: 100, total: 1, pages: 1 } });
    if (path.startsWith('/products/')) return ok(product);
    if (path === '/cart' && method === 'GET') {
      if (networkError) return bad(403, 'FORBIDDEN');
      return ok(cart());
    }
    if (path === '/cart/items' && method === 'POST') {
      const item = items.find((i) => i.productId === body.productId);
      if (item) {
        item.quantity += body.quantity;
        item.lineSubtotalVnd = item.quantity * item.unitPriceVnd;
      } else
        items.push({
          ...line(11),
          quantity: body.quantity,
          lineSubtotalVnd: body.quantity * 12000,
        });
      return ok(cart());
    }
    if (path.startsWith('/cart/items/') && method === 'PATCH') {
      const item = items.find((i) => i.id === path.split('/').pop());
      assert(item);
      item.quantity = body.quantity;
      item.lineSubtotalVnd = item.quantity * item.unitPriceVnd;
      return ok(cart());
    }
    if (path.startsWith('/cart/items/') && method === 'DELETE') {
      items = items.filter((i) => i.id !== path.split('/').pop());
      return ok(cart());
    }
    if (path === '/checkout/preview') {
      const selected = items.filter((i) => body.cartItemIds.includes(i.id));
      assert(selected.every((i) => i.isValidForCheckout));
      assert(!body.cartItemIds.includes(uuid(13)));
      quotes = ['IN_STOCK', 'PREORDER']
        .filter((type) => selected.some((i) => i.availability === type))
        .map((type, index) => {
          const quoteItems = selected
            .filter((i) => i.availability === type)
            .map((i) => ({
              id: uuid(30 + index),
              productId: i.productId,
              vendorId: i.vendor.id,
              productNameSnapshot: i.productName,
              saleUnitSnapshot: i.saleUnit,
              unitPriceVnd: i.unitPriceVnd,
              quantity: i.quantity,
              lineSubtotalVnd: i.lineSubtotalVnd,
              minimumOrderQuantitySnapshot: i.minimumOrderQuantity,
              sourceCartItemId: i.id,
            }));
          const subtotal = quoteItems.reduce((n, i) => n + i.lineSubtotalVnd, 0);
          return {
            id: uuid(40 + index),
            buyerId: buyer.id,
            checkoutType: type,
            deliveryAddress: body.deliveryAddress,
            merchandiseSubtotalVnd: subtotal,
            shippingFeeVnd: 30000,
            totalVnd: subtotal + 30000,
            expiresAt: new Date(Date.now() + 600000).toISOString(),
            consumedAt: null,
            isExpired: false,
            isConsumed: false,
            items: quoteItems,
            vendorGroups: [
              {
                id: uuid(50 + index),
                vendorId: quoteItems[0].vendorId,
                vendorDisplayName: 'Nhà vườn kiểm thử',
                merchandiseSubtotalVnd: subtotal,
                shippingFeeVnd: 30000,
                totalVnd: subtotal + 30000,
                items: quoteItems,
              },
            ],
          };
        });
      return ok({ quotes, totalQuotes: quotes.length });
    }
    if (path === '/checkout/quotes') return ok(pageData(quotes));
    if (path.startsWith('/checkout/quotes/')) {
      const q = quotes.find((q) => q.id === path.split('/').pop());
      return q ? ok(q) : bad(404, 'CHECKOUT_QUOTE_NOT_FOUND');
    }
    if (path === '/orders' && method === 'POST') {
      if (body.checkoutQuoteId === uuid(45)) return bad(409, 'PRODUCT_PRICE_CHANGED');
      const key = req.headers()['idempotency-key'];
      assert(key);
      keys.push(key);
      let order = orders.find((o) => o.key === key);
      if (!order) {
        const q = quotes.find((q) => q.id === body.checkoutQuoteId);
        assert(q && !q.isConsumed);
        order = { ...initialOrder(uuid(80 + orders.length)), checkoutType: q.checkoutType, key };
        orders.push(order);
        q.isConsumed = true;
        q.consumedAt = new Date().toISOString();
        items = items.filter((i) => !q.items.some((qi) => qi.sourceCartItemId === i.id));
      }
      if (failCreate) {
        failCreate = false;
        return route.abort('failed');
      }
      return ok(order);
    }
    if (path === '/orders' || path === '/admin/orders') return ok(pageData(orders));
    const match = path.match(/^\/(?:admin\/)?orders\/([^/]+)(?:\/(history|cancel))?$/);
    if (match) {
      const order = orders.find((o) => o.id === match[1]);
      if (!order) return bad(404, 'ORDER_NOT_FOUND');
      if (match[2] === 'history')
        return ok([
          {
            id: uuid(99),
            actorType: 'SYSTEM',
            previousStatus: '',
            newStatus: order.status,
            createdAt: order.createdAt,
          },
        ]);
      if (match[2] === 'cancel') {
        order.status = 'CANCELLED';
        if (order.paymentStatus === 'SUCCEEDED') order.paymentStatus = 'REFUND_REQUIRED';
      }
      return ok(order);
    }
    if (path === '/vendor/orders') return ok(pageData(orders.flatMap((o) => o.vendorOrders)));
    if (path.startsWith('/vendor/orders/')) {
      const bits = path.split('/');
      const order = orders.flatMap((o) => o.vendorOrders).find((v) => v.id === bits[3]);
      if (!order) return bad(404, 'ORDER_NOT_FOUND');
      if (bits[4]) {
        actions.push({ action: bits[4], body });
        order.status = {
          confirm: 'CONFIRMED',
          reject: 'CANCELLED',
          prepare: 'PREPARING',
          'ready-to-ship': 'READY_TO_SHIP',
          'allocate-stock': order.status,
        }[bits[4]];
      }
      return ok(order);
    }
    throw new Error('Unexpected fixture API ' + method + ' ' + path);
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const session = async (role) => {
    await page.goto(base + '/auth/login');
    await page.evaluate(
      ({ buyer, role }) => {
        sessionStorage.setItem('kaggri_access_token', 'fixture-access');
        sessionStorage.setItem('kaggri_refresh_token', 'fixture-refresh');
        sessionStorage.setItem(
          'kaggri_auth_user',
          JSON.stringify({ ...buyer, id: role === 'buyer' ? buyer.id : role, role }),
        );
      },
      { buyer, role },
    );
  };
  try {
    // Guest login continuation adds exactly once and selects only that line for Buy now.
    await page.goto(base + '/buyer/catalog');
    await page.locator('.buy-button').first().click();
    await page.waitForURL('**/auth/login**');
    assert(await page.evaluate(() => !!sessionStorage.getItem('kaggri_purchase_intent')));
    await page.locator('input[type=email]').fill(buyer.email);
    await page.locator('input[type=password]').fill('FixturePass123!');
    await page.locator('button[type=submit]').click();
    await page.waitForURL('**/buyer/checkout?items=*');
    assert.equal(items.find((i) => i.id === uuid(11)).quantity, 3);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('kaggri_purchase_intent')), null);
    await page.goto(base + '/buyer/cart');
    await page.locator('.cart-row').first().waitFor();
    assert.equal(
      await page.locator('.commerce').evaluate((el) => getComputedStyle(el).maxWidth),
      '1216px',
      'Trade stylesheet must be loaded',
    );
    await page.screenshot({ path: 'test-results/trade/cart-desktop.png', fullPage: true });
    assert.equal(await page.locator('.cart-row').count(), 3);
    assert.equal(
      await page
        .getByRole('checkbox', { name: 'Chọn Cam kiểm thử', exact: true })
        .last()
        .isEnabled(),
      false,
    );
    const qty = page.getByRole('spinbutton', { name: 'Số lượng Cà chua kiểm thử' });
    await qty.fill('0');
    await page.getByRole('button', { name: 'Lưu số lượng' }).first().click();
    await page.getByRole('alert').filter({ hasText: 'lớn hơn 0' }).waitFor();
    assert.equal(items[0].quantity, 3);
    await qty.fill('2.125');
    await page.getByRole('button', { name: 'Lưu số lượng' }).first().click();
    await page.waitForFunction(() =>
      document.querySelector('.line-total')?.textContent.includes('25.500'),
    );
    await page.getByRole('button', { name: /Tiếp tục ·/ }).click();
    await page.waitForURL('**/buyer/checkout?items=*');
    await page.locator('[formcontrolname=recipientName]').fill(buyer.fullName);
    await page.locator('[formcontrolname=recipientPhone]').fill(buyer.phone);
    await page.locator('[formcontrolname=province]').fill(address.province);
    await page.locator('[formcontrolname=ward]').fill(address.ward);
    await page.locator('[formcontrolname=addressLine]').fill(address.addressLine);
    await page.getByRole('button', { name: 'Xem lại đơn hàng', exact: true }).click();
    await page.waitForURL('**/buyer/checkout?quotes=*');
    await page.locator('.quote-section').first().waitFor();
    assert.equal(await page.locator('.quote-section').count(), 2);
    await page.screenshot({ path: 'test-results/trade/checkout-desktop.png', fullPage: true });
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        'checkout overflow ' + width,
      );
    }
    await page.screenshot({ path: 'test-results/trade/checkout-mobile.png', fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();
    await page.locator('.quote-section').first().waitFor();
    await page.getByRole('button', { name: 'Đặt hàng nhóm này', exact: true }).evaluate((el) => {
      el.click();
      el.click();
    });
    await page.getByRole('alert').filter({ hasText: 'Chưa kết nối' }).waitFor();
    assert.equal(keys.length, 1, 'Double click must send only one order request');
    await page.getByRole('button', { name: 'Đặt hàng nhóm này', exact: true }).click();
    await page.waitForURL('**/buyer/orders/*');
    assert.equal(orders.length, 1);
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
    await page.locator('h1').filter({ hasText: 'PO-FIXTURE' }).waitFor();
    assert.equal(await page.getByRole('button', { name: /đã nhận tiền/i }).count(), 0);
    await page.getByRole('button', { name: 'Hủy đơn hàng', exact: true }).click();
    await page.locator('dialog[open]').waitFor();
    await page.locator('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('.order-meta')?.textContent.includes('Đã hủy'),
    );
    // Expired/consumed quotes cannot be submitted again.
    quotes[1].isExpired = true;
    quotes[1].expiresAt = new Date(Date.now() - 1000).toISOString();
    await page.goto(base + '/buyer/checkout?quotes=' + quotes[1].id);
    await page.getByText('Báo giá đã qua hạn.', { exact: false }).waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Đặt trước nhóm này', exact: true }).count(),
      0,
    );
    await page.goto(base + '/buyer/checkout?quotes=' + quotes[0].id);
    await page.getByText('Báo giá đã được dùng để tạo đơn.', { exact: true }).waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Đặt hàng nhóm này', exact: true }).count(),
      0,
    );
    quotes.push({
      ...quotes[1],
      id: uuid(45),
      isExpired: false,
      isConsumed: false,
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    });
    await page.goto(base + '/buyer/checkout?quotes=' + uuid(45));
    await page.getByRole('button', { name: 'Đặt trước nhóm này', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Giá đã thay đổi' }).waitFor();
    await page.getByText('Giá hoặc tình trạng hàng đã đổi.', { exact: false }).waitFor();
    assert.equal(
      await page.getByRole('button', { name: 'Đặt trước nhóm này', exact: true }).count(),
      0,
    );
    // Vendor flow has actual API actions and no fabricated buyer details/payment.
    orders[0].vendorOrders[0].status = 'AWAITING_CONFIRMATION';
    await session('vendor');
    await page.goto(base + '/vendor/orders/' + uuid(61));
    await page.getByRole('button', { name: 'Xác nhận nguồn hàng', exact: true }).click();
    await page.locator('input[name=readyAt]').fill('2030-01-02T08:00');
    await page.locator('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('.order-meta')?.textContent.includes('Đã xác nhận'),
    );
    assert.equal(actions.at(-1).action, 'confirm');
    orders[0].vendorOrders[0].status = 'AWAITING_CONFIRMATION';
    await page.reload();
    await page.getByRole('button', { name: 'Từ chối đặt trước', exact: true }).click();
    await page.locator('textarea[name=reason]').fill('Không đủ nguồn hàng');
    await page.locator('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('.order-meta')?.textContent.includes('Đã hủy'),
    );
    assert.equal(actions.at(-1).action, 'reject');
    orders[0].vendorOrders[0].status = 'PAID';
    await page.reload();
    await page.getByRole('button', { name: 'Bắt đầu chuẩn bị', exact: true }).click();
    await page.locator('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('.order-meta')?.textContent.includes('Đang chuẩn bị'),
    );
    await page.getByRole('button', { name: 'Phân bổ tồn kho', exact: true }).click();
    await page.locator('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Sẵn sàng giao', exact: true }).click();
    await page.locator('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('.order-meta')?.textContent.includes('Sẵn sàng giao'),
    );
    orders[0].status = 'PAID';
    orders[0].paymentStatus = 'SUCCEEDED';
    await session('admin');
    await page.goto(base + '/admin/orders/' + orders[0].id);
    await page.getByRole('button', { name: 'Hủy đơn hàng', exact: true }).click();
    await page.locator('textarea[name=reason]').fill('Xử lý theo yêu cầu');
    await page.locator('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.getByText('Cần xử lý hoàn tiền', { exact: true }).waitFor();
    assert.equal(await page.getByText('Chuyển đổi vai trò demo', { exact: true }).count(), 0);
    await session('buyer');
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + '/buyer/cart');
      await page.locator('.cart-row').first().waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        'cart overflow ' + width,
      );
      await page.goto(base + '/buyer/orders/' + orders[0].id);
      await page.locator('.order-meta').waitFor();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        'order overflow ' + width,
      );
    }
    networkError = 'forbidden';
    await page.goto(base + '/buyer/cart');
    await page.getByRole('alert').filter({ hasText: 'không có quyền' }).waitFor();
    networkError = '';
    await page.goto(base + '/buyer/orders/' + uuid(999));
    await page.getByRole('alert').filter({ hasText: 'Không tìm thấy' }).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      'PASS: guest continuation, cart validation, mixed quotes, reload, retry/idempotency, cancel, expiry, vendor actions, admin refund-required, roles and responsive widths 360–1440.',
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});

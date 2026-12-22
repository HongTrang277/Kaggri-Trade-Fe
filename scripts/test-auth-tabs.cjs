const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const { chromium } = require('playwright');

const browserDir = path.resolve(process.argv[2] || 'dist/fe/browser');
const sessionKey = 'kaggri_auth_session';
const users = {
  buyer: { id: 'buyer-fixture', email: 'buyer@example.test', fullName: 'Buyer fixture', role: 'BUYER', accountStatus: 'ACTIVE' },
  admin: { id: 'admin-fixture', email: 'admin@example.test', fullName: 'Admin fixture', role: 'ADMIN', accountStatus: 'ACTIVE' },
};

async function main() {
  const app = express();
  app.use(express.static(browserDir, { index: false, redirect: false, dotfiles: 'allow' }));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(browserDir, 'index.csr.html'), { dotfiles: 'allow' }));
  const server = app.listen(0, '127.0.0.1');
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--disable-gpu', '--disable-dev-shm-usage', '--renderer-process-limit=3'],
    });
    const context = await browser.newContext();
    let refreshCount = 0;
    const revoked = [];
    await context.route('**/api/v1/**', async route => {
      const request = route.request();
      const endpoint = new URL(request.url()).pathname.split('/api/v1')[1];
      const token = request.headers()['authorization']?.replace('Bearer ', '');
      const headers = {
        'access-control-allow-origin': base,
        'access-control-allow-headers': 'authorization, content-type, x-requested-with, idempotency-key',
        'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
        'access-control-allow-credentials': 'true',
      };
      const reply = (data, status = 200) => route.fulfill({ status, headers, json: { data } });
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (endpoint === '/auth/login') {
        const role = request.postDataJSON().email.split('@')[0];
        return reply({ user: users[role], accessToken: `${role}-access`, refreshToken: `${role}-refresh` });
      }
      if (endpoint === '/auth/refresh') {
        refreshCount++;
        await new Promise(resolve => setTimeout(resolve, 300));
        if (request.postDataJSON().refreshToken !== 'buyer-refresh' || refreshCount > 1) return reply({}, 401);
        return reply({ user: users.buyer, accessToken: 'buyer-renewed', refreshToken: 'buyer-refresh-renewed' });
      }
      if (endpoint === '/auth/logout') {
        revoked.push(token);
        return reply({ message: 'Logged out' });
      }
      if (token === 'buyer-expired') return reply({}, 401);
      if (endpoint === '/users/me' || endpoint === '/auth/me') {
        return reply(token?.startsWith('admin') ? users.admin : users.buyer);
      }
      if (endpoint.endsWith('/cart')) return reply({ id: 'cart', items: [], totalItems: 0 });
      return reply({ items: [], pagination: { page: 1, limit: 20, total: 0 }, enabled: false });
    });

    const first = await context.newPage();
    const second = await context.newPage();
    const getSession = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), sessionKey);
    const waitForRole = (page, role) => page.waitForURL(url => url.pathname === `/${role}` || url.pathname.startsWith(`/${role}/`), { timeout: 30000 });
    const login = async (page, role) => {
      await page.goto(`${base}/auth/login`);
      await page.locator('input[type=email]').fill(users[role].email);
      await page.locator('input[type=password]').fill('FixturePassword123!');
      await page.locator('button[type=submit]').click();
      await waitForRole(page, role);
    };

    await second.goto(`${base}/auth/login`);
    await second.locator('input[type=email]').waitFor();
    await login(first, 'buyer');
    await waitForRole(second, 'buyer');
    const firstSession = await getSession(first);
    assert.equal(firstSession.user.role, 'buyer');
    assert.deepEqual(await getSession(second), firstSession);
    console.log('PASS: login synchronized across tabs');

    const newTab = await context.newPage();
    const profileRequest = newTab.waitForRequest(request => request.url().endsWith('/api/v1/users/me'));
    await newTab.goto(`${base}/buyer/profile`);
    await waitForRole(newTab, 'buyer');
    assert.equal((await profileRequest).headers()['authorization'], 'Bearer buyer-access');
    assert.deepEqual(await getSession(newTab), firstSession);
    await newTab.close();
    console.log('PASS: a newly opened tab uses the existing account');

    await first.evaluate(key => {
      const session = JSON.parse(localStorage.getItem(key));
      session.token = 'buyer-expired';
      localStorage.setItem(key, JSON.stringify(session));
    }, sessionKey);
    await Promise.all([first.goto(`${base}/buyer/profile`), second.goto(`${base}/buyer/profile`)]);
    await first.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.token === 'buyer-renewed', sessionKey);
    await second.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.token === 'buyer-renewed', sessionKey);
    assert.equal(refreshCount, 1);
    assert.equal((await getSession(second)).sessionId, firstSession.sessionId);
    console.log('PASS: concurrent expired requests rotate the shared refresh token exactly once');

    await login(first, 'admin');
    await waitForRole(second, 'admin');
    assert.equal((await getSession(first)).user.role, 'admin');
    assert.notEqual((await getSession(second)).sessionId, firstSession.sessionId);
    assert.ok(revoked.includes('buyer-renewed'));
    console.log('PASS: switching account redirects both tabs to the new role');

    await first.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await Promise.all([first.waitForURL('**/auth/login'), second.waitForURL('**/auth/login')]);
    assert.equal(await getSession(first), null);
    assert.equal(await getSession(second), null);
    assert.ok(revoked.includes('admin-access'));
    console.log('PASS: logging out clears the shared session and redirects both tabs');
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

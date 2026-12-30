import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { appConfig, redirectToCatalystAuth } from '../src/config/theme.js';

test('appConfig exposes expected defaults', () => {
  assert.equal(appConfig.appName, 'EventHub');
  assert.equal(appConfig.apiBaseUrl, '/api/v1');
  assert.ok(Array.isArray(appConfig.categories));
  assert.ok(appConfig.categories.length > 0);
});

test('redirectToCatalystAuth builds same-origin Catalyst hosted login URL with service_url', () => {
  const originalWindow = globalThis.window;
  try {
    globalThis.window = {
      location: {
        origin: 'https://event-portal-hmposemo.onslate.in',
        href: ''
      }
    };

    const ok = redirectToCatalystAuth();
    assert.equal(ok, true);
    assert.equal(
      globalThis.window.location.href,
      'https://event-portal-hmposemo.onslate.in/__catalyst/auth/login?service_url=https%3A%2F%2Fevent-portal-hmposemo.onslate.in%2Flogin%3Fcatalyst_auth%3D1'
    );
  } finally {
    globalThis.window = originalWindow;
  }
});

test('redirectToCatalystAuth returns false when window is unavailable', () => {
  const originalWindow = globalThis.window;
  try {
    delete globalThis.window;
    assert.equal(redirectToCatalystAuth(), false);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('API proxy route forwards method, headers, body, and cookies to BACKEND_PROXY_URL', async (t) => {
  let receivedRequest = null;
  const mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      receivedRequest = {
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8')
      };
      res.writeHead(200, {
        'content-type': 'application/json',
        'set-cookie': 'eventhub_session=mock123; Path=/; HttpOnly'
      });
      res.end(JSON.stringify({ success: true, proxied: true }));
    });
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const { port } = mockServer.address();
  const originalProxyUrl = process.env.BACKEND_PROXY_URL;
  process.env.BACKEND_PROXY_URL = `http://127.0.0.1:${port}`;

  t.after(() => {
    process.env.BACKEND_PROXY_URL = originalProxyUrl;
    mockServer.close();
  });

  const proxyRoute = await import(`../src/app/api/v1/[...path]/route.js?test=${Date.now()}`);
  const req = new Request('https://event-portal-hmposemo.onslate.in/api/v1/auth/catalyst-sync?foo=bar', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: 'catalyst_cookie=abc'
    },
    body: JSON.stringify({ email_id: 'user@example.com' })
  });

  const res = await proxyRoute.POST(req, {
    params: Promise.resolve({ path: ['auth', 'catalyst-sync'] })
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.proxied, true);
  assert.equal(receivedRequest.method, 'POST');
  assert.equal(receivedRequest.url, '/api/v1/auth/catalyst-sync?foo=bar');
  assert.equal(receivedRequest.headers['x-forwarded-host'], 'event-portal-hmposemo.onslate.in');
  assert.equal(receivedRequest.headers['x-forwarded-proto'], 'https');
  assert.equal(receivedRequest.headers.cookie, 'catalyst_cookie=abc');
  assert.ok((res.headers.get('set-cookie') || '').includes('eventhub_session=mock123'));
});

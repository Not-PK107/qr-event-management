const DEFAULT_BACKEND =
  process.env.NODE_ENV === 'production'
    ? 'https://event-api-50049319920.development.catalystappsail.in'
    : 'http://localhost:3002';

const BACKEND_ORIGIN = (process.env.BACKEND_PROXY_URL || DEFAULT_BACKEND).replace(/\/+$/, '');

export const dynamic = 'force-dynamic';

/**
 * Proxies /api/v1/* requests to the AppSail backend with a clean upstream Host header.
 * Keeps auth cookies and Zoho OAuth callbacks first-party on the Slate domain.
 */
async function proxyRequest(request, context) {
  const { path = [] } = await context.params;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${BACKEND_ORIGIN}/api/v1/${path.join('/')}${incomingUrl.search}`;

  const forwardHeaders = new Headers();
  const passthroughHeaders = [
    'accept',
    'accept-language',
    'authorization',
    'content-type',
    'cookie',
    'x-cron-secret',
    'x-requested-with'
  ];
  for (const name of passthroughHeaders) {
    const val = request.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }
  forwardHeaders.set('x-forwarded-host', incomingUrl.host);
  forwardHeaders.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

  const hasBody = !['GET', 'HEAD'].includes(request.method.toUpperCase());
  const body = hasBody ? await request.arrayBuffer() : undefined;

  const upstreamRes = await fetch(targetUrl, {
    method: request.method,
    headers: forwardHeaders,
    body,
    redirect: 'manual',
    cache: 'no-store'
  });

  const resHeaders = new Headers();
  upstreamRes.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (['transfer-encoding', 'connection', 'content-encoding', 'content-length', 'set-cookie'].includes(lower)) {
      return;
    }
    resHeaders.set(key, value);
  });

  if (typeof upstreamRes.headers.getSetCookie === 'function') {
    for (const cookie of upstreamRes.headers.getSetCookie()) {
      resHeaders.append('set-cookie', cookie);
    }
  } else {
    const setCookie = upstreamRes.headers.get('set-cookie');
    if (setCookie) resHeaders.set('set-cookie', setCookie);
  }

  const resBody = request.method.toUpperCase() === 'HEAD' ? null : await upstreamRes.arrayBuffer();
  return new Response(resBody, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: resHeaders
  });
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const OPTIONS = proxyRequest;
export const HEAD = proxyRequest;

const assert = require('node:assert/strict');
const test = require('node:test');
const rateLimit = require('../dist/index.js').default;

const defaults = {
  windowMs: 60_000,
  apiMax: 2,
  authMax: 1,
  maxKeys: 100,
};

const request = async (middleware, path, method = 'GET', ip = '192.0.2.1') => {
  const headers = {};
  let nextCalled = false;
  const ctx = {
    path,
    method,
    ip,
    set(name, value) { headers[name] = value; },
  };

  await middleware(ctx, async () => { nextCalled = true; });
  return { ctx, headers, nextCalled };
};

test('limits Content API requests per IP and returns retry metadata', async () => {
  const middleware = rateLimit(defaults, {});
  assert.equal((await request(middleware, '/api/articles')).nextCalled, true);
  assert.equal((await request(middleware, '/api/articles')).headers['RateLimit-Remaining'], '0');

  const blocked = await request(middleware, '/api/articles');
  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.ctx.status, 429);
  assert.equal(blocked.headers['Retry-After'], '60');
  assert.equal(blocked.ctx.body.error.name, 'TooManyRequestsError');
  assert.equal((await request(middleware, '/api/articles', 'GET', '192.0.2.2')).nextCalled, true);
});

test('uses a separate bucket for authentication POST requests', async () => {
  const middleware = rateLimit(defaults, {});
  assert.equal((await request(middleware, '/api/auth/local', 'POST')).nextCalled, true);
  assert.equal((await request(middleware, '/api/auth/local/register/', 'POST')).ctx.status, 429);
  assert.equal((await request(middleware, '/api/articles')).nextCalled, true);
});

test('protects the Strapi refresh route', async () => {
  const middleware = rateLimit(defaults, {});
  assert.equal((await request(middleware, '/api/auth/refresh', 'POST')).nextCalled, true);
  assert.equal((await request(middleware, '/api/auth/refresh/', 'POST')).ctx.status, 429);
});

test('supports a custom Content API prefix', async () => {
  const middleware = rateLimit({ ...defaults, apiPrefix: '/content' }, {});
  assert.equal((await request(middleware, '/api/articles')).nextCalled, true);
  assert.equal((await request(middleware, '/content/auth/local', 'POST')).nextCalled, true);
  assert.equal((await request(middleware, '/content/auth/local', 'POST')).ctx.status, 429);
});

test('ignores preflight and non-API routes', async () => {
  const middleware = rateLimit(defaults, {});
  assert.equal((await request(middleware, '/api/articles', 'OPTIONS')).nextCalled, true);
  assert.equal((await request(middleware, '/admin')).nextCalled, true);
  assert.equal((await request(middleware, '/api/articles')).headers['RateLimit-Remaining'], '1');
});

test('resets the bucket after its window', async () => {
  const originalNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;

  try {
    const middleware = rateLimit({ ...defaults, apiMax: 1 }, {});
    assert.equal((await request(middleware, '/api/articles')).nextCalled, true);
    assert.equal((await request(middleware, '/api/articles')).ctx.status, 429);
    now += 60_000;
    assert.equal((await request(middleware, '/api/articles')).nextCalled, true);
  } finally {
    Date.now = originalNow;
  }
});

test('rejects invalid limits and API prefixes', () => {
  assert.throws(() => rateLimit({ ...defaults, apiMax: 0 }, {}), /apiMax/);
  assert.throws(() => rateLimit({ apiPrefix: '/' }, {}), /apiPrefix/);
});

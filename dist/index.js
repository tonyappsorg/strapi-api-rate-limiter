"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const AUTH_PATHS = new Set([
    '/auth/local',
    '/auth/local/register',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/send-email-confirmation',
    '/auth/change-password',
    '/auth/refresh',
]);
const DEFAULTS = {
    enabled: true,
    apiPrefix: '/api',
    windowMs: 15 * 60 * 1000,
    apiMax: 100,
    authMax: 10,
    maxKeys: 50_000,
};
const positiveInteger = (value, name) => {
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new Error(`Rate limiter: ${name} must be a positive integer`);
    }
};
const rateLimit = (config = {}) => {
    const options = { ...DEFAULTS, ...config };
    if (!options.enabled) {
        return async (_ctx, next) => next();
    }
    positiveInteger(options.windowMs, 'windowMs');
    positiveInteger(options.apiMax, 'apiMax');
    positiveInteger(options.authMax, 'authMax');
    positiveInteger(options.maxKeys, 'maxKeys');
    const apiPrefix = options.apiPrefix.toLowerCase().replace(/\/+$/, '');
    if (!apiPrefix.startsWith('/') || apiPrefix === '' || apiPrefix.includes('?')) {
        throw new Error('Rate limiter: apiPrefix must be a non-root absolute path');
    }
    // One bucket per client and rule. maxKeys bounds memory use.
    const buckets = new Map();
    return async (ctx, next) => {
        const path = ctx.path.toLowerCase().replace(/\/+$/, '') || '/';
        if (ctx.method === 'OPTIONS' || (path !== apiPrefix && !path.startsWith(`${apiPrefix}/`))) {
            return next();
        }
        const auth = ctx.method === 'POST' && AUTH_PATHS.has(path.slice(apiPrefix.length));
        const limit = auth ? options.authMax : options.apiMax;
        const rule = auth ? 'auth' : 'api';
        const key = `${rule}:${ctx.ip || 'unknown'}`;
        const now = Date.now();
        let bucket = buckets.get(key);
        if (!bucket || now >= bucket.resetAt) {
            if (!bucket && buckets.size >= options.maxKeys) {
                // Map preserves insertion order, so this removes the oldest client bucket.
                const oldestKey = buckets.keys().next().value;
                if (oldestKey !== undefined)
                    buckets.delete(oldestKey);
            }
            bucket = { hits: 0, resetAt: now + options.windowMs };
            buckets.set(key, bucket);
        }
        const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
        const allowed = bucket.hits < limit;
        if (allowed)
            bucket.hits += 1;
        ctx.set('RateLimit-Limit', String(limit));
        ctx.set('RateLimit-Remaining', String(Math.max(0, limit - bucket.hits)));
        ctx.set('RateLimit-Reset', String(resetSeconds));
        if (!allowed) {
            ctx.set('Retry-After', String(resetSeconds));
            ctx.status = 429;
            ctx.body = {
                data: null,
                error: {
                    status: 429,
                    name: 'TooManyRequestsError',
                    message: 'Too many requests. Please retry later.',
                },
            };
            return;
        }
        return next();
    };
};
exports.default = rateLimit;

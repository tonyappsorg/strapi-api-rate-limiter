# Strapi Content API Rate Limit

A small, server-only rate limiter for the Strapi 5 Content API. It requires no
admin panel extension or runtime dependencies beyond Strapi.

## Install

Install the package from npm, then add it to `config/middlewares.ts` in your
Strapi app:

```sh
npm install strapi-api-rate-limiter
```

```ts
import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Middlewares => [
  'strapi::logger',
  'strapi::errors',
  'strapi::security',
  'strapi::cors',
  'strapi::poweredBy',
  'strapi::query',
  'strapi::body',
  'strapi::session',
  {
    resolve: 'strapi-api-rate-limiter',
    config: {
      enabled: env.bool('RATE_LIMIT_ENABLED', true),
      apiPrefix: env('RATE_LIMIT_API_PREFIX', '/api'),
      windowMs: env.int('RATE_LIMIT_WINDOW_SECONDS', 900) * 1000,
      apiMax: env.int('RATE_LIMIT_API_MAX', 100),
      authMax: env.int('RATE_LIMIT_AUTH_MAX', 10),
      maxKeys: env.int('RATE_LIMIT_MAX_KEYS', 50000),
    },
  },
  'strapi::favicon',
  'strapi::public',
];

export default config;
```

## Behavior

By default, each client IP can make 100 Content API requests per 15 minutes.
Authentication POST requests (login, registration, password recovery/reset,
email confirmation, password change, and token refresh) have a separate
10-request limit. `OPTIONS` and paths outside `/api` are excluded. Both the
API prefix and limits are configurable. Exceeded limits return HTTP 429 with
`Retry-After` and `RateLimit-*` headers.

Strapi's Users & Permissions plugin also limits supported authentication
routes, so its own threshold may be reached first. This package's counters
are kept in process memory and reset on restart. Use a shared limiter or an
ingress rate limit for deployments with multiple Strapi instances. If Strapi
runs behind a reverse proxy, configure trusted proxy settings so the IP key
cannot be spoofed. When `maxKeys` is reached, the oldest bucket is evicted;
this bounds memory use but permits a high-cardinality IP flood to reset old
buckets.

Tested with Strapi 5.66.0 and Node.js 22.

## License

MIT. See [LICENSE](LICENSE).

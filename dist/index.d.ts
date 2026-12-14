import type { Core } from '@strapi/strapi';
export type RateLimitOptions = {
    enabled?: boolean;
    apiPrefix?: string;
    windowMs?: number;
    apiMax?: number;
    authMax?: number;
    maxKeys?: number;
};
declare const rateLimit: Core.MiddlewareFactory<RateLimitOptions>;
export default rateLimit;

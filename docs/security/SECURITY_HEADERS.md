# Security Headers Configuration

> Last verified: 2026-03-05 against live response headers from
> `https://powervision-dev-ing.southeastasia.cloudapp.azure.com`

## Overview

Security headers are configured in **two places** because the web frontend
and backend API are separate services behind the same ingress:

| Service | How headers are set | Config file |
|---------|-------------------|-------------|
| **Web** (Next.js) | `next.config.mjs` `headers()` + `middleware.ts` | `powervision-web/next.config.mjs`, `powervision-web/src/middleware.ts` |
| **Backend** (NestJS) | `@fastify/helmet` registered in bootstrap | `powervision-backend/src/main.ts` |

Both services set headers independently. The web CSP is more detailed because
it serves HTML pages; the backend CSP is sparser because it only serves JSON
API responses (no scripts, fonts, or images to restrict). The ingress-nginx
controller terminates TLS but does not add or override security headers.

## Active Headers (verified live)

Captured from `GET /login` (web) and `GET /api/v1/health` (backend):

| Header | Web pages | API routes | Value |
|--------|-----------|------------|-------|
| `Strict-Transport-Security` | Yes | Yes | `max-age=31536000; includeSubDomains` |
| `X-Frame-Options` | Yes | Yes | `DENY` |
| `X-Content-Type-Options` | Yes | Yes | `nosniff` |
| `Referrer-Policy` | Yes | Yes | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Yes | Yes | `camera=(), microphone=(), geolocation=()` |
| `Content-Security-Policy` | Yes | Yes | See CSP section below |
| `Cross-Origin-Opener-Policy` | Yes | No | `same-origin` (Spectre mitigation) |
| `Cross-Origin-Resource-Policy` | Yes | No | `same-origin` (Spectre mitigation) |
| `X-DNS-Prefetch-Control` | Yes | Yes | `on` |

### Header rationale

| Header | Purpose | SOC 2 Control |
|--------|---------|---------------|
| HSTS | Forces HTTPS for 1 year. Prevents SSL stripping. | CC6.6 |
| X-Frame-Options | Prevents clickjacking by blocking iframe embedding. | CC6.1 |
| X-Content-Type-Options | Prevents MIME-type sniffing. | CC6.1 |
| Referrer-Policy | Sends origin only on cross-origin requests. Prevents URL leakage. | CC6.5 |
| Permissions-Policy | Disables camera, microphone, geolocation browser APIs. | CC6.1 |
| CSP | Controls which resources the browser may load. Primary XSS defense. | CC6.1, CC6.6 |
| COOP | Prevents cross-origin window references. Spectre mitigation. | CC6.1 |
| CORP | Prevents cross-origin resource loading. Spectre mitigation. | CC6.1 |

### Deprecated headers (intentionally removed)

| Header | Why removed |
|--------|-------------|
| `X-XSS-Protection` | OWASP recommends removal. Modern browsers ignore it. In IE, it can introduce vulnerabilities. CSP is the replacement. |

### Note: HSTS preload

Both web and backend set `max-age=31536000; includeSubDomains` (1 year).
The `preload` directive is intentionally omitted until the production domain is
submitted to [hstspreload.org](https://hstspreload.org/). Adding preload requires
that ALL subdomains support HTTPS permanently.

## Content Security Policy (CSP)

Both web and backend serve the same CSP directives:

```
default-src 'self';
script-src 'self' 'unsafe-inline' 'unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' https://*.blob.core.windows.net data: blob:;
font-src 'self';
connect-src 'self' https://*.signalr.net https://*.servicebus.windows.net https://*.azure.com wss://*.signalr.net;
frame-ancestors 'none';
base-uri 'self';
form-action 'self';
object-src 'none';
upgrade-insecure-requests;
```

| Directive | Why |
|-----------|-----|
| `default-src 'self'` | Only load resources from same origin by default |
| `script-src 'self' 'unsafe-inline' 'unsafe-eval'` | Next.js requires inline scripts and eval for hydration |
| `style-src 'self' 'unsafe-inline'` | Tailwind CSS injects inline styles |
| `img-src 'self' https://*.blob.core.windows.net data: blob:` | Azure Blob Storage uploads, data URIs (avatars), blob URIs (client-side previews) |
| `font-src 'self'` | Fonts served from same origin only |
| `connect-src 'self' https://*.signalr.net ...` | API calls + Azure SignalR (real-time notifications) |
| `frame-ancestors 'none'` | No iframe embedding (same as X-Frame-Options DENY) |
| `base-uri 'self'` | Prevents base tag injection |
| `form-action 'self'` | Forms submit to same origin only |
| `object-src 'none'` | Blocks `<object>`, `<embed>`, `<applet>` tags. Prevents plugin attacks. |
| `upgrade-insecure-requests` | Auto-upgrades HTTP to HTTPS. Belt-and-suspenders with HSTS. |

### Known CSP relaxations

| Relaxation | Reason | Risk |
|------------|--------|------|
| `'unsafe-inline'` in script-src | Next.js SSR hydration injects inline scripts | Medium |
| `'unsafe-eval'` in script-src | Next.js production code paths | Medium |
| `'unsafe-inline'` in style-src | Tailwind CSS utility classes | Low |

## CORS (backend only)

Configured in `powervision-backend/src/main.ts`:

```typescript
app.enableCors({
  origin: allowedOrigins,  // From ALLOWED_ORIGINS env var (comma-separated)
  credentials: true,
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
});
```

Empty strings in `ALLOWED_ORIGINS` are filtered to prevent wildcard bypass.
Falls back to `http://localhost:3001` if unset.

## TLS

- Terminated at ingress-nginx (AKS)
- cert-manager with Let's Encrypt (auto-renew)
- Services listen on HTTP inside the cluster; TLS is external only

## Environment differences

| Setting | Dev | Staging | Production |
|---------|-----|---------|------------|
| Web CSP (next.config.mjs) | Enabled | Enabled | Enabled |
| Backend CSP (Helmet) | Disabled (Swagger UI) | Enabled | Enabled |
| HSTS | Enabled | Enabled | Enabled |
| CORS origins | localhost:3001 | staging URL | production URL |
| TLS | Let's Encrypt | Let's Encrypt | Let's Encrypt |
| Swagger UI | Enabled | Disabled | Disabled |

## Verification

```bash
# Web page headers
curl -sk -I https://powervision-dev-ing.southeastasia.cloudapp.azure.com/login \
  | grep -i "security\|csp\|strict\|x-frame\|x-content\|x-xss\|referrer\|permission"

# API route headers
curl -sk -I https://powervision-dev-ing.southeastasia.cloudapp.azure.com/api/v1/health \
  | grep -i "security\|csp\|strict\|x-frame\|x-content\|x-xss\|referrer\|permission"
```

## References

- [Helmet.js](https://helmetjs.github.io/)
- [MDN: Content-Security-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy)
- [OWASP Secure Headers](https://owasp.org/www-project-secure-headers/)

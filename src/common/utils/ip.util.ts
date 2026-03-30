/**
 * Resolve the real client IP address from the request.
 *
 * Azure Application Gateway (and most reverse proxies) append the downstream IP
 * to the X-Forwarded-For header in the format:
 *   "client, proxy1, proxy2"
 * The leftmost entry is the original client IP.
 *
 * Falls back to the framework-resolved IP (Fastify `req.ip`) when:
 *   - The XFF header is absent
 *   - The XFF header is an empty string or whitespace-only
 *
 * Returns `undefined` when neither source yields a non-empty value
 * (e.g. internal health-check probes with no network identity).
 *
 * @param xff  Value of the `x-forwarded-for` header, or undefined if absent
 * @param ip   Framework-resolved IP (`req.ip` from Fastify / Express)
 */
export function resolveIp(xff: string | undefined, ip: string | undefined): string | undefined {
  const candidate = xff?.split(',')[0]?.trim();
  return candidate || ip || undefined;
}

// Client-supplied forwarding headers are never passed on: Next keeps an incoming X-Forwarded-For as is, so trusting it would let
// anyone pick their own IP and slip past per-IP rate limits. Behind a trusted edge, name the header it sets (e.g. cf-connecting-ip).
export const SPOOFABLE = new Set([
  'x-forwarded-for',
  'x-real-ip',
  'forwarded',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'cf-connecting-ip',
  'true-client-ip',
]);

export function clientIpHeaders(
  incoming: Headers,
  trustedHeader = process.env.GATEWAY_CLIENT_IP_HEADER,
): Record<string, string> {
  const ip = trustedHeader ? incoming.get(trustedHeader.toLowerCase())?.split(',')[0]?.trim() : undefined;
  return ip && /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? { 'x-forwarded-for': ip } : {};
}

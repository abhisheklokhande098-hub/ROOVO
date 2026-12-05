import { headers } from 'next/headers';
import { isIP } from 'node:net';
import { supabaseAdmin } from './supabase/admin';
/** true = allowed. Fail closed when the database limiter is unavailable. */
export async function allow(name: string, max: number, windowSec: number, extra = '') {
  const h = await headers();
  // Trust the ingress-provided client IP where available. X-Forwarded-For can
  // contain client-supplied values, so use its rightmost hop as a fallback.
  const candidates = [h.get('x-real-ip')?.trim(), h.get('x-forwarded-for')?.split(',').at(-1)?.trim()];
  const ip = candidates.find((candidate) => candidate && isIP(candidate)) ?? 'unknown';
  const { data, error } = await supabaseAdmin().rpc('rate_limit_hit', { p_key: `${name}:${ip}:${extra}`, p_max: max, p_window: windowSec });
  if (error) {
    console.error('Rate limiter unavailable:', error.code);
    return false;
  }
  return data === true;
}

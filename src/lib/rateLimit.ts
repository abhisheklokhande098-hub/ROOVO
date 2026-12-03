import { headers } from 'next/headers';
import { supabaseAdmin } from './supabase/admin';
/** true = allowed. Fail closed when the database limiter is unavailable. */
export async function allow(name: string, max: number, windowSec: number, extra = '') {
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim();
  const { data, error } = await supabaseAdmin().rpc('rate_limit_hit', { p_key: `${name}:${ip}:${extra}`, p_max: max, p_window: windowSec });
  if (error) {
    console.error('Rate limiter unavailable:', error.code);
    return false;
  }
  return data === true;
}

import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server';
import { ADMIN_EMAIL } from './adminEmail';
export async function requireUser() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data: profile } = await sb.from('profiles').select('*').eq('id', user.id).single();
  return { sb, user, profile };
}
export async function requireAdmin() {
  const ctx = await requireUser();
  if (ctx.profile?.role !== 'admin' || ctx.user.email?.toLowerCase() !== ADMIN_EMAIL) redirect('/');
  return ctx;
}
export async function requireProvider() {
  const ctx = await requireUser();
  const { data: provider } = await ctx.sb.from('provider_profiles').select('*').eq('user_id', ctx.user.id).maybeSingle();
  return { ...ctx, provider };
}

/** admin / provider / customer. A user who owns a business profile counts as a provider even if their role flag was never saved. */
export async function effectiveRole(sb: any, userId: string, email: string): Promise<'admin' | 'provider' | 'customer'> {
  const { data: p } = await sb.from('profiles').select('role').eq('id', userId).maybeSingle();
  if (p?.role === 'admin' && email.toLowerCase() === ADMIN_EMAIL) return 'admin';
  if (p?.role === 'provider') return 'provider';
  const { data: pp } = await sb.from('provider_profiles').select('id').eq('user_id', userId).maybeSingle();
  return pp ? 'provider' : 'customer';
}

'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireUser, requireProvider, requireAdmin, effectiveRole } from '@/lib/auth';
import { computePricing } from '@/lib/pricing';
import { revalidatePath } from 'next/cache';
import { allow } from '@/lib/rateLimit';
import { notify, notifyAdmins } from '@/lib/notify';
import { syncPlanRank } from '@/lib/plan';
import { TERMS_VERSION } from '@/lib/terms';
import { createPlanRequest } from '@/lib/manualPayments';
import { paidPlansOpen } from '@/lib/flags';
import { cookies } from 'next/headers';

export async function verifyRegistrationAge(_: any, fd: FormData) {
  const dob = String(fd.get('dob') ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return { error: 'Enter your date of birth to continue.' };
  const [year, month, day] = dob.split('-').map(Number);
  const birth = new Date(Date.UTC(year, month - 1, day));
  const today = new Date();
  if (birth.getUTCFullYear() !== year || birth.getUTCMonth() !== month - 1 || birth.getUTCDate() !== day || birth > today)
    return { error: 'Enter a valid date of birth.' };
  let age = today.getUTCFullYear() - year;
  if (today.getUTCMonth() < month - 1 || (today.getUTCMonth() === month - 1 && today.getUTCDate() < day)) age--;
  if (age < 13) return { error: 'You must be at least 13 years old to create an account.' };
  const jar = await cookies();
  jar.set('roovo_age_dob', dob, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 15 * 60 });
  redirect(fd.get('as') === 'provider' ? '/register?as=provider&step=details' : '/register?step=details');
}

export async function signOut() { const sb = await supabaseServer(); await sb.auth.signOut(); redirect('/'); }

export async function login(_: any, fd: FormData) {
  if (!(await allow('login', 20, 600))) return { error: 'Too many attempts. Please wait a few minutes and try again.' };
  const sb = await supabaseServer();
  const { data: auth, error } = await sb.auth.signInWithPassword({ email: String(fd.get('email')), password: String(fd.get('password')) });
  if (error) {
    // Check if it's an email confirmation required error
    if (/confirm/i.test(error.message)) {
      return { error: 'Please confirm your email first. Check your inbox and spam folder, or contact us on WhatsApp.' };
    }
    return { error: 'Incorrect email or password.' };
  }
  // Check if email is confirmed
  if (!auth.user.email_confirmed_at) {
    return { error: 'Please confirm your email first. Check your inbox and spam folder, or contact us on WhatsApp.' };
  }
  const role = await effectiveRole(sb, auth.user.id, auth.user.email ?? '');
  const nx = String(fd.get('next') || ''); const safe = nx.startsWith('/') && !nx.startsWith('//') ? nx : '';
  if (role === 'admin') redirect(safe.startsWith('/admin') ? safe : '/admin');
  if (role === 'provider') redirect(['/provider', '/notifications', '/help'].some((p) => safe.startsWith(p)) ? safe : '/provider');
  redirect(safe || '/account');
}
export async function register(_: any, fd: FormData) {
  if (!(await allow('register', 5, 3600))) return { error: 'Too many sign-ups from this network. Try again later.' };
  const p = z.object({ email: z.string().trim().email(), password: z.string().min(8), name: z.string().trim().min(2).max(120), date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Enter a valid name, email, password of 8+ characters, and date of birth.' };
  const jar = await cookies();
  if (jar.get('roovo_age_dob')?.value !== p.data.date_of_birth) return { error: 'Please verify your age before creating an account.' };
  const [year, month, day] = p.data.date_of_birth.split('-').map(Number);
  const birth = new Date(Date.UTC(year, month - 1, day));
  const now = new Date();
  if (birth.getUTCFullYear() !== year || birth.getUTCMonth() !== month - 1 || birth.getUTCDate() !== day || birth > now) {
    return { error: 'Enter a valid date of birth.' };
  }
  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() < month - 1 || (now.getUTCMonth() === month - 1 && now.getUTCDate() < day)) age--;
  if (age < 13) return { error: 'You must be at least 13 years old to create an account.' };
  if (fd.get('terms') !== 'on') return { error: 'Please accept the Terms of Service and Privacy Policy to continue.' };
  const sb = await supabaseServer();
  const { error } = await sb.auth.signUp({ email: p.data.email, password: p.data.password, options: { emailRedirectTo: `${(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/login?confirmed=1`, data: { full_name: p.data.name, terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION } } });
  if (error) {
    if (/invalid api key/i.test(error.message)) {
      console.error('Supabase rejected the signup API key. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for this runtime.');
      return { error: 'Sign-up is temporarily unavailable because Supabase rejected the site API key. Update NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY with values from the same Supabase project, then restart or redeploy the site.' };
    }
    return { error: error.message };
  }
  jar.delete('roovo_age_dob');
  const rn = String(fd.get('next') || '');
  redirect('/login?registered=1' + (rn.startsWith('/provider') ? `&next=${encodeURIComponent(rn)}` : ''));
}

/* ---------- booking request (customer) ---------- */
export async function requestBooking(_: any, fd: FormData) {
  const { sb, user } = await requireUser();
  if (!(await allow('booking', 10, 3600, user.id))) return { error: 'Too many booking requests. Please try again later.' };
  const { data: me } = await sb.from('profiles').select('is_blocked').eq('id', user.id).single();
  if (me?.is_blocked) return { error: 'Your account cannot make bookings. Please contact support.' };
  const p = z.object({ vehicleId: z.string().uuid(), start: z.string(), end: z.string(), notes: z.string().max(500).optional(), phone: z.string().regex(/^[0-9+() -]{8,18}$/) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Invalid booking details.' };
  const start = new Date(p.data.start), end = new Date(p.data.end);
  if (isNaN(+start) || isNaN(+end) || end <= start || start < new Date()) return { error: 'Choose a future pickup and a later return time.' };
  const { data: v } = await sb.from('vehicles').select('*').eq('id', p.data.vehicleId).eq('status', 'verified').single();
  if (!v) return { error: 'Vehicle not available.' };
  const period = `[${start.toISOString()},${end.toISOString()})`;
  const db = supabaseAdmin();
  const { count: clash } = await db.from('bookings').select('id', { count: 'exact', head: true }).eq('vehicle_id', v.id).in('status', ['confirmed', 'handed_over']).lt('start_at', end.toISOString()).gt('end_at', start.toISOString());
  const { count: blocked } = await db.from('vehicle_availability').select('id', { count: 'exact', head: true }).eq('vehicle_id', v.id).overlaps('blocked_period', period);
  if (clash || blocked) return { error: 'Sorry, this vehicle is not available for those dates.' };
  const price = computePricing({ start, end, perDay: Number(v.price_per_day), perHour: v.price_per_hour ? Number(v.price_per_hour) : null, deposit: Number(v.security_deposit) });
  const { data: b, error } = await sb.from('bookings').insert({
    customer_id: user.id, vehicle_id: v.id, provider_id: v.provider_id, start_at: start.toISOString(), end_at: end.toISOString(),
    rental_amount: price.rental, deposit_amount: price.deposit, price_breakdown: price, customer_notes: p.data.notes ?? null, customer_phone: p.data.phone,
  }).select('id').single();
  if (error) return { error: 'Could not create booking.' };
  await db.from('booking_status_history').insert({ booking_id: b.id, to_status: 'requested', changed_by: user.id });
  const { data: prov } = await db.from('provider_profiles').select('user_id').eq('id', v.provider_id).single();
  if (prov) await notify(prov.user_id, 'New booking request', v.title);
  redirect('/account/bookings');
}

/* ---------- provider ---------- */
function dbProblem(e: { code?: string; message?: string } | null | undefined) {
  const code = e?.code ?? '';
  if (['42703', '42P01', 'PGRST204', 'PGRST205', 'PGRST200'].includes(code) || /column|relation|schema cache/i.test(e?.message ?? ''))
    return `Our database needs an update before registrations can be saved. Please tell the ROOVO team (code ${code || 'schema'}).`;
  if (code === '23505') return 'This account already has a business registered.';
  if (code === '23503') return 'Your account profile is missing. Please sign out, sign in again, and retry. If it continues, contact support with code 23503.';
  if (code === '42501') return 'Your account is not allowed to register a business yet. Please log out, log in again and retry.';
  return `We could not save your registration. Please try again in a moment${code ? ` (code ${code})` : ''}.`;
}
export async function registerProvider(_: any, fd: FormData) {
  const { sb, user } = await requireUser();
  if (!(await allow('provreg', 6, 3600, user.id))) return { error: 'Too many attempts. Please wait a little and try again.' };
  const p = z.object({ business_name: z.string().trim().min(2).max(120), address: z.string().trim().min(5).max(300), contact_phone: z.string().trim().min(8).max(20), gstin: z.string().trim().max(20).optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Please enter your business name, full address and a valid phone number.' };
  if (fd.get('provider_terms') !== 'on') return { error: 'Please tick the box to accept the provider terms.' };
  const { data: existing } = await sb.from('provider_profiles').select('id').eq('user_id', user.id).maybeSingle();
  if (existing) redirect('/provider');
  const { data: newProv, error } = await sb.from('provider_profiles').insert({ ...p.data, gstin: p.data.gstin || null, user_id: user.id, status: 'submitted', provider_terms_accepted_at: new Date().toISOString(), provider_terms_version: TERMS_VERSION }).select('id, business_name').single();
  if (error || !newProv) { console.error('registerProvider failed:', error?.code, error?.message); return { error: dbProblem(error) }; }
  const { error: roleErr } = await supabaseAdmin().from('profiles').update({ role: 'provider' }).eq('id', user.id);
  if (roleErr) console.error('could not set provider role:', roleErr.code, roleErr.message);
  await notifyAdmins('New provider registered', `${newProv.business_name} is waiting for verification.`, '/admin');
  let waUrl: string | null = null;
  const planId = String(fd.get('plan_id') ?? '');
  if (planId && paidPlansOpen()) { // a paid plan was chosen: open WhatsApp with the request already typed
    try { const r = await createPlanRequest({ providerId: newProv.id, planId, businessName: newProv.business_name, email: user.email ?? '' }); waUrl = r?.url ?? null; } catch (e) { console.error('plan request failed', e); }
  }
  revalidatePath('/provider');
  redirect(waUrl ?? '/provider');
}
export async function uploadProviderDoc(fd: FormData) {
  const { sb, user, provider } = await requireProvider();
  const file = fd.get('file') as File; const docType = String(fd.get('doc_type'));
  if (!provider || !file || file.size === 0 || file.size > 4_300_000 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return;
  const path = `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`;
  const { error } = await sb.storage.from('provider-docs').upload(path, file, { contentType: file.type });
  if (!error) await sb.from('provider_documents').insert({ provider_id: provider.id, doc_type: docType, storage_path: path });
  revalidatePath('/provider');
}
export async function addVehicle(fd: FormData) {
  const { sb, provider } = await requireProvider();
  if (!provider || provider.status !== 'verified') return;
  const p = z.object({ title: z.string().min(3), category_id: z.string().uuid(), registration_no: z.string().min(4), price_per_day: z.coerce.number().positive(),
    price_per_hour: z.coerce.number().nonnegative().optional(), security_deposit: z.coerce.number().nonnegative().default(0), seats: z.coerce.number().int().positive().optional(),
    fuel_type: z.string().optional(), transmission: z.string().optional(), description: z.string().max(2000).optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return;
  const db = supabaseAdmin();
  const { data: sub } = await db.from('subscriptions').select('plan_id, membership_plans(max_vehicles)').eq('provider_id', provider.id).in('status', ['trialing', 'active']).order('created_at', { ascending: false }).limit(1).maybeSingle();
  const max = (sub as any)?.membership_plans?.max_vehicles ?? 3;
  const { count } = await sb.from('vehicles').select('id', { count: 'exact', head: true }).eq('provider_id', provider.id);
  if ((count ?? 0) >= max) return;
  await sb.from('vehicles').insert({ ...p.data, provider_id: provider.id, status: 'submitted' });
  await notifyAdmins('New vehicle to review', `${p.data.title} from ${provider.business_name}`, '/admin');
  redirect('/provider');
}
export async function respondBooking(fd: FormData) {
  const { provider } = await requireProvider();
  const id = String(fd.get('id')); const accept = fd.get('decision') === 'accept';
  const db = supabaseAdmin();
  const { data: b } = await db.from('bookings').select('*').eq('id', id).single();
  if (!provider || !b || b.provider_id !== provider.id || b.status !== 'requested') return;
  const to = accept ? 'confirmed' : 'rejected';
  // Customers pay the provider directly, so accepting confirms. The database still refuses overlapping confirmed bookings.
  const { error: upErr } = await db.from('bookings').update({ status: to }).eq('id', id);
  if (upErr) { await notify(provider.user_id, 'Could not accept booking', 'It overlaps another confirmed booking for this vehicle.'); revalidatePath('/provider'); return; }
  await db.from('booking_status_history').insert({ booking_id: id, from_status: 'requested', to_status: to, changed_by: provider.user_id });
  await notify(b.customer_id, accept ? 'Booking confirmed' : 'Booking rejected', accept ? 'The provider accepted. Pay them directly as agreed and contact them to arrange pickup. See My bookings.' : 'Open My bookings on the website.');
  revalidatePath('/provider');
}
export async function setBookingProgress(fd: FormData) {
  const { provider } = await requireProvider();
  const id = String(fd.get('id')); const to = String(fd.get('to'));
  const allowed: Record<string, string> = { handed_over: 'confirmed', completed: 'handed_over' };
  const db = supabaseAdmin(); const { data: b } = await db.from('bookings').select('*').eq('id', id).single();
  if (!provider || !b || b.provider_id !== provider.id || allowed[to] !== b.status) return;
  await db.from('bookings').update({ status: to }).eq('id', id);
  await db.from('booking_status_history').insert({ booking_id: id, from_status: b.status, to_status: to, changed_by: provider.user_id });
  revalidatePath('/provider');
}

/* ---------- admin ---------- */
export async function adminReviewProvider(fd: FormData) {
  const { user } = await requireAdmin();
  const id = String(fd.get('id') ?? ''); const decision = String(fd.get('decision') ?? '');
  if (!z.string().uuid().safeParse(id).success || !['verified', 'rejected', 'suspended'].includes(decision)) redirect('/admin?error=provider-review');
  const db = supabaseAdmin();
  const { data: prov, error } = await db.from('provider_profiles').update({ status: decision, approved_at: decision === 'verified' ? new Date().toISOString() : null }).eq('id', id).select('id, user_id').maybeSingle();
  if (error || !prov) { console.error('Provider review failed:', error?.code); redirect('/admin?error=provider-review'); }
  if (prov) await notify(prov.user_id, decision === 'verified' ? 'Your business is verified' : decision === 'rejected' ? 'Your business was not approved' : 'Your account was suspended', decision === 'verified' ? 'You can now list vehicles. Check your plan on the Membership page.' : 'Please contact support if you have questions.', '/provider');
  await syncPlanRank(id);
  await db.from('audit_logs').insert({ actor_id: user.id, action: `provider_${decision}`, entity: 'provider_profiles', entity_id: id });
  revalidatePath('/admin');
  redirect('/admin?notice=provider-review');
}
export async function adminReviewVehicle(fd: FormData) {
  const { user } = await requireAdmin();
  const id = String(fd.get('id') ?? ''); const decision = String(fd.get('decision') ?? '');
  if (!z.string().uuid().safeParse(id).success || !['verified', 'rejected', 'suspended'].includes(decision)) redirect('/admin?error=vehicle-review');
  const db = supabaseAdmin();
  const { data: veh, error } = await db.from('vehicles').update({ status: decision }).eq('id', id).select('title, provider_profiles(user_id)').maybeSingle();
  if (error || !veh) { console.error('Vehicle review failed:', error?.code); redirect('/admin?error=vehicle-review'); }
  const owner = (veh as any)?.provider_profiles?.user_id;
  if (owner) await notify(owner, decision === 'verified' ? 'Your vehicle is live' : decision === 'rejected' ? 'Your vehicle was not approved' : 'Your vehicle was suspended', String((veh as any).title), '/provider');
  await db.from('audit_logs').insert({ actor_id: user.id, action: `vehicle_${decision}`, entity: 'vehicles', entity_id: id });
  revalidatePath('/admin');
  redirect('/admin?notice=vehicle-review');
}
export async function adminSetPlanPrice(fd: FormData) {
  const { user } = await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), price: z.coerce.number().finite().min(0).max(99999999.99) }).safeParse({ id: String(fd.get('id') ?? ''), price: fd.get('price') });
  if (!parsed.success) redirect('/admin?error=price-input');
  const { id, price } = parsed.data;
  const db = supabaseAdmin();
  const { data: plan, error } = await db.from('membership_plans').update({ price_inr_monthly: price }).eq('id', id).select('id').maybeSingle();
  if (error || !plan) { console.error('Membership price update failed:', error?.code); redirect('/admin?error=price-save'); }
  await db.from('audit_logs').insert({ actor_id: user.id, action: 'plan_price_changed', entity: 'membership_plans', entity_id: id, details: { price } });
  revalidatePath('/admin');
  redirect('/admin?notice=price-updated');
}

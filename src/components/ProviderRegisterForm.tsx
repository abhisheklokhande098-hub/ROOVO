'use client';
import { useActionState } from 'react';
import { registerProvider } from '@/app/actions';
type Plan = { id: string; name: string; price_inr_monthly: number; max_vehicles: number };
export default function ProviderRegisterForm({ plans, paidOpen }: { plans: Plan[]; paidOpen: boolean }) {
  const [state, action, pending] = useActionState(registerProvider, null as any);
  return (<form action={action} className="card mx-auto max-w-lg space-y-3">
    <h1 className="font-display text-2xl font-extrabold">Register your rental business</h1>
    <p className="text-sm text-muted">Tell us about your business. Our team reviews your documents before you can list vehicles.</p>
    <label><span className="label">Business name</span><input name="business_name" required minLength={2} className="input" /></label>
    <label><span className="label">Business address</span><input name="address" required minLength={5} className="input" /></label>
    <label><span className="label">Contact phone</span><input name="contact_phone" type="tel" required minLength={8} className="input" /></label>
    <label><span className="label">GSTIN (optional)</span><input name="gstin" className="input" /></label>
    <fieldset className="space-y-2"><legend className="label">Choose your plan</legend>
      {plans.map((p, i) => { const paid = Number(p.price_inr_monthly) > 0; const off = paid && !paidOpen;
        return (<label key={p.id} className={`flex items-center justify-between gap-3 rounded-xl border-2 border-line p-3 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 ${off ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
          <span><input type="radio" name="plan_id" value={p.id} defaultChecked={i === 0} disabled={off} className="mr-2 accent-[#FE8C2B]" /><b>{p.name}</b>, up to {p.max_vehicles} vehicles</span>
          <b>{paid ? `₹${Number(p.price_inr_monthly).toLocaleString('en-IN')} / 30 days` : 'Free'}</b></label>); })}
      <p className="text-xs text-subtle">{paidOpen ? 'For a paid plan, WhatsApp opens after you submit so you can request your payment QR. You can change plan later.' : 'Paid plans open soon. Start on Basic for now.'}</p></fieldset>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="provider_terms" required className="mt-1 h-4 w-4 accent-[#FE8C2B]" /><span>I confirm that I hold every licence, permit, registration and insurance needed to rent out my vehicles, that the information I give is accurate, and I accept the <a href="/terms#providers" target="_blank" className="font-bold text-brand-700 underline">Provider terms</a> and <a href="/terms#memberships" target="_blank" className="font-bold text-brand-700 underline">membership terms</a>.</span></label>
    {state?.error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm font-semibold text-red-300">{state.error}</p>}
    <button className="btn w-full" disabled={pending}>{pending ? (<><span className="spinner" aria-hidden="true" />Submitting…</>) : 'Submit for verification'}</button></form>);
}

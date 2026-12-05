import Link from 'next/link';
import { requireUser } from '@/lib/auth';

const activeStatuses = ['requested', 'accepted_awaiting_payment', 'confirmed', 'handed_over'];

export default async function AccountDashboard() {
  const { sb, user } = await requireUser();
  const { data: bookings } = await sb.from('bookings')
    .select('id,status,start_at,rental_amount,vehicles(title),provider_profiles(business_name)')
    .eq('customer_id', user.id).order('created_at', { ascending: false }).limit(50);
  const all = bookings ?? [];
  const active = all.filter((b: any) => activeStatuses.includes(b.status));
  const completed = all.filter((b: any) => b.status === 'completed').length;
  const statusLabel: Record<string, string> = {
    requested: 'Waiting for provider', accepted_awaiting_payment: 'Accepted', confirmed: 'Confirmed',
    handed_over: 'In progress', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled', expired: 'Expired',
  };

  return <div className="space-y-6">
    <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-brand-900/60 p-6 md:p-9">
      <h1 className="font-display text-3xl font-extrabold">Your rental dashboard</h1>
      <p className="mt-2 max-w-xl text-muted">Find a vehicle, keep track of booking requests, and contact the owner when a booking is confirmed.</p>
      <Link href="/vehicles" className="btn mt-5">Browse vehicles</Link>
    </section>

    <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {[["Active bookings", active.length], ["Completed trips", completed], ["All bookings", all.length]].map(([label, value]) =>
        <div key={label} className="card"><b className="font-display text-3xl font-extrabold">{value}</b><p className="mt-1 text-xs font-semibold text-subtle">{label}</p></div>)}
    </section>

    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3"><h2 className="font-display text-2xl font-extrabold">Recent bookings</h2><Link href="/account/bookings" className="text-sm font-bold text-brand-700 underline">All bookings</Link></div>
      {all.length ? all.slice(0, 5).map((b: any) => <article key={b.id} className="card flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold">{b.vehicles?.title ?? 'Vehicle'}</h3><p className="text-sm text-muted">{new Date(b.start_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p><p className="text-xs text-subtle">{b.provider_profiles?.business_name ?? 'Rental provider'}</p></div>
        <span className={`badge ${['confirmed', 'handed_over', 'completed'].includes(b.status) ? 'badge-ok' : ['rejected', 'cancelled', 'expired'].includes(b.status) ? 'badge-bad' : 'badge-warn'}`}>{statusLabel[b.status] ?? b.status}</span>
      </article>) : <div className="card py-8 text-center"><p className="text-muted">No bookings yet. Browse local vehicles to get started.</p><Link href="/vehicles" className="mt-3 inline-block font-bold text-brand-700 underline">Find a vehicle</Link></div>}
    </section>
  </div>;
}

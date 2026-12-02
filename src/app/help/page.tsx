import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { whatsappInfo } from "@/lib/support";
import { company } from "@/lib/company";
import TicketForm from "@/components/TicketForm";
import Icon from "@/components/Icon";
export const metadata = { title: "Help & support | ROOVO" };

const FAQ: [string, React.ReactNode][] = [
  [
    "How does booking work?",
    "Pick a vehicle and your dates, then send a request. The owner accepts or rejects it. Once accepted, the booking is confirmed and you arrange pickup with the owner.",
  ],
  [
    "Do I pay ROOVO anything to book?",
    "No. ROOVO charges customers no booking fee and takes no online payment. You pay the owner directly, as agreed with them.",
  ],
  [
    "How do I cancel a booking?",
    <>
      Open{" "}
      <Link
        href="/account/bookings"
        className="font-bold text-brand-700 underline"
      >
        My bookings
      </Link>{" "}
      and tap Cancel on the booking. The owner is told straight away.
    </>,
  ],
  [
    "I forgot my password",
    <>
      Use{" "}
      <Link
        href="/forgot-password"
        className="font-bold text-brand-700 underline"
      >
        Forgot password
      </Link>{" "}
      and we will email you a reset link.
    </>,
  ],
  [
    "How do I list my vehicles?",
    <>
      <Link
        href="/register?as=provider"
        className="font-bold text-brand-700 underline"
      >
        Sign up as a rental business
      </Link>
      , add your documents, and our team reviews them. Once verified you can add
      vehicles with photos.
    </>,
  ],
  [
    "How do provider plans work?",
    <>
      Basic is free. Paid plans last 30 days and never renew by themselves. See{" "}
      <Link href="/pricing" className="font-bold text-brand-700 underline">
        Pricing
      </Link>
      ; you request a plan and we confirm your payment on WhatsApp.
    </>,
  ],
];

export default async function Help() {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  const wa = whatsappInfo();
  const { data: tickets } = user
    ? await sb
        .from("support_tickets")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
    : { data: [] as any[] };
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-extrabold">Help & support</h1>
        <p className="text-muted">Quick answers below, or reach us directly.</p>
      </div>

      <section className="rounded-3xl bg-grad p-px">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-[calc(1.5rem-1px)] bg-canvas p-6 md:p-7">
          <div className="space-y-1">
            <p className="font-display text-xl font-extrabold md:text-2xl">
              Feel free to text us on WhatsApp for more assistance.
            </p>
            {wa && (
              <p className="font-display text-lg font-bold gradient-text">
                {wa.shown}
              </p>
            )}
            <p className="text-sm text-muted">Support hours: {company.hours}</p>
          </div>
          {wa ? (
            <a
              href={wa.link("Hello ROOVO team, I need some help with…")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#25D366] px-6 font-bold text-[#052e16] shadow-[0_10px_26px_-10px_rgb(37_211_102/0.7)] transition hover:brightness-110 active:scale-95"
            >
              <Icon name="chat" size={20} />
              Chat on WhatsApp
            </a>
          ) : (
            <p className="text-sm text-muted">
              Our WhatsApp number is being set up. Please use the message form
              below or the{" "}
              <Link
                href="/contact"
                className="font-bold text-brand-700 underline"
              >
                Contact page
              </Link>
              .
            </p>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold">Quick answers</h2>
        {FAQ.map(([q, a]) => (
          <details
            key={q}
            className="group rounded-2xl border border-line bg-surface px-4 py-3 open:border-brand-600/50"
          >
            <summary className="cursor-pointer list-none font-bold marker:content-none">
              {q}
            </summary>
            <p className="mt-2 text-sm text-muted">{a}</p>
          </details>
        ))}
      </section>

      {user ? (
        <section className="space-y-4">
          <TicketForm />
          {tickets?.length ? (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold">Your messages</h2>
              {tickets.map((t: any) => (
                <div key={t.id} className="card space-y-1 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <b>{t.subject}</b>
                    <span className="badge badge-muted capitalize">
                      {t.status.replace("_", " ")}
                    </span>
                  </p>
                  <p className="text-muted">{t.message}</p>
                  {t.admin_reply && (
                    <p className="mt-2 rounded-xl bg-brand-50 p-3">
                      <b>Reply:</b> {t.admin_reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="card space-y-3 text-center">
          <h2 className="font-display text-lg font-bold">
            Prefer to write to us?
          </h2>
          <p className="text-sm text-muted">
            Log in to send a message and see our replies here.
          </p>
          <div className="flex justify-center gap-2">
            <Link href="/login?next=/help" className="btn">
              Log in
            </Link>
            <Link href="/register" className="btn-ghost">
              Create account
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

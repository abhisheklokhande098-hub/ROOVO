"use client";
import { useActionState } from "react";
import { createTicket } from "@/app/actions2";
/** Support message form: shows a clear success or error message and keeps your text if something goes wrong. */
export default function TicketForm() {
  const [state, action, pending] = useActionState(createTicket, null as any);
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-display text-lg font-bold">Send us a message</h2>
      <label>
        <span className="label">Subject</span>
        <input
          name="subject"
          required
          minLength={3}
          maxLength={150}
          defaultValue={state?.values?.subject ?? ""}
          className="input"
        />
      </label>
      <label>
        <span className="label">How can we help?</span>
        <textarea
          name="message"
          required
          minLength={5}
          maxLength={2000}
          defaultValue={state?.values?.message ?? ""}
          className="input min-h-28"
        />
      </label>
      {state?.error && (
        <p
          role="alert"
          className="rounded-xl bg-red-500/10 p-3 text-sm font-semibold text-red-300"
        >
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p
          role="status"
          className="rounded-xl bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-300"
        >
          {state.ok}
        </p>
      )}
      <button className="btn" disabled={pending}>
        {pending ? (
          <>
            <span className="spinner" aria-hidden="true" />
            Sending…
          </>
        ) : (
          "Send message"
        )}
      </button>
    </form>
  );
}

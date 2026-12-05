'use client';
import { useActionState } from 'react';
import { verifyRegistrationAge } from '@/app/actions';

export default function AgeVerification({ minimumAge = 13, asProvider = false }: { minimumAge?: number; asProvider?: boolean }) {
  const [state, action, pending] = useActionState(verifyRegistrationAge, null as any);

  return (
    <div className="p-6 md:p-9 space-y-4">
      <h2 className="font-display text-2xl font-extrabold">Age verification</h2>
      <p className="text-muted">
        ROOVO is intended for users who are at least {minimumAge} years old. Please confirm your age.
      </p>
      {state?.error && (
        <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm font-semibold text-red-300">
          {state.error}
        </p>
      )}
      <form action={action} className="space-y-3">
        {asProvider && <input type="hidden" name="as" value="provider" />}
        <label>
          <span className="label">Date of birth</span>
          <input
            type="date"
            name="dob"
            required
            className="input"
          />
        </label>
        <button type="submit" className="btn w-full" disabled={pending}>
          {pending ? 'Verifying…' : 'Verify age'}
        </button>
      </form>
    </div>
  );
}

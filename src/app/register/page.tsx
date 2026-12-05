import AuthForm from '@/components/AuthForm';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { cookies } from 'next/headers';

export default async function Register({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const sp = await searchParams;
  const dob = (await cookies()).get('roovo_age_dob')?.value ?? '';
  const [year, month, day] = /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob.split('-').map(Number) : [0, 0, 0];
  const birth = new Date(Date.UTC(year, month - 1, day));
  const today = new Date();
  let age = today.getUTCFullYear() - year;
  if (today.getUTCMonth() < month - 1 || (today.getUTCMonth() === month - 1 && today.getUTCDate() < day)) age--;
  const ageVerified = !!dob && birth.getUTCFullYear() === year && birth.getUTCMonth() === month - 1 && birth.getUTCDate() === day && birth <= today && age >= 13;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();

  // Existing users who choose "List your vehicles" should go straight to provider onboarding.
  if (user) redirect(sp.as === 'provider' ? '/provider' : '/');

  return <AuthForm mode="register" next={sp.as === 'provider' ? '/provider' : undefined} ageVerified={ageVerified} dateOfBirth={ageVerified ? dob : ''} />;
}

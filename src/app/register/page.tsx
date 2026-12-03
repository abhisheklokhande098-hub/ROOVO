import AuthForm from '@/components/AuthForm';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export default async function Register({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();

  // Existing users who choose "List your vehicles" should go straight to provider onboarding.
  if (user) redirect(sp.as === 'provider' ? '/provider' : '/');

  return <AuthForm mode="register" next={sp.as === 'provider' ? '/provider' : undefined} />;
}

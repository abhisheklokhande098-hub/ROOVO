import AuthForm from '@/components/AuthForm';
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  return <AuthForm mode="login" next={sp.next} />;
}

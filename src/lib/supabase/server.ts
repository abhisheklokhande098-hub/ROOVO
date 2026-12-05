import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
type CookieToSet = { name: string; value: string; options?: any };
export async function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = [process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY]
    .find((value) => value && !/your_value_here|placeholder/i.test(value));
  if (!url || !key) {
    throw new Error('Missing Supabase URL or public API key. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.');
  }
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list: CookieToSet[]) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {} },
    },
  });
}

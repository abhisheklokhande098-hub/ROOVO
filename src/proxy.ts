import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
type CookieToSet = { name: string; value: string; options?: any };

// Next.js 16 calls this file "proxy" (it used to be "middleware"). It refreshes the login session and guards private pages.
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = [process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY]
    .find((value) => value && !/your_value_here|placeholder/i.test(value));
  if (!url || !key) {
    throw new Error('Missing Supabase URL or public API key. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.');
  }
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: CookieToSet[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await sb.auth.getUser();
  const p = req.nextUrl.pathname;
  const isAdminPath = p === '/admin' || p.startsWith('/admin/');
  const needsLogin = isAdminPath || ['/account', '/provider', '/notifications'].some((x) => p.startsWith(x));
  if (needsLogin && !user) {
    const url = req.nextUrl.clone();
    url.pathname = isAdminPath ? '/admin-login' : '/login';
    url.search = '';
    if (!isAdminPath) url.searchParams.set('next', p);
    return NextResponse.redirect(url);
  }
  return res;
}
// skip static files (anything with a dot), Next internals, cron and the health check
export const config = { matcher: ['/((?!_next|api/cron|api/health|.*\\..*).*)'] };

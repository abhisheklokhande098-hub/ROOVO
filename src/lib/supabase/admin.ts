import { createClient } from '@supabase/supabase-js';
// Service role bypasses RLS. Use ONLY in server code after authorising the caller.
export const supabaseAdmin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    [process.env.SUPABASE_SECRET_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY].find((value) => value && !/your_value_here|placeholder/i.test(value))!,
    { auth: { persistSession: false } },
  );

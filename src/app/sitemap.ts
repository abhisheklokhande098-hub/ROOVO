import type { MetadataRoute } from 'next';
export const revalidate = 3600;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const base = configured && /^https:\/\//i.test(configured) ? configured.replace(/\/$/, '') : 'https://www.roovo.co.in';
  const pages: MetadataRoute.Sitemap = ['', '/vehicles', '/terms', '/privacy', '/refund-policy', '/contact', '/pricing', '/about', '/help'].map((p) => ({ url: `${base}${p}`, changeFrequency: p === '' ? 'weekly' : 'monthly' }));
  try {
    const { supabaseAdmin } = await import('@/lib/supabase/admin');
    const { data, error } = await supabaseAdmin().from('vehicles').select('id, created_at').eq('status', 'verified').limit(5000);
    if (error) return pages;
    return [...pages, ...(data ?? []).map((v) => ({ url: `${base}/vehicles/${encodeURIComponent(v.id)}`, changeFrequency: 'weekly' as const }))];
  } catch { return pages; }
}

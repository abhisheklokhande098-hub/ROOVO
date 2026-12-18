import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const base = configured && /^https:\/\//i.test(configured) ? configured.replace(/\/$/, '') : 'https://www.roovo.co.in';
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/api'] }], sitemap: `${base}/sitemap.xml` };
}

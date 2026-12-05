// Launch readiness check. Run:  npm run check-launch            (reads .env.local)
//                              npm run check-launch -- .env.production.local
import fs from 'node:fs';
const file = process.argv[2] || '.env.local';
const env = {};
if (fs.existsSync(file)) for (const l of fs.readFileSync(file, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/); if (m) env[m[1]] = m[2].trim(); }
else console.log(`(${file} not found: checking nothing in it)`);
let bad = 0, warn = 0;
const ok = (m) => console.log('  OK      ' + m), no = (m) => { bad++; console.log('  MISSING ' + m); }, wn = (m) => { warn++; console.log('  CHECK   ' + m); };
console.log(`\nLaunch check using ${file}\n`);
const configured = (v) => v && !/your_value_here|placeholder/i.test(v);
const publicKey = [env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, env.NEXT_PUBLIC_SUPABASE_ANON_KEY].find(configured);
const secretKey = [env.SUPABASE_SECRET_KEY, env.SUPABASE_SERVICE_ROLE_KEY].find(configured);
configured(env.NEXT_PUBLIC_SUPABASE_URL) ? ok('NEXT_PUBLIC_SUPABASE_URL') : no('NEXT_PUBLIC_SUPABASE_URL');
configured(env.CRON_SECRET) ? ok('CRON_SECRET') : no('CRON_SECRET');
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || '';
let projectRef = '';
try { projectRef = new URL(supabaseUrl).hostname.split('.')[0]; } catch {}
for (const [label, value, acceptedPrefix, legacyRole, envName] of [
  ['public API key', publicKey, 'sb_publishable_', 'anon', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'],
  ['server secret key', secretKey, 'sb_secret_', 'service_role', 'SUPABASE_SECRET_KEY'],
]) {
  if (!value) { no(envName); continue; }
  if (value.startsWith(acceptedPrefix)) { ok(`Supabase ${label} configured`); continue; }
  if (value.startsWith('sb_')) { no(`Supabase ${label} has an unsupported key type`); continue; }
  try {
    const claims = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString('utf8'));
    if (claims.exp && claims.exp <= Date.now() / 1000) no(`Supabase ${label} JWT has expired; replace it with a current API key`);
    else if (projectRef && claims.ref && claims.ref !== projectRef) no(`Supabase ${label} is for a different project than NEXT_PUBLIC_SUPABASE_URL`);
    else if (claims.role && claims.role !== legacyRole) no(`Supabase ${label} has the wrong role`);
    else ok(`Supabase ${label} configured`);
  } catch {
    no(`Supabase ${label} key format is invalid`);
  }
}
const site = env.NEXT_PUBLIC_SITE_URL || ''; /^https:\/\//.test(site) && !site.includes('localhost') ? ok('NEXT_PUBLIC_SITE_URL is your live https address') : no('NEXT_PUBLIC_SITE_URL must be your live https address (not localhost)');
for (const k of ['COMPANY_NAME', 'COMPANY_ADDRESS', 'SUPPORT_EMAIL', 'SUPPORT_PHONE', 'GRIEVANCE_OFFICER_NAME']) env[k] ? ok(k + ' (shown on legal pages)') : no(k + ' (shown on legal pages)');
const wa = (env.WHATSAPP_NUMBER || '').replace(/\D/g, ''); wa.length >= 10 ? ok('WHATSAPP_NUMBER') : no('WHATSAPP_NUMBER');
env.UPI_ID ? ok('UPI_ID') : wn('UPI_ID empty: no ready-made QR in Admin (only needed when paid plans are open)');
env.COMPANY_GSTIN ? ok('COMPANY_GSTIN') : wn('COMPANY_GSTIN empty (fine if you are not GST-registered yet; ask your CA)');
env.RESEND_API_KEY && env.EMAIL_FROM ? ok('Email notifications configured') : wn('RESEND_API_KEY / EMAIL_FROM empty: no emails for bookings or verification');
env.LEGAL_REVIEWED === 'true' ? ok('LEGAL_REVIEWED=true (draft banner hidden)') : wn('LEGAL_REVIEWED is not true: legal pages still show a DRAFT banner. Set it after a lawyer reviews them.');
console.log(env.PAID_PLANS_OPEN === 'true' ? '  INFO    PAID_PLANS_OPEN=true: providers can request paid plans. Be sure your business bank/UPI account is ready.' : '  INFO    PAID_PLANS_OPEN is not true: paid plans show "opening soon" (good for a pilot launch).');
// leftover [placeholders] in the public pages
const pages = ['terms', 'privacy', 'refund-policy', 'about', 'pricing', 'contact'];
let found = 0;
for (const p of pages) { const f = `src/app/${p}/page.tsx`; if (!fs.existsSync(f)) continue;
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (/import |export |const |=>/.test(line) && !/<p|<li|<h2|<div/.test(line)) return;
    for (const m of line.matchAll(/\[[A-Za-z][^\]\[]{3,200}\]/g)) { if (/string\[\]|\[0\]|\[id\]/.test(m[0])) continue; found++; console.log(`  PLACEHOLDER ${f}:${i + 1}  ${m[0].slice(0, 70)}`); } }); }
found ? (bad += found) : ok('no [placeholders] left in legal and info pages');
console.log(`\n${bad ? bad + ' item(s) to fix before launch. ' : 'All required items are set. '}${warn ? warn + ' to double-check.' : ''}\n`);
process.exit(bad ? 1 : 0);

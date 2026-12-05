# ROOVO go-live checklist (public launch)
## Accounts
GitHub, Supabase (Pro), Netlify (free commercial-use plan, or Vercel Pro), Resend (email), UptimeRobot, your registrar. Turn on 2-step login on ALL of them.
## Order
1. Business + legal basics (see chat guide): registration, bank account, GST decision with a CA, lawyer review of /terms /privacy /refund-policy.
2. New production Supabase project (Mumbai) > run supabase/ALL_MIGRATIONS.sql > upgrade to Pro > Auth: Confirm email ON > custom SMTP (Resend) > paste docs/email-templates.
3. Push code to GitHub > import into Netlify > add environment variables (.env.example lists them) > deploy.
4. Domain: www.roovo.co.in primary, HTTPS on. Supabase Auth URL config: Site URL https://www.roovo.co.in and redirect https://www.roovo.co.in/**
5. GitHub Actions secrets SITE_URL and CRON_SECRET (daily job). UptimeRobot on /api/health.
6. Create the production admin: ADMIN_EMAIL=... ADMIN_PASSWORD=... node --env-file=.env.production.local scripts/create-admin.mjs
7. Test the full flow on the live site. Then set LEGAL_REVIEWED=true when the lawyer has approved the pages, and PAID_PLANS_OPEN=true when you can legally and practically take plan payments.
8. DMCA: Register agent with US Copyright Office ($6 fee), create /dmca page, add footer link.
## Every day (admin)
Verify new providers and vehicles, answer support tickets, confirm plan payments in Admin > Plan payments only after seeing the money in the bank.

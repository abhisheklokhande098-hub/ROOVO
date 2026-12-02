# Hosting ROOVO on Railway

1. Railway > New Project > Deploy from GitHub repo > roovo.
2. Service > Variables: add every variable from .env.example BEFORE the first deploy (NEXT_PUBLIC_* values are baked in at build time; change them => redeploy).
3. Service > Settings: Region = Southeast Asia (Singapore, nearest to Mumbai); turn App Sleeping/Serverless OFF; Healthcheck Path = /api/health (railway.toml sets it too).
4. Settings > Networking > Generate Domain to test, then Custom Domain = www.roovo.co.in. Add BOTH records Railway shows at your registrar: the CNAME and the TXT (without the TXT the domain returns 404).
5. Registrar: forward roovo.co.in (no www) to https://www.roovo.co.in with a 301 redirect.
6. NEXT_PUBLIC_SITE_URL = https://www.roovo.co.in, then redeploy. Supabase > Authentication > URL Configuration: Site URL + https://www.roovo.co.in/**
7. GitHub repo > Settings > Secrets > Actions: SITE_URL and CRON_SECRET (daily job in .github/workflows/daily-job.yml).
8. Workspace settings > Usage: set a usage limit and alerts. UptimeRobot on /api/health.
   Rollback: Deployments tab > pick an older deployment > Redeploy (images are kept for a limited time).

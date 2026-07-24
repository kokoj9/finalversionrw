# RepEngine - Vercel Deployment Guide

Complete step-by-step guide to deploy your Review Reputation Engine to Vercel
with live Supabase database, Twilio SMS, Google OAuth, and cron jobs.

---

## Prerequisites

You will need:
- A Supabase database (free at supabase.com)
- A Twilio account with a phone number (trial or paid)
- Google OAuth credentials (Google Cloud Console)
- A GitHub account (to push the code)

---

## Step 1: Push your code to GitHub

```bash
git init
git add .
git commit -m "RepEngine - production ready"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/repengine.git
git push -u origin main
```

Make the repo public (required for free GitHub Actions cron) or private
(use Vercel Cron instead).

---

## Step 2: Deploy to Vercel

1. Go to https://vercel.com and sign in with GitHub
2. Click Add New > Project
3. Import your repengine repository
4. Vercel auto-detects Next.js. Do NOT change any build settings.
5. Click Environment Variables and add ALL of these (replace placeholders with your real values):

| Name | Value |
|------|-------|
| `DATABASE_URL` | `YOUR_SUPABASE_POSTGRESQL_URL` |
| `APP_URL` | `https://your-app-name.vercel.app` |
| `SESSION_SECRET` | `GENERATE_A_RANDOM_SECRET` (run: openssl rand -hex 32) |
| `TWILIO_ACCOUNT_SID` | `YOUR_TWILIO_ACCOUNT_SID` |
| `TWILIO_AUTH_TOKEN` | `YOUR_TWILIO_AUTH_TOKEN` |
| `TWILIO_FROM_NUMBER` | `YOUR_TWILIO_PHONE_NUMBER` |
| `GOOGLE_CLIENT_ID` | `YOUR_GOOGLE_CLIENT_ID` |
| `GOOGLE_CLIENT_SECRET` | `YOUR_GOOGLE_CLIENT_SECRET` |
| `GOOGLE_REDIRECT_URI` | `https://your-app-name.vercel.app/api/auth/google/callback` |
| `TOKEN_ENCRYPTION_KEY` | `GENERATE_RANDOM_64_CHAR_HEX` (run: openssl rand -hex 32) |
| `CRON_SECRET` | `GENERATE_A_RANDOM_SECRET` (run: openssl rand -hex 32) |
| `WEBHOOK_SECRET` | `GENERATE_A_RANDOM_SECRET` (run: openssl rand -hex 32) |
| `EMAIL_INBOUND_CONFIGURED` | `true` |

6. Click Deploy
7. Wait 2-3 minutes for the build to complete

The build script automatically switches Prisma to PostgreSQL when it detects
a postgresql:// DATABASE_URL. No manual schema editing needed.

---

## Step 3: Initialize the database

After the first deploy, create the tables on Supabase:

```bash
# From your local machine with the Supabase URL
export DATABASE_URL="YOUR_SUPABASE_POSTGRESQL_URL"
bun run db:push
bun run seed   # optional: loads demo data
```

Or use the Supabase SQL Editor to run the schema manually.

---

## Step 4: Update Google OAuth redirect URI

1. Go to https://console.cloud.google.com/apis/credentials
2. Click your OAuth 2.0 Client ID
3. Under Authorized redirect URIs, add:
   ```
   https://your-app-name.vercel.app/api/auth/google/callback
   ```
4. Save

---

## Step 5: Set up the daily cron job

The included vercel.json automatically schedules a daily cron at 9:00 AM UTC.
Vercel runs this free on the Hobby plan.

To verify: Vercel dashboard > your project > Cron Jobs.

Or test manually:
```bash
curl -X POST "https://your-app-name.vercel.app/api/cron/google-reviews?secret=YOUR_CRON_SECRET"
```

---

## Step 6: Configure Twilio inbound SMS (for STOP opt-outs)

1. Go to https://console.twilio.com
2. Phone Numbers > Manage > Active numbers
3. Click your number
4. Under Messaging, set the webhook:
   - A MESSAGE COMES IN: Webhook URL = https://your-app-name.vercel.app/api/sms/inbound
   - Method: POST
5. Save

---

## Step 7: Verify everything works

1. Visit https://your-app-name.vercel.app
2. Login as admin (use the demo credentials from the seed script)
3. Go to Setup in the sidebar - all integrations should show Live
4. Go to Clients > click a client > Integrations tab
5. Click Connect Google Business - should redirect to Google OAuth

---

## Twilio Trial Account Reminder

On a trial account, SMS only sends to verified numbers. To test:
1. Twilio console > Phone Numbers > Manage > Verified Caller IDs
2. Add your phone number and verify with the code Twilio sends

To send to any customer number, upgrade to a paid account.

---

## Troubleshooting

**Build fails**: Make sure DATABASE_URL is set to your Supabase PostgreSQL URL
in Vercel env vars. The build script auto-detects and switches Prisma provider.

**Database connection error**: Make sure DATABASE_URL is set in Vercel.
Supabase allows connections from Vercel by default.

**Google OAuth redirect mismatch**: The GOOGLE_REDIRECT_URI env var must exactly
match the authorized redirect URI in Google Cloud Console.

**Cron not running**: Vercel Cron on the free plan runs once per day. Check
Vercel dashboard > Cron Jobs. You can also use cron-job.org as a backup.

**SMS not sending**: Check Twilio console for error logs. Trial accounts only
send to verified numbers.

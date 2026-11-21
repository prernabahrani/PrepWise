# 🚀 Complete Environment Setup Guide

## Overview
Your project uses **Google Gemini API (FREE!)** for AI features, not OpenAI. No paid API required for core functionality.

---

## Step 1: Database Setup (PostgreSQL)

### Option A: Using Docker (Recommended)
```bash
# Start PostgreSQL using docker-compose
docker-compose up -d

# Verify it's running
docker-compose ps
```

### Option B: Local PostgreSQL Installation
1. [Download PostgreSQL](https://www.postgresql.org/download/)
2. Install and remember your password
3. Create a new database:
   ```bash
   psql -U postgres
   # In psql terminal:
   CREATE DATABASE ai_job_prep;
   \q
   ```

### Update your `.env.local`:
```
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=ai_job_prep
```

**To verify connection:**
```bash
npm run db:push
```

---

## Step 2: Google Gemini API (FREE) ⭐

This is your main AI provider for:
- Generating interview questions
- Providing interview feedback
- Resume analysis

### Setup:
1. Go to [Google AI Studio](https://ai.google.dev/)
2. Click **"Get API Key"** button (top right)
3. Create a new API key (it's FREE and takes 30 seconds)
4. Copy the key to `.env.local`:
   ```
   GEMINI_API_KEY=paste_your_key_here
   ```

**Important:** Google Gemini has generous free tier:
- 1,000 requests/day for free tier
- No credit card required for basic usage
- Perfect for development and testing

---

## Step 3: Clerk Authentication

Clerk handles user sign-in, sign-up, and profiles.

### Setup:
1. Visit [Clerk.com](https://clerk.com)
2. Sign up (free tier available)
3. Create a new application
4. Go to **API Keys** section
5. Copy:
   - **Secret Key** → `CLERK_SECRET_KEY`
   - **Publishable Key** → `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`

### Update `.env.local`:
```
CLERK_SECRET_KEY=your_secret_key
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_publishable_key
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/app
NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL=/onboarding
```

---

## Step 4: Hume AI (Voice Interview Feature)

Hume powers the voice-based interview feature.

### Setup:
1. Visit [Hume AI](https://www.hume.ai/)
2. Sign up (free tier available)
3. Create API credentials
4. In your Hume dashboard:
   - Get your **API Key** and **Secret Key**
   - Create an **EVI Config** and get the **Config ID**

### Update `.env.local`:
```
HUME_API_KEY=your_api_key
HUME_SECRET_KEY=your_secret_key
NEXT_PUBLIC_HUME_CONFIG_ID=your_config_id
```

---

## Step 5: Arcjet Security (Rate Limiting)

Arcjet protects your API endpoints from abuse.

### Setup:
1. Visit [Arcjet](https://arcjet.com/)
2. Sign up (free tier available)
3. Create a new project
4. Copy your API key

### Update `.env.local`:
```
ARCJET_KEY=your_arcjet_key
```

---

## Step 6: Finalize & Test

1. **Complete `.env.local` file:**
   - All values filled in (no "your_xxx_here" remaining)
   - No empty variables

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Setup database schema:**
   ```bash
   npm run db:push
   ```

4. **Run development server:**
   ```bash
   npm run dev
   ```

5. **Open in browser:**
   - Navigate to [http://localhost:3000](http://localhost:3000)
   - You should see the app and authentication flow

---

## Cost Breakdown

| Service | Cost | Why |
|---------|------|-----|
| **Google Gemini** | **FREE** ✅ | 1,000 requests/day free tier |
| **Clerk** | **FREE** | Up to 5,000 monthly active users |
| **Hume AI** | **FREE** | Free tier available |
| **PostgreSQL** | **FREE** | Open source |
| **Arcjet** | **FREE** | Free tier available |
| **Next.js** | **FREE** | Open source |

**Total cost: $0/month for development!** 🎉

---

## Troubleshooting

### "Missing environment variable" error
- Check that all required keys in `.env.local` are filled
- Restart your dev server after adding new env variables

### Database connection fails
- Verify PostgreSQL is running: `psql -U postgres`
- Check credentials match in `.env.local`
- Run `npm run db:push` to create tables

### API calls return errors
- Verify API keys are correct (copy-paste, not retyped)
- Check that APIs are enabled in your service dashboards
- Look at console logs for specific error messages

---

## Security Notes

⚠️ **Important:**
- Never commit `.env.local` to git (it's already in `.gitignore`)
- Never share your API keys
- Rotate keys if accidentally exposed
- Use environment variables, never hardcode keys

---

## Next Steps

After setup:
1. Create a Clerk user account
2. Try generating a job role and interview questions
3. Test the voice interview feature
4. Verify AI feedback generation

All features use FREE services! 🚀

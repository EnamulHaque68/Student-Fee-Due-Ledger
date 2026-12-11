# Free Cloud Deployment Guide ($0/Month Stack)

Deploy **Student Fee & Due Ledger** live on the public internet at **$0/month** from GitHub (`https://github.com/EnamulHaque68/student-fee-due-ledger`) using four free-tier services:

1. **PostgreSQL:** [Neon](https://neon.tech/) (permanent free PostgreSQL with SSL)
2. **Redis:** [Upstash](https://upstash.com/) (free serverless Redis with `rediss://`)
3. **Backend (.NET 8 Web API + Swagger):** [Render](https://render.com/) (free Docker Web Service via [render.yaml](../render.yaml) & [backend/Dockerfile](../backend/Dockerfile))
4. **Frontend (React + Vite SPA):** [Vercel](https://vercel.com/) (free GitHub deployment with SPA rewrites via [frontend/vercel.json](../frontend/vercel.json))

---

## Step 1 — Create Free PostgreSQL on Neon
1. Sign up/in at https://neon.tech (using GitHub) and create a project (e.g. `student-fee-ledger`).
2. Copy the **Connection string** (`postgresql://user:password@.../neondb?sslmode=require`).

## Step 2 — Create Free Redis on Upstash
1. Sign up/in at https://upstash.com and create a **Redis Database** (free tier).
2. Copy the **`rediss://default:...@...:6379`** Redis URL.

## Step 3 — Deploy Backend (.NET 8) on Render (Free Tier)
1. Sign in at https://render.com with GitHub.
2. Click **New + -> Blueprint** (or **Web Service**), choose `EnamulHaque68/student-fee-due-ledger` (`main` branch).
   - Render detects [render.yaml](../render.yaml) automatically (`rootDir: backend`, `dockerfilePath: Dockerfile`, `plan: free`, `healthCheckPath: /health/live`).
3. Set these Environment Variables on Render:
   - `ConnectionStrings__PostgreSQL` = `<your Neon postgresql://... URL>`
   - `ConnectionStrings__Redis` = `<your Upstash rediss://... URL>`
   - `CORS_ALLOWED_ORIGINS` = `http://localhost:5173` *(update after Step 4 to your Vercel URL, e.g. `https://student-fee-due-ledger.vercel.app`)*
   - `AUTO_MIGRATE` = `true` *(automatically runs EF Core migrations on startup)*
   - `ENABLE_SWAGGER` = `true` *(optional: exposes `/swagger` on your Render URL)*
4. Deploy and copy your live Render backend URL (e.g. `https://student-fee-ledger-api.onrender.com`).
5. Verify `/health` returns `"status": "Healthy"` for both PostgreSQL and Redis.

## Step 4 — Deploy Frontend (React + Vite) on Vercel (Free Tier)
1. Sign in at https://vercel.com with GitHub -> **Add New -> Project** -> import `EnamulHaque68/student-fee-due-ledger`.
2. Set **Root Directory** to `frontend` (Framework Preset: `Vite`).
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://student-fee-ledger-api.onrender.com` *(your exact Render URL from Step 3, no trailing slash)*
4. Click **Deploy** and copy your live Vercel URL (e.g. `https://student-fee-due-ledger.vercel.app`).
5. Go back to **Render -> Environment -> `CORS_ALLOWED_ORIGINS`**, set it to your exact Vercel URL (`https://student-fee-due-ledger.vercel.app`), and save (Render auto-restarts).

> **Free-Tier Note:** Render's free web service sleeps after 15 minutes of inactivity; the first request after idle takes ~30–50 seconds to wake up, then runs at full speed.

# Deployment

A live copy runs on Render at https://bijli-buddy.onrender.com. Hosting plans and prices change, so check the current terms of each service.

## Option A: one container

The `Dockerfile` builds the frontend and serves it from FastAPI on one address. No CORS setup is needed.

```bash
docker build -t bijli-buddy .
docker run -p 8000:8000 -v bijli-data:/data bijli-buddy
```

Set `DATABASE_URL` to a PostgreSQL address on any host whose disk is temporary. Otherwise all entries are lost on restart.

### Render, with the included blueprint

`render.yaml` describes the container and its database. In Render choose **New > Blueprint**, connect this repository and press **Deploy Blueprint**. Free services sleep after 15 minutes without visitors and take about a minute to wake. Free databases expire after 30 days ([Render's terms](https://render.com/docs/free)).

To turn on adding appliances by photo, create a key in [Google AI Studio](https://aistudio.google.com/apikey). In Render open the web service, then **Environment**, add `GEMINI_API_KEY` and save. Never put the key in the repository.

### Google Cloud Run

Cloud Run's disk is temporary, so use PostgreSQL such as Cloud SQL. Store secrets in Secret Manager.

```bash
gcloud config set project YOUR_PROJECT
printf '%s' 'postgresql://USER:PASSWORD@HOST:5432/DB' | gcloud secrets create bijli-database-url --data-file=-

gcloud run deploy bijli-buddy --source . --region asia-south1 --allow-unauthenticated \
  --memory 1Gi --set-secrets DATABASE_URL=bijli-database-url:latest
```

The service account needs the Secret Manager Secret Accessor role. For a short demo without a database, leave out `--set-secrets` and add `--max-instances 1`. Entries then disappear when the instance stops.

## Option B: separate frontend and backend

**Backend, for example on Render**

1. Create a PostgreSQL database and copy its internal address.
2. Create a web service from the repository, with root directory `backend`.
3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Health check path: `/health`
6. Variables: `DATABASE_URL`, `CORS_ORIGINS=https://your-frontend.vercel.app`, and optionally `GEMINI_API_KEY`.

**Frontend, for example on Vercel or Netlify**

1. Import the repository with root directory `frontend`.
2. Build command `npm run build`, output directory `dist`.
3. Variable: `VITE_API_URL=https://your-backend-address`. This value is public.

Page addresses are already handled by `vercel.json` and `public/_redirects`.

## After deploying

1. Open `/health` on the backend. It should return `"status":"ok"` and `"database":"postgresql"`. If it says `sqlite` on a host with a temporary disk, entries are lost at every restart, so set `DATABASE_URL`.
2. Load the demo, reload the page, and check that the data stays.
3. Serve only over HTTPS, because the workspace id is what protects each person's data.

# Tessera web

Next.js frontend for the multimodal RAG API.

```bash
cd web
npm install
cp .env.local.example .env.local
npm run dev
```

Requires the FastAPI server on `http://localhost:8000`:

```bash
uv run python scripts/serve.py --host 0.0.0.0 --port 8000 --reload
```

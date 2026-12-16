# SmartRead Python Backend (FastAPI)

Backend pengganti Langflow untuk SmartRead. Fitur utama:
- Ingest PDF (`/api/ingest`) + ekstraksi teks per halaman (pypdf)
- Retrieval konteks ringan (lexical scoring, hemat RAM)
- Satu wadah terpadu **Citation & Synthesis Tool**
- Patokan gaya sitasi/narasi: `/human`, `/natural`, atau default
- Respons memisahkan `formatted_text_with_citations` dan `sources`

## Jalankan lokal

```bash
cd backend-python
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
set GEMINI_API_KEY=YOUR_KEY_HERE
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## Endpoint
- `GET /health`
- `POST /api/ingest` (multipart form: `file`, optional `session_id`)
- `POST /api/chat` (JSON: `message`, `session_id`, optional `citation_style`, optional `stream`)

`citation_style` didukung via parameter atau prefix pesan (`/human ...`, `/natural ...`).

## Deploy Render (Free)
- Root directory: `backend-python`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Env var: `GEMINI_API_KEY`

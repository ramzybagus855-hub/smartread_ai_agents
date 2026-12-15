# SmartRead — Asisten Baca Pintar (Landing Page & Langflow RAG Client)

Website **Landing Page** terintegrasi untuk AI Agent **SmartRead** (*Conversational Cartography Unlocked*), dibangun dengan **Next.js (App Router, TypeScript, Tailwind CSS)** dan terhubung ke flow Langflow **`SmartRead RAG`** (`id: 039eef77-fb6e-4853-9f12-7307eed419ed`).

## Arsitektur Flow (Dari JSON Langflow `1.13.1`)

1. **Alur Ingesti (Upper Flow)**:
   - `File-ZRMQe` (`Read File`, opsional Docling Advanced Parser)
   - `SplitText-I2ANr` (`chunk_size: 1000`, `chunk_overlap: 200`)
   - `GoogleGenerativeAIEmbeddingsComponent-T56eu` (`models/gemini-embedding-001`)
   - `AstraDBVectorStoreComponent-qQxnd` (Database `pj_db`, Keyspace `default_keyspace`, Collection `agent_002`)
2. **Alur Agent RAG (Lower Flow)**:
   - `ChatInput-1MAL0` → `Agent-Ldo4b` (*Asisten Baca Pintar*, `gemini-3.8-flash`, `temperature: 0.1`, `n_messages: 100`)
   - Tool: `AstraDBVectorStoreComponent-ygSRx` (`search_documents`, `number_of_results: 4`, `Vector Search`), `Current Date`, `Calculator`
   - `ChatOutput-34ruu`

## Prasyarat & Menjalankan Lokal

1. Pastikan **Node.js v20+** dan **npm** sudah terpasang.
2. Jalankan **Langflow (v1.13.1+)** (lokal `http://127.0.0.1:7860` atau Langflow Cloud), impor flow JSON `SmartRead RAG`, dan isi Global Variables:
   - `GOOGLE_API_KEY`
   - `ASTRA_DB_API_ENDPOINT`
   - `ASTRA_DB_APPLICATION_TOKEN`
3. Salin `.env.example` menjadi `.env.local` dan sesuaikan nilainya:
   ```bash
   cp .env.example .env.local
   ```
4. Instal dependensi dan jalankan server development:
   ```bash
   npm install
   npm run dev
   ```
5. Buka `http://localhost:3000`.

## Pengujian

```bash
npm run test
npm run typecheck
npm run lint
npm run build
```

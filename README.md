# NoteFlow AI — AI-Powered Document Intelligence Platform

A complete full-stack **React.js + Node.js + MongoDB** document intelligence platform featuring a unified SaaS Dashboard and **five major functional modules**:

1. **PDF Studio** — 18 real iLovePDF-style tools:
   - Merge, Split (every N pages or ranges → ZIP), Compress, Rotate, Organize (thumbnail reorder/rotate/delete), Delete Pages, Extract Pages
   - PDF ↔ Word (`.docx`), PDF → JPG (high-res canvas rendering + ZIP), JPG/PNG → PDF
   - Edit PDF (text overlays, highlights, rectangles, metadata), Sign PDF (draw/type signature placed visually), Watermark, Page Numbers
   - Protect PDF (password encryption), Unlock PDF (real decryption), OCR PDF (multi-page scanned PDF → searchable PDF)
2. **Resume Intelligence**
   - Upload PDF/DOCX resumes for deterministic ATS scoring (0–100) across 5 weighted categories
   - Formatting & contact checks, skill taxonomy detection, job description keyword matching & missing skills identification
   - AI-powered improvement suggestions (Gemini/OpenAI/Custom or local recruiter rules)
   - Split-screen Resume Builder with 3 templates (Modern Indigo, Classic Serif, Minimal Teal) + real PDF/DOCX export & saved library
3. **Handwriting OCR Studio**
   - Handwritten image & multi-page PDF OCR
   - **English (`eng`)**, **Hindi / हिन्दी (`hin`)**, and **English + Hindi (`eng+hin`)** support
   - Drawing pad with sample note, live preprocessing sliders (grayscale, contrast, threshold), side-by-side original + editable text, confidence score, and TXT/DOCX/PDF export
4. **AI Document Assistant**
   - **Chat with PDF** using chunked page-tagged retrieval (RAG) with inline source references
   - AI Summarizer (`concise`, `bullets`, `executive`, `detailed`)
   - Document Translator (12+ languages via configured cloud LLM)
   - Document Comparison (similarity %, additions/removals diff)
   - Structured Information Extractor (emails, phones, dates, URLs, amounts, entities, action items)
5. **Smart Study Workspace**
   - Rich-text notes editor with version snapshots, tags, pinning, and AI Studio sidebar
   - Automatic Study Guides, MCQs & scored Quizzes, interactive flip Flashcards
   - Hierarchical **Mind Map** generator (interactive SVG diagram)
   - **Study Planner & Learning Progress** tracker (tasks & quiz attempt history)

## Quick Start

```bash
# 1. Install dependencies
npm run install:all

# 2. (Optional) Configure MongoDB & AI/OCR API keys
cp .env.example .env

# 3. Run backend (port 5000) + frontend (port 5173)
npm run dev
```

Open `http://localhost:5173`.

### MongoDB & Offline Resilience
- Configure `MONGODB_URI` in `.env` (or run your local `mongod` on `mongodb://127.0.0.1:27017/noteflow_ai`) for full MongoDB persistence via Mongoose.
- If MongoDB is stopped or not configured, NoteFlow AI automatically falls back to persistent local JSON storage (`server/data/*.json`) and clearly indicates the active DB mode in the top navigation bar.

### Production Build
```bash
npm run build
npm start
```

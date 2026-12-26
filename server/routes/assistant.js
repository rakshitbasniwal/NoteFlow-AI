import express from 'express';
import multer from 'multer';
import path from 'node:path';
import {
  chatWithDocument,
  chunkDocument,
  compareDocuments,
  extractInformation,
  translateDocument,
} from '../services/assistantService.js';
import { extractFromDocx, extractFromPdf } from '../services/documentService.js';
import { getRequestAIConfig } from '../services/configService.js';
import {
  deleteChatSession,
  getChatSession,
  listChatSessions,
  logDocumentActivity,
  upsertChatSession,
} from '../services/dbService.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

async function extractAny(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext === '.pdf' || file.mimetype === 'application/pdf') {
    const out = await extractFromPdf(file.buffer);
    return { text: out.text, pageCount: out.pageCount, docType: 'pdf' };
  }
  if (ext === '.docx' || file.mimetype.includes('wordprocessingml')) {
    const out = await extractFromDocx(file.buffer);
    return { text: out.text, pageCount: 1, docType: 'docx' };
  }
  return { text: file.buffer.toString('utf-8').trim(), pageCount: 1, docType: ext.replace('.', '') || 'txt' };
}

router.get('/sessions', async (_req, res) => {
  res.json({ sessions: await listChatSessions() });
});

router.get('/sessions/:id', async (req, res) => {
  const session = await getChatSession(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  res.json({ session });
});

router.delete('/sessions/:id', async (req, res) => {
  const ok = await deleteChatSession(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Session not found' });
  res.json({ deleted: true });
});

router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    let text = req.body?.text || '';
    let title = req.body?.title || 'Pasted Document';
    let pageCount = 1;
    let docType = 'txt';

    if (req.file) {
      const extracted = await extractAny(req.file);
      text = extracted.text;
      pageCount = extracted.pageCount;
      docType = extracted.docType;
      title = req.file.originalname;
    }

    if (!text.trim()) {
      return res.status(400).json({
        error: 'Could not extract text from this document. If it is scanned/handwritten, convert it via Handwriting OCR first.',
      });
    }

    const chunks = chunkDocument(text, pageCount);
    const session = await upsertChatSession({
      documentTitle: title,
      documentType: docType,
      pageCount,
      documentText: text.slice(0, 80000),
      chunks,
      messages: [
        {
          role: 'assistant',
          content: `Indexed "${title}" (${pageCount} page${pageCount === 1 ? '' : 's'}, ${chunks.length} searchable section${chunks.length === 1 ? '' : 's'}). Ask any question and I will answer with exact source references.`,
          sources: [],
          engine: 'NoteFlow Indexer',
          createdAt: new Date().toISOString(),
        },
      ],
    });

    await logDocumentActivity({
      title: `Indexed for AI Chat: ${title}`,
      module: 'assistant',
      action: 'chat-upload',
      fileName: title,
      fileType: docType,
      previewText: text.slice(0, 160),
      meta: { pageCount, chunks: chunks.length },
    });

    res.status(201).json({ session });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to upload document.' });
  }
});

router.post('/chat', async (req, res) => {
  try {
    const { sessionId, question = '' } = req.body || {};
    if (!question.trim()) return res.status(400).json({ error: 'Enter a question.' });
    const session = await getChatSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Document session not found. Upload a document first.' });

    const reply = await chatWithDocument({
      documentTitle: session.documentTitle,
      documentText: session.documentText,
      chunks: session.chunks,
      question,
      history: session.messages || [],
      aiConfig: getRequestAIConfig(req),
    });

    const userMsg = { role: 'user', content: question, createdAt: new Date().toISOString() };
    const botMsg = {
      role: 'assistant',
      content: reply.answer,
      sources: reply.sources,
      engine: reply.engine,
      createdAt: new Date().toISOString(),
    };
    const updated = await upsertChatSession({
      ...session,
      messages: [...(session.messages || []), userMsg, botMsg],
    });

    res.json({ session: updated, message: botMsg });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Chat failed.' });
  }
});

router.post('/translate', async (req, res) => {
  try {
    const { text = '', targetLanguage = 'Hindi' } = req.body || {};
    const result = await translateDocument({
      text,
      targetLanguage,
      aiConfig: getRequestAIConfig(req),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Translation failed.' });
  }
});

router.post('/compare', upload.fields([{ name: 'fileA', maxCount: 1 }, { name: 'fileB', maxCount: 1 }]), async (req, res) => {
  try {
    let textA = req.body?.textA || '';
    let textB = req.body?.textB || '';
    let titleA = req.body?.titleA || 'Document A';
    let titleB = req.body?.titleB || 'Document B';

    if (req.files?.fileA?.[0]) {
      const a = await extractAny(req.files.fileA[0]);
      textA = a.text;
      titleA = req.files.fileA[0].originalname;
    }
    if (req.files?.fileB?.[0]) {
      const b = await extractAny(req.files.fileB[0]);
      textB = b.text;
      titleB = req.files.fileB[0].originalname;
    }
    if (!textA.trim() || !textB.trim()) {
      return res.status(400).json({ error: 'Provide both Document A and Document B (upload files or paste text).' });
    }
    const diff = compareDocuments({ textA, titleA, textB, titleB });
    await logDocumentActivity({
      title: `Compared ${titleA} vs ${titleB}`,
      module: 'assistant',
      action: 'compare',
      fileType: 'doc',
      previewText: `${diff.similarity}% similarity • +${diff.stats.addedCount} / -${diff.stats.removedCount} lines`,
    });
    res.json(diff);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Comparison failed.' });
  }
});

router.post('/extract', upload.single('file'), async (req, res) => {
  try {
    let text = req.body?.text || '';
    let title = req.body?.title || 'Document';
    if (req.file) {
      const out = await extractAny(req.file);
      text = out.text;
      title = req.file.originalname;
    }
    const result = await extractInformation({ text, aiConfig: getRequestAIConfig(req) });
    res.json({ title, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Extraction failed.' });
  }
});

export default router;

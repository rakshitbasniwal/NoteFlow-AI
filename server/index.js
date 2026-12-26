import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import notesRouter from './routes/notes.js';
import ocrRouter from './routes/ocr.js';
import aiRouter from './routes/ai.js';
import documentsRouter from './routes/documents.js';
import pdfStudioRouter from './routes/pdfStudio.js';
import resumeRouter from './routes/resume.js';
import assistantRouter from './routes/assistant.js';
import dashboardRouter from './routes/dashboard.js';
import { getServerConfigStatus } from './services/configService.js';
import { getUploadFilePath } from './services/storageService.js';
import { connectDatabase, getDbStatus } from './services/dbService.js';
import { testVisionKey } from './services/ocrService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(cors());
app.use(express.json({ limit: '35mb' }));
app.use(express.urlencoded({ extended: true, limit: '35mb' }));

// Health & Engine Config Status
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'NoteFlow AI Document Intelligence Platform',
    version: '2.0.0',
    db: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/config/status', (_req, res) => {
  res.json({
    ...getServerConfigStatus(),
    db: getDbStatus(),
  });
});

app.post('/api/config/test-ocr-key', async (req, res) => {
  try {
    const { provider = 'gemini', apiKey = '', model = '' } = req.body || {};
    const out = await testVisionKey(provider, apiKey, model);
    res.json(out);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || 'API key validation failed.' });
  }
});

// Serve uploaded note images
app.get('/api/uploads/:filename', (req, res) => {
  const filePath = getUploadFilePath(req.params.filename);
  if (!filePath) return res.status(404).json({ error: 'Image not found' });
  res.sendFile(filePath);
});

// Platform API routes (5 Modules + Dashboard)
app.use('/api/dashboard', dashboardRouter);
app.use('/api/pdf', pdfStudioRouter);
app.use('/api/resume', resumeRouter);
app.use('/api/assistant', assistantRouter);
app.use('/api/notes', notesRouter);
app.use('/api/ocr', ocrRouter);
app.use('/api/ai', aiRouter);
app.use('/api/documents', documentsRouter);

// Serve built frontend in production
const clientDist = path.resolve(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  await connectDatabase();
  app.listen(PORT, () => {
    console.log(`NoteFlow AI v2.0 server running at http://localhost:${PORT}`);
  });
}

start();

import express from 'express';
import multer from 'multer';
import path from 'node:path';
import {
  extractFromPdf,
  extractFromDocx,
  exportToPdfBuffer,
  exportToDocxBuffer,
  exportToMarkdown,
  htmlToPlainText,
} from '../services/documentService.js';
import { textToBasicHtml } from '../services/storageService.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function safeFileName(title, ext) {
  const cleaned = (title || 'noteflow-document')
    .replace(/[^a-zA-Z0-9\-_ ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return `${cleaned || 'noteflow-document'}.${ext}`;
}

router.post('/import', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Please select a PDF, Word (.docx), Markdown, or text file.' });

    const ext = path.extname(req.file.originalname || '').toLowerCase();
    const baseTitle = path.basename(req.file.originalname || 'Imported Document', ext).replace(/[-_]+/g, ' ');

    if (ext === '.pdf' || req.file.mimetype === 'application/pdf') {
      const pdf = await extractFromPdf(req.file.buffer);
      return res.json({
        title: baseTitle,
        sourceType: 'pdf',
        content: pdf.text,
        html: textToBasicHtml(pdf.text),
        meta: {
          fileName: req.file.originalname,
          pageCount: pdf.pageCount,
          isEmptyScanned: pdf.isEmptyScanned,
        },
        warning: pdf.isEmptyScanned
          ? 'This PDF appears to contain mostly scanned images with little embedded text. Try uploading page screenshots via Scan Handwriting (OCR).'
          : null,
      });
    }

    if (
      ext === '.docx' ||
      req.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const docx = await extractFromDocx(req.file.buffer);
      return res.json({
        title: baseTitle,
        sourceType: 'docx',
        content: docx.text,
        html: docx.html || textToBasicHtml(docx.text),
        meta: {
          fileName: req.file.originalname,
          warnings: docx.messages.length,
        },
      });
    }

    if (ext === '.txt' || ext === '.md' || req.file.mimetype.startsWith('text/')) {
      const text = req.file.buffer.toString('utf-8').trim();
      return res.json({
        title: baseTitle,
        sourceType: 'imported',
        content: text,
        html: textToBasicHtml(text),
        meta: { fileName: req.file.originalname },
      });
    }

    return res.status(400).json({
      error: `Unsupported document format (${ext || req.file.mimetype}). Supported formats: .pdf, .docx, .md, .txt`,
    });
  } catch (err) {
    console.error('[Document Import Error]', err);
    res.status(500).json({ error: err.message || 'Failed to parse document.' });
  }
});

router.post('/export/pdf', async (req, res) => {
  try {
    const { title = 'Untitled Note', tags = [], html = '', content = '' } = req.body || {};
    const buffer = await exportToPdfBuffer({ title, tags, html, content });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(title, 'pdf')}"`);
    res.send(buffer);
  } catch (err) {
    console.error('[PDF Export Error]', err);
    res.status(500).json({ error: err.message || 'Failed to generate PDF.' });
  }
});

router.post('/export/docx', async (req, res) => {
  try {
    const { title = 'Untitled Note', tags = [], html = '', content = '' } = req.body || {};
    const buffer = await exportToDocxBuffer({ title, tags, html, content });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(title, 'docx')}"`);
    res.send(buffer);
  } catch (err) {
    console.error('[DOCX Export Error]', err);
    res.status(500).json({ error: err.message || 'Failed to generate Word document.' });
  }
});

router.post('/export/markdown', (req, res) => {
  const { title = 'Untitled Note', tags = [], html = '', content = '' } = req.body || {};
  const md = exportToMarkdown({ title, tags, html, content });
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(title, 'md')}"`);
  res.send(md);
});

router.post('/export/txt', (req, res) => {
  const { title = 'Untitled Note', html = '', content = '' } = req.body || {};
  const text = `${title}\n${'='.repeat(Math.min(title.length, 60))}\n\n${content || htmlToPlainText(html)}\n`;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(title, 'txt')}"`);
  res.send(text);
});

export default router;

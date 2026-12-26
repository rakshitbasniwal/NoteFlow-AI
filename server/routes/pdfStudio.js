import express from 'express';
import multer from 'multer';
import path from 'node:path';
import {
  addPageNumbers,
  addWatermark,
  compressPdf,
  deletePages,
  editPdf,
  extractPages,
  imagesToPdf,
  inspectPdf,
  mergePdfs,
  organizePdf,
  pdfToWord,
  protectPdf,
  rotatePdf,
  signPdf,
  splitPdf,
  unlockPdf,
  wordToPdf,
} from '../services/pdfStudioService.js';
import { exportToPdfBuffer } from '../services/documentService.js';
import { logDocumentActivity } from '../services/dbService.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 40 * 1024 * 1024 },
});

function cleanName(name = 'document', suffix = '', ext = 'pdf') {
  const base = path
    .basename(name, path.extname(name))
    .replace(/[^a-zA-Z0-9\-_ ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return `${base || 'document'}${suffix ? `-${suffix}` : ''}.${ext}`;
}

function sendBinary(res, buffer, filename, mime, extraHeaders = {}) {
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, String(v));
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-NoteFlow-Meta');
  res.send(buffer);
}

router.post('/inspect', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file to inspect.' });
    const info = await inspectPdf(req.file.buffer, req.body?.password || undefined);
    res.json({ fileName: req.file.originalname, fileSize: req.file.size, ...info });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to inspect PDF.' });
  }
});

router.post('/merge', upload.array('files', 20), async (req, res) => {
  try {
    if (!req.files || req.files.length < 2) {
      return res.status(400).json({ error: 'Select at least 2 PDF files to merge.' });
    }
    const { buffer, pageCount } = await mergePdfs(req.files.map((f) => f.buffer));
    await logDocumentActivity({
      title: `Merged ${req.files.length} PDFs`,
      module: 'pdf-studio',
      action: 'merge',
      fileName: 'noteflow-merged.pdf',
      fileType: 'pdf',
      fileSize: buffer.length,
      meta: { pageCount, sourceCount: req.files.length },
    });
    sendBinary(res, buffer, 'noteflow-merged.pdf', 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ pageCount, size: buffer.length }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Merge failed.' });
  }
});

router.post('/split', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file to split.' });
    const { mode = 'every', ranges = '', everyN = 1 } = req.body || {};
    const out = await splitPdf(req.file.buffer, { mode, ranges, everyN });
    const filename = cleanName(req.file.originalname, 'split', out.ext);
    await logDocumentActivity({
      title: `Split ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'split',
      fileName: filename,
      fileType: out.ext,
      fileSize: out.buffer.length,
      meta: { parts: out.parts, mode },
    });
    sendBinary(
      res,
      out.buffer,
      filename,
      out.isZip ? 'application/zip' : 'application/pdf',
      { 'X-NoteFlow-Meta': JSON.stringify({ parts: out.parts, isZip: out.isZip, size: out.buffer.length }) }
    );
  } catch (err) {
    res.status(400).json({ error: err.message || 'Split failed.' });
  }
});

router.post('/compress', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file to compress.' });
    const out = await compressPdf(req.file.buffer, req.body?.level || 'balanced');
    const filename = cleanName(req.file.originalname, 'compressed', 'pdf');
    await logDocumentActivity({
      title: `Compressed ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'compress',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.compressedSize,
      meta: { originalSize: out.originalSize, savedPercent: out.savedPercent },
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({
        originalSize: out.originalSize,
        compressedSize: out.compressedSize,
        savedPercent: out.savedPercent,
        note: out.note,
      }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Compression failed.' });
  }
});

router.post('/rotate', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file to rotate.' });
    const out = await rotatePdf(req.file.buffer, {
      angle: req.body?.angle || 90,
      pages: req.body?.pages || '',
    });
    const filename = cleanName(req.file.originalname, 'rotated', 'pdf');
    await logDocumentActivity({
      title: `Rotated ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'rotate',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ rotatedCount: out.rotatedCount, pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Rotate failed.' });
  }
});

router.post('/delete-pages', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file.' });
    const out = await deletePages(req.file.buffer, req.body?.pages || '');
    const filename = cleanName(req.file.originalname, 'trimmed', 'pdf');
    await logDocumentActivity({
      title: `Removed pages from ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'delete-pages',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ removedCount: out.removedCount, pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Delete pages failed.' });
  }
});

router.post('/extract-pages', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file.' });
    const out = await extractPages(req.file.buffer, req.body?.pages || '');
    const filename = cleanName(req.file.originalname, 'extracted', 'pdf');
    await logDocumentActivity({
      title: `Extracted pages from ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'extract-pages',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Extract pages failed.' });
  }
});

router.post('/organize', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file.' });
    const pageOrder = JSON.parse(req.body?.pageOrder || '[]');
    const out = await organizePdf(req.file.buffer, pageOrder);
    const filename = cleanName(req.file.originalname, 'organized', 'pdf');
    await logDocumentActivity({
      title: `Organized ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'organize',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Organize pages failed.' });
  }
});

router.post('/watermark', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file.' });
    const out = await addWatermark(req.file.buffer, req.body || {});
    const filename = cleanName(req.file.originalname, 'watermarked', 'pdf');
    await logDocumentActivity({
      title: `Watermarked ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'watermark',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Watermark failed.' });
  }
});

router.post('/page-numbers', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file.' });
    const out = await addPageNumbers(req.file.buffer, req.body || {});
    const filename = cleanName(req.file.originalname, 'numbered', 'pdf');
    await logDocumentActivity({
      title: `Numbered ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'page-numbers',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Page numbering failed.' });
  }
});

router.post('/protect', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file.' });
    const out = await protectPdf(req.file.buffer, {
      userPassword: req.body?.userPassword || '',
      ownerPassword: req.body?.ownerPassword || '',
      allowPrinting: req.body?.allowPrinting !== 'false',
      allowCopying: req.body?.allowCopying === 'true',
      allowModifying: req.body?.allowModifying === 'true',
    });
    const filename = cleanName(req.file.originalname, 'protected', 'pdf');
    await logDocumentActivity({
      title: `Protected ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'protect',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ encrypted: true, pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Protect PDF failed.' });
  }
});

router.post('/unlock', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a password-protected PDF file.' });
    const out = await unlockPdf(req.file.buffer, req.body?.password || '');
    const filename = cleanName(req.file.originalname, 'unlocked', 'pdf');
    await logDocumentActivity({
      title: `Unlocked ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'unlock',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ encrypted: false, pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Unlock PDF failed.' });
  }
});

router.post('/sign', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file to sign.' });
    const out = await signPdf(req.file.buffer, {
      signatureDataUrl: req.body?.signatureDataUrl,
      signerName: req.body?.signerName || '',
      reason: req.body?.reason || 'Approved & Signed',
      pageIndex: Number(req.body?.pageIndex || 0),
      xRatio: Number(req.body?.xRatio ?? 0.58),
      yRatio: Number(req.body?.yRatio ?? 0.14),
      widthRatio: Number(req.body?.widthRatio ?? 0.28),
      includeDate: req.body?.includeDate !== 'false',
    });
    const filename = cleanName(req.file.originalname, 'signed', 'pdf');
    await logDocumentActivity({
      title: `Signed ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'sign',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ signedPage: out.signedPage, pageCount: out.pageCount }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Signing PDF failed.' });
  }
});

router.post('/edit', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file to edit.' });
    const annotations = req.body?.annotations ? JSON.parse(req.body.annotations) : [];
    const metadata = req.body?.metadata ? JSON.parse(req.body.metadata) : {};
    const out = await editPdf(req.file.buffer, { annotations, metadata });
    const filename = cleanName(req.file.originalname, 'edited', 'pdf');
    await logDocumentActivity({
      title: `Edited ${req.file.originalname}`,
      module: 'pdf-studio',
      action: 'edit',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({
        annotationsApplied: out.annotationsApplied,
        pageCount: out.pageCount,
      }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Editing PDF failed.' });
  }
});

router.post('/images-to-pdf', upload.array('files', 40), async (req, res) => {
  try {
    if (!req.files?.length) return res.status(400).json({ error: 'Upload at least one JPG or PNG image.' });
    const out = await imagesToPdf(req.files, {
      pageSize: req.body?.pageSize || 'A4',
      margin: Number(req.body?.margin ?? 24),
      orientation: req.body?.orientation || 'portrait',
    });
    await logDocumentActivity({
      title: `Converted ${req.files.length} image(s) to PDF`,
      module: 'pdf-studio',
      action: 'jpg-to-pdf',
      fileName: 'images-combined.pdf',
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, 'images-combined.pdf', 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ pageCount: out.pageCount, images: req.files.length }),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Image to PDF conversion failed.' });
  }
});

router.post('/pdf-to-word', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF file to convert.' });
    const title = path.basename(req.file.originalname, path.extname(req.file.originalname));
    const out = await pdfToWord(req.file.buffer, title);
    const filename = cleanName(req.file.originalname, '', 'docx');
    await logDocumentActivity({
      title: `Converted ${req.file.originalname} to Word`,
      module: 'pdf-studio',
      action: 'pdf-to-word',
      fileName: filename,
      fileType: 'docx',
      fileSize: out.buffer.length,
    });
    sendBinary(
      res,
      out.buffer,
      filename,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      { 'X-NoteFlow-Meta': JSON.stringify({ pageCount: out.pageCount, isEmptyScanned: out.isEmptyScanned }) }
    );
  } catch (err) {
    res.status(500).json({ error: err.message || 'PDF to Word conversion failed.' });
  }
});

router.post('/word-to-pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a Word (.docx) file to convert.' });
    const title = path.basename(req.file.originalname, path.extname(req.file.originalname));
    const out = await wordToPdf(req.file.buffer, title);
    const filename = cleanName(req.file.originalname, '', 'pdf');
    await logDocumentActivity({
      title: `Converted ${req.file.originalname} to PDF`,
      module: 'pdf-studio',
      action: 'word-to-pdf',
      fileName: filename,
      fileType: 'pdf',
      fileSize: out.buffer.length,
    });
    sendBinary(res, out.buffer, filename, 'application/pdf', {
      'X-NoteFlow-Meta': JSON.stringify({ wordCount: out.wordCount }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Word to PDF conversion failed.' });
  }
});

router.post('/ocr-to-pdf', async (req, res) => {
  try {
    const { title = 'OCR Recognized PDF', content = '' } = req.body || {};
    if (!content.trim()) return res.status(400).json({ error: 'No OCR text provided.' });
    const buffer = await exportToPdfBuffer({ title, content, tags: ['OCR Digital PDF'] });
    const filename = cleanName(title, 'ocr', 'pdf');
    await logDocumentActivity({
      title: `Created OCR PDF: ${title}`,
      module: 'pdf-studio',
      action: 'ocr-pdf',
      fileName: filename,
      fileType: 'pdf',
      fileSize: buffer.length,
    });
    sendBinary(res, buffer, filename, 'application/pdf');
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to build OCR PDF.' });
  }
});

export default router;

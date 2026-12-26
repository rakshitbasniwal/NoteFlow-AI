import express from 'express';
import multer from 'multer';
import {
  analyzeResume,
  exportResumeToDocx,
  exportResumeToPdf,
  parseResumeUpload,
} from '../services/resumeService.js';
import { getRequestAIConfig } from '../services/configService.js';
import {
  deleteResumeRecord,
  listResumes,
  logDocumentActivity,
  saveResumeRecord,
} from '../services/dbService.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

router.post('/parse', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Upload a PDF or Word (.docx) resume.' });
    const parsed = await parseResumeUpload(req.file.buffer, req.file.originalname, req.file.mimetype);
    res.json({
      fileName: req.file.originalname,
      fileType: parsed.fileType,
      pageCount: parsed.pageCount || 1,
      text: parsed.text,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to read resume file.' });
  }
});

router.post('/analyze', upload.single('file'), async (req, res) => {
  try {
    let resumeText = req.body?.resumeText || '';
    let fileName = req.body?.fileName || 'Resume';
    if (req.file) {
      const parsed = await parseResumeUpload(req.file.buffer, req.file.originalname, req.file.mimetype);
      resumeText = parsed.text;
      fileName = req.file.originalname;
    }
    const analysis = await analyzeResume({
      resumeText,
      jobDescription: req.body?.jobDescription || '',
      fileName,
      aiConfig: getRequestAIConfig(req),
    });
    await logDocumentActivity({
      title: `ATS Analysis: ${fileName}`,
      module: 'resume',
      action: 'analyze',
      fileName,
      fileType: 'pdf',
      previewText: `ATS Score: ${analysis.atsScore}/100 (${analysis.grade})`,
      meta: { atsScore: analysis.atsScore },
    });
    res.json({ ...analysis, extractedText: resumeText });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Resume analysis failed.' });
  }
});

router.post('/export/pdf', async (req, res) => {
  try {
    const { resume = {}, template = 'modern' } = req.body || {};
    const buffer = await exportResumeToPdf(resume, template);
    const filename = `${(resume.fullName || 'resume').replace(/[^a-zA-Z0-9\- ]+/g, '').trim().replace(/\s+/g, '-') || 'resume'}-${template}.pdf`;
    await logDocumentActivity({
      title: `Resume PDF: ${resume.fullName || 'Untitled'}`,
      module: 'resume',
      action: 'export-pdf',
      fileName: filename,
      fileType: 'pdf',
      fileSize: buffer.length,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Resume PDF export failed.' });
  }
});

router.post('/export/docx', async (req, res) => {
  try {
    const { resume = {}, template = 'modern' } = req.body || {};
    const buffer = await exportResumeToDocx(resume, template);
    const filename = `${(resume.fullName || 'resume').replace(/[^a-zA-Z0-9\- ]+/g, '').trim().replace(/\s+/g, '-') || 'resume'}-${template}.docx`;
    await logDocumentActivity({
      title: `Resume Word: ${resume.fullName || 'Untitled'}`,
      module: 'resume',
      action: 'export-docx',
      fileName: filename,
      fileType: 'docx',
      fileSize: buffer.length,
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Resume DOCX export failed.' });
  }
});

router.get('/saved', async (_req, res) => {
  res.json({ resumes: await listResumes() });
});

router.post('/saved', async (req, res) => {
  const saved = await saveResumeRecord(req.body || {});
  res.status(201).json({ resume: saved });
});

router.delete('/saved/:id', async (req, res) => {
  const ok = await deleteResumeRecord(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Resume not found' });
  res.json({ deleted: true });
});

export default router;

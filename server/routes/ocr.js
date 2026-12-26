import express from 'express';
import multer from 'multer';
import { recognizeImage } from '../services/ocrService.js';
import { getRequestOCRConfig } from '../services/configService.js';
import { saveUploadedImage, textToBasicHtml } from '../services/storageService.js';
import { logDocumentActivity } from '../services/dbService.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

router.post('/recognize', upload.single('image'), async (req, res) => {
  try {
    let buffer;
    let mimeType = 'image/png';
    let originalName = 'handwritten-note.png';
    const lang = (req.body?.lang || 'eng').toString();

    if (req.file) {
      buffer = req.file.buffer;
      mimeType = req.file.mimetype || 'image/png';
      originalName = req.file.originalname || originalName;
    } else if (req.body?.imageDataUrl && typeof req.body.imageDataUrl === 'string') {
      const match = req.body.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) return res.status(400).json({ error: 'Invalid image data URL format.' });
      mimeType = match[1];
      buffer = Buffer.from(match[2], 'base64');
      originalName = req.body.fileName || 'canvas-handwriting.png';
    } else {
      return res.status(400).json({ error: 'Please upload an image or provide canvas image data.' });
    }

    const ocrConfig = getRequestOCRConfig(req);
    const psm = (req.body?.psm || '6').toString();
    const result = await recognizeImage(buffer, mimeType, ocrConfig, lang, { psm });

    // Persist original image so user can compare side-by-side in the editor
    const stored = saveUploadedImage(buffer, originalName, mimeType);

    if (!req.body?.skipLog) {
      await logDocumentActivity({
        title: `OCR Scan: ${originalName}`,
        module: 'ocr',
        action: `ocr-${lang}`,
        fileName: originalName,
        fileType: 'image',
        fileSize: buffer.length,
        previewText: (result.text || '').slice(0, 160),
        meta: { confidence: result.confidence, lang, engine: result.engine },
      });
    }

    res.json({
      ...result,
      html: textToBasicHtml(result.text),
      sourceImageUrl: stored.url,
      fileName: originalName,
    });
  } catch (err) {
    console.error('[OCR Error]', err);
    res.status(500).json({ error: err.message || 'OCR recognition failed.' });
  }
});

export default router;

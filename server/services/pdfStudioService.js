import { PDFDocument, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import JSZip from 'jszip';
import {
  extractFromDocx,
  extractFromPdf,
  exportToDocxBuffer,
  exportToPdfBuffer,
} from './documentService.js';

function hexToRgb(hex = '#4F46E5') {
  const cleaned = hex.replace('#', '');
  const full = cleaned.length === 3 ? cleaned.split('').map((c) => c + c).join('') : cleaned;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return rgb(0.31, 0.27, 0.9);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

// Parse ranges like "1-3, 5, 7-9" into 0-based page index arrays
export function parsePageRanges(rangeStr = '', pageCount = 1) {
  const indices = new Set();
  const parts = String(rangeStr)
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-').map((s) => s.trim());
      const a = Math.max(1, parseInt(aStr, 10));
      const b = Math.min(pageCount, parseInt(bStr, 10));
      if (!Number.isNaN(a) && !Number.isNaN(b) && a <= b) {
        for (let i = a; i <= b; i++) indices.add(i - 1);
      }
    } else {
      const n = parseInt(part, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= pageCount) indices.add(n - 1);
    }
  }
  return [...indices].sort((a, b) => a - b);
}

export async function inspectPdf(buffer, password) {
  let encrypted = false;
  let doc;
  try {
    doc = await PDFDocument.load(buffer, password ? { password } : undefined);
  } catch (err) {
    if (/encrypt|password/i.test(err.message)) {
      encrypted = true;
      if (!password) {
        return { encrypted: true, pageCount: 0, requiresPassword: true };
      }
      throw new Error('Incorrect password for this encrypted PDF.');
    }
    throw err;
  }
  const pages = doc.getPages().map((p, idx) => {
    const { width, height } = p.getSize();
    return {
      index: idx,
      pageNumber: idx + 1,
      width: Math.round(width),
      height: Math.round(height),
      rotation: p.getRotation().angle,
    };
  });
  return {
    encrypted,
    requiresPassword: false,
    pageCount: doc.getPageCount(),
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    pages,
  };
}

export async function mergePdfs(buffers = []) {
  if (!buffers.length) throw new Error('Upload at least two PDF files to merge.');
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  const bytes = await merged.save({ useObjectStreams: true });
  return { buffer: Buffer.from(bytes), pageCount: merged.getPageCount() };
}

export async function splitPdf(buffer, { mode = 'every', ranges = '', everyN = 1 } = {}) {
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const total = src.getPageCount();
  const zip = new JSZip();

  if (mode === 'ranges') {
    const groups = String(ranges)
      .split(';')
      .map((g) => g.trim())
      .filter(Boolean);
    if (!groups.length) throw new Error('Provide page ranges like "1-2; 3-4" or "1,3,5".');

    if (groups.length === 1) {
      const idxs = parsePageRanges(groups[0], total);
      if (!idxs.length) throw new Error('No valid pages found in that range.');
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, idxs);
      copied.forEach((p) => out.addPage(p));
      return {
        buffer: Buffer.from(await out.save({ useObjectStreams: true })),
        isZip: false,
        parts: 1,
        ext: 'pdf',
      };
    }

    for (let g = 0; g < groups.length; g++) {
      const idxs = parsePageRanges(groups[g], total);
      if (!idxs.length) continue;
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, idxs);
      copied.forEach((p) => out.addPage(p));
      zip.file(`part-${g + 1}_pages-${groups[g].replace(/[^0-9-]/g, '_')}.pdf`, await out.save());
    }
  } else {
    const step = Math.max(1, parseInt(everyN, 10) || 1);
    let part = 1;
    for (let i = 0; i < total; i += step) {
      const out = await PDFDocument.create();
      const batch = [];
      for (let j = i; j < Math.min(i + step, total); j++) batch.push(j);
      const copied = await out.copyPages(src, batch);
      copied.forEach((p) => out.addPage(p));
      const label = batch.length === 1 ? `page-${batch[0] + 1}` : `pages-${batch[0] + 1}-${batch[batch.length - 1] + 1}`;
      zip.file(`split-${part++}_${label}.pdf`, await out.save());
    }
  }

  const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return {
    buffer: zipBuf,
    isZip: true,
    parts: Object.keys(zip.files).length,
    ext: 'zip',
  };
}

export async function compressPdf(buffer, level = 'balanced') {
  const originalSize = buffer.length;
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });

  // Strip optional verbose metadata for high compression
  if (level === 'high' || level === 'extreme') {
    doc.setKeywords([]);
    doc.setSubject('');
    doc.setProducer('NoteFlow AI');
    doc.setCreator('NoteFlow AI');
  }

  // Re-save into clean object streams to remove redundant xref objects & incremental bloat
  const cleanDoc = await PDFDocument.create();
  const pages = await cleanDoc.copyPages(doc, doc.getPageIndices());
  pages.forEach((p) => cleanDoc.addPage(p));
  if (level !== 'extreme') {
    if (doc.getTitle()) cleanDoc.setTitle(doc.getTitle());
    if (doc.getAuthor()) cleanDoc.setAuthor(doc.getAuthor());
  }

  const bytes = await cleanDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 100,
  });

  const resultBuf = Buffer.from(bytes);
  const compressedSize = resultBuf.length;
  const savedBytes = Math.max(0, originalSize - compressedSize);
  const savedPercent = originalSize > 0 ? Math.round((savedBytes / originalSize) * 1000) / 10 : 0;

  return {
    buffer: resultBuf,
    originalSize,
    compressedSize,
    savedBytes,
    savedPercent,
    pageCount: cleanDoc.getPageCount(),
    note:
      compressedSize >= originalSize
        ? 'This PDF is already tightly optimized; structural object streams were rebuilt cleanly.'
        : `Reduced file size by ${savedPercent}%`,
  };
}

export async function rotatePdf(buffer, { angle = 90, pages = '' } = {}) {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const total = doc.getPageCount();
  const targetIndices = pages && pages.trim() ? parsePageRanges(pages, total) : doc.getPageIndices();
  const delta = Number(angle) || 90;

  for (const idx of targetIndices) {
    const page = doc.getPage(idx);
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + delta + 360) % 360));
  }

  return {
    buffer: Buffer.from(await doc.save({ useObjectStreams: true })),
    rotatedCount: targetIndices.length,
    pageCount: total,
  };
}

export async function deletePages(buffer, pageNumbers = []) {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const total = doc.getPageCount();
  const toDelete = new Set(
    (Array.isArray(pageNumbers) ? pageNumbers : parsePageRanges(pageNumbers, total).map((i) => i + 1))
      .map((n) => Number(n) - 1)
      .filter((i) => i >= 0 && i < total)
  );
  if (toDelete.size >= total) throw new Error('Cannot delete every page in the PDF.');

  const sorted = [...toDelete].sort((a, b) => b - a);
  for (const idx of sorted) doc.removePage(idx);

  return {
    buffer: Buffer.from(await doc.save({ useObjectStreams: true })),
    removedCount: sorted.length,
    pageCount: doc.getPageCount(),
  };
}

export async function extractPages(buffer, rangeStr = '') {
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const idxs = parsePageRanges(rangeStr, src.getPageCount());
  if (!idxs.length) throw new Error('Enter valid page numbers to extract (e.g. 1, 3-5).');

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, idxs);
  copied.forEach((p) => out.addPage(p));
  return {
    buffer: Buffer.from(await out.save({ useObjectStreams: true })),
    pageCount: out.getPageCount(),
  };
}

export async function organizePdf(buffer, pageOrder = []) {
  // pageOrder: array of { index: 0-based, rotation: 0|90|180|270 }
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const total = src.getPageCount();
  if (!Array.isArray(pageOrder) || !pageOrder.length) {
    throw new Error('Provide at least one page in the new order.');
  }

  const out = await PDFDocument.create();
  for (const item of pageOrder) {
    const idx = Number(item.index);
    if (Number.isNaN(idx) || idx < 0 || idx >= total) continue;
    const [copied] = await out.copyPages(src, [idx]);
    const extraRot = Number(item.rotation || 0);
    if (extraRot) {
      copied.setRotation(degrees((copied.getRotation().angle + extraRot + 360) % 360));
    }
    out.addPage(copied);
  }
  return {
    buffer: Buffer.from(await out.save({ useObjectStreams: true })),
    pageCount: out.getPageCount(),
  };
}

export async function addWatermark(
  buffer,
  { text = 'CONFIDENTIAL', opacity = 0.25, fontSize = 48, colorHex = '#4F46E5', angle = 38, position = 'center' } = {}
) {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const color = hexToRgb(colorHex);
  const op = Math.max(0.05, Math.min(1, Number(opacity) || 0.25));
  const size = Math.max(12, Math.min(140, Number(fontSize) || 48));
  const deg = Number.isFinite(Number(angle)) ? Number(angle) : 38;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, size);
    let x = (width - textWidth * Math.cos((deg * Math.PI) / 180)) / 2;
    let y = height / 2;
    if (position === 'top') y = height - size - 36;
    if (position === 'bottom') y = 40;
    if (position === 'diagonal') {
      x = width * 0.15;
      y = height * 0.35;
    }
    page.drawText(text, {
      x,
      y,
      size,
      font,
      color,
      opacity: op,
      rotate: degrees(deg),
    });
  }

  return {
    buffer: Buffer.from(await doc.save({ useObjectStreams: true })),
    pageCount: doc.getPageCount(),
  };
}

export async function addPageNumbers(
  buffer,
  { position = 'bottom-center', format = 'page-of-total', startAt = 1, fontSize = 11, colorHex = '#57534E' } = {}
) {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const color = hexToRgb(colorHex);
  const size = Math.max(8, Math.min(24, Number(fontSize) || 11));
  const total = doc.getPageCount();
  const start = Math.max(1, parseInt(startAt, 10) || 1);

  doc.getPages().forEach((page, i) => {
    const num = start + i;
    const totalShown = start + total - 1;
    const label =
      format === 'simple'
        ? String(num)
        : format === 'dashed'
          ? `- ${num} -`
          : `Page ${num} of ${totalShown}`;

    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(label, size);
    const margin = 28;
    const y = position.startsWith('top') ? height - margin : margin - 6;
    const x = position.endsWith('left')
      ? margin
      : position.endsWith('right')
        ? width - tw - margin
        : (width - tw) / 2;

    page.drawText(label, { x, y, size, font, color });
  });

  return {
    buffer: Buffer.from(await doc.save({ useObjectStreams: true })),
    pageCount: total,
  };
}

export async function protectPdf(
  buffer,
  { userPassword = '', ownerPassword = '', allowPrinting = true, allowCopying = false, allowModifying = false } = {}
) {
  if (!userPassword || userPassword.length < 3) {
    throw new Error('Enter a password of at least 3 characters.');
  }
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  doc.encrypt({
    userPassword,
    ownerPassword: ownerPassword || `${userPassword}-owner`,
    permissions: {
      printing: allowPrinting ? 'highResolution' : false,
      modifying: Boolean(allowModifying),
      copying: Boolean(allowCopying),
      annotating: Boolean(allowModifying),
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: Boolean(allowModifying),
    },
  });

  return {
    buffer: Buffer.from(await doc.save()),
    pageCount: doc.getPageCount(),
    encrypted: true,
  };
}

export async function unlockPdf(buffer, password = '') {
  if (!password) throw new Error('Enter the current PDF password to unlock it.');
  let src;
  try {
    src = await PDFDocument.load(buffer, { password });
  } catch {
    throw new Error('Unable to unlock PDF. Please verify that the password is correct.');
  }
  const clean = await PDFDocument.create();
  const pages = await clean.copyPages(src, src.getPageIndices());
  pages.forEach((p) => clean.addPage(p));
  if (src.getTitle()) clean.setTitle(src.getTitle());
  if (src.getAuthor()) clean.setAuthor(src.getAuthor());

  return {
    buffer: Buffer.from(await clean.save({ useObjectStreams: true })),
    pageCount: clean.getPageCount(),
    encrypted: false,
  };
}

export async function signPdf(
  buffer,
  {
    signatureDataUrl,
    signerName = '',
    reason = 'Approved & Signed',
    pageIndex = 0,
    xRatio = 0.6,
    yRatio = 0.14,
    widthRatio = 0.28,
    includeDate = true,
  } = {}
) {
  if (!signatureDataUrl) throw new Error('Please draw, type, or upload a signature first.');
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const total = doc.getPageCount();
  const safeIdx = Math.max(0, Math.min(total - 1, Number(pageIndex) || 0));
  const page = doc.getPage(safeIdx);
  const { width, height } = page.getSize();

  const match = signatureDataUrl.match(/^data:(image\/(?:png|jpeg|jpg));base64,(.+)$/i);
  if (!match) throw new Error('Signature must be a PNG or JPEG data URL.');
  const imgBytes = Buffer.from(match[2], 'base64');
  const embedded = match[1].includes('png') ? await doc.embedPng(imgBytes) : await doc.embedJpg(imgBytes);

  const drawW = Math.max(60, Math.min(width * 0.7, width * Number(widthRatio || 0.28)));
  const drawH = (embedded.height / embedded.width) * drawW;
  const x = Math.max(12, Math.min(width - drawW - 12, width * Number(xRatio || 0.6)));
  // Note: PDF origin is bottom-left; yRatio from client UI is measured from bottom
  const y = Math.max(36, Math.min(height - drawH - 12, height * Number(yRatio || 0.14)));

  page.drawImage(embedded, { x, y, width: drawW, height: drawH });

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const captionParts = [];
  if (signerName) captionParts.push(`Signed by: ${signerName}`);
  if (includeDate) captionParts.push(new Date().toISOString().slice(0, 10));
  if (reason) captionParts.push(reason);
  if (captionParts.length) {
    page.drawLine({
      start: { x, y: y - 4 },
      end: { x: x + drawW, y: y - 4 },
      thickness: 0.7,
      color: rgb(0.55, 0.55, 0.6),
    });
    page.drawText(captionParts.join('  •  '), {
      x,
      y: y - 15,
      size: 7.5,
      font,
      color: rgb(0.32, 0.32, 0.38),
    });
  }

  return {
    buffer: Buffer.from(await doc.save({ useObjectStreams: true })),
    pageCount: total,
    signedPage: safeIdx + 1,
  };
}

export async function editPdf(buffer, { annotations = [], metadata = {} } = {}) {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  if (metadata.title !== undefined) doc.setTitle(String(metadata.title));
  if (metadata.author !== undefined) doc.setAuthor(String(metadata.author));
  if (metadata.subject !== undefined) doc.setSubject(String(metadata.subject));
  if (metadata.keywords !== undefined) {
    doc.setKeywords(
      String(metadata.keywords)
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
    );
  }

  const total = doc.getPageCount();
  for (const ann of annotations) {
    const idx = Math.max(0, Math.min(total - 1, Number(ann.pageIndex || 0)));
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();
    const x = width * Number(ann.xRatio ?? 0.1);
    const y = height * (1 - Number(ann.yRatio ?? 0.1));
    const color = hexToRgb(ann.color || '#1C1917');

    if (ann.type === 'text') {
      const size = Math.max(8, Math.min(72, Number(ann.fontSize || 14)));
      page.drawText(String(ann.text || ''), {
        x,
        y: y - size,
        size,
        font: ann.bold ? boldFont : font,
        color,
      });
    } else if (ann.type === 'rect' || ann.type === 'highlight') {
      const rw = width * Number(ann.wRatio ?? 0.25);
      const rh = height * Number(ann.hRatio ?? 0.04);
      page.drawRectangle({
        x,
        y: y - rh,
        width: rw,
        height: rh,
        color: ann.type === 'highlight' ? hexToRgb(ann.color || '#FDE047') : undefined,
        opacity: ann.type === 'highlight' ? 0.38 : 1,
        borderColor: ann.type === 'rect' ? color : undefined,
        borderWidth: ann.type === 'rect' ? 1.8 : 0,
      });
    }
  }

  return {
    buffer: Buffer.from(await doc.save({ useObjectStreams: true })),
    pageCount: total,
    annotationsApplied: annotations.length,
  };
}

export async function imagesToPdf(files = [], { pageSize = 'A4', margin = 24, orientation = 'portrait' } = {}) {
  if (!files.length) throw new Error('Upload at least one JPG or PNG image.');
  const doc = await PDFDocument.create();
  const presets = {
    A4: [595.28, 841.89],
    Letter: [612, 792],
  };

  for (const file of files) {
    const isPng = file.mimetype === 'image/png' || /\.png$/i.test(file.originalname || '');
    const img = isPng ? await doc.embedPng(file.buffer) : await doc.embedJpg(file.buffer);
    let [pw, ph] = presets[pageSize] || [img.width, img.height];
    if (pageSize === 'Fit') {
      pw = img.width + margin * 2;
      ph = img.height + margin * 2;
    } else if (orientation === 'landscape') {
      [pw, ph] = [ph, pw];
    }

    const page = doc.addPage([pw, ph]);
    const availW = pw - margin * 2;
    const availH = ph - margin * 2;
    const scale = Math.min(availW / img.width, availH / img.height, 1);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    page.drawImage(img, {
      x: (pw - drawW) / 2,
      y: (ph - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return {
    buffer: Buffer.from(await doc.save({ useObjectStreams: true })),
    pageCount: doc.getPageCount(),
  };
}

export async function pdfToWord(buffer, title = 'Converted Document') {
  const extracted = await extractFromPdf(buffer);
  const docxBuf = await exportToDocxBuffer({
    title,
    content: extracted.text || 'No extractable text found in PDF.',
    html: '',
    tags: ['Converted from PDF'],
  });
  return {
    buffer: docxBuf,
    pageCount: extracted.pageCount,
    isEmptyScanned: extracted.isEmptyScanned,
  };
}

export async function wordToPdf(buffer, title = 'Converted Document') {
  const extracted = await extractFromDocx(buffer);
  const pdfBuf = await exportToPdfBuffer({
    title,
    html: extracted.html || '',
    content: extracted.text || '',
    tags: ['Converted from Word'],
  });
  return {
    buffer: pdfBuf,
    wordCount: (extracted.text || '').split(/\s+/).filter(Boolean).length,
  };
}

import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export async function loadPdfDocument(fileOrArrayBuffer, password = undefined) {
  const buffer =
    fileOrArrayBuffer instanceof ArrayBuffer
      ? fileOrArrayBuffer
      : await fileOrArrayBuffer.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    ...(password ? { password } : {}),
  });
  return loadingTask.promise;
}

export async function renderPdfPageToDataUrl(pdfDoc, pageNumber = 1, { scale = 1.5, format = 'image/jpeg', quality = 0.9 } = {}) {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return {
    dataUrl: canvas.toDataURL(format, quality),
    width: canvas.width,
    height: canvas.height,
    pageNumber,
  };
}

export async function renderAllThumbnails(file, { maxPages = 24, scale = 0.4 } = {}) {
  const pdfDoc = await loadPdfDocument(file);
  const count = Math.min(pdfDoc.numPages, maxPages);
  const thumbs = [];
  for (let i = 1; i <= count; i++) {
    const rendered = await renderPdfPageToDataUrl(pdfDoc, i, { scale, format: 'image/jpeg', quality: 0.72 });
    thumbs.push({ index: i - 1, pageNumber: i, url: rendered.dataUrl, rotation: 0 });
  }
  return { totalPages: pdfDoc.numPages, thumbs };
}

export function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

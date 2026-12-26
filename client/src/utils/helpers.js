export function htmlToText(html = '') {
  const el = document.createElement('div');
  el.innerHTML = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|pre)>/gi, '\n');
  return (el.textContent || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function textToHtml(text = '') {
  const esc = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const inline = (s) =>
    s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  return esc
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      const lines = trimmed.split('\n');
      if (lines.every((l) => /^[-*•]\s+/.test(l.trim()))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.trim().replace(/^[-*•]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      if (lines.every((l) => /^\d+[.)]\s+/.test(l.trim()))) {
        return `<ol>${lines.map((l) => `<li>${inline(l.trim().replace(/^\d+[.)]\s+/, ''))}</li>`).join('')}</ol>`;
      }
      if (trimmed.startsWith('### ')) return `<h3>${inline(trimmed.slice(4))}</h3>`;
      if (trimmed.startsWith('## ')) return `<h2>${inline(trimmed.slice(3))}</h2>`;
      if (trimmed.startsWith('# ')) return `<h1>${inline(trimmed.slice(2))}</h1>`;
      if (trimmed.startsWith('> ')) return `<blockquote>${inline(trimmed.slice(2))}</blockquote>`;
      return `<p>${lines.map(inline).join('<br />')}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

export function computeWordStats(text = '') {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const chars = trimmed.length;
  const readMinutes = Math.max(1, Math.ceil(words / 220));
  return { words, chars, readMinutes };
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 7 * 86400) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Compute a clean word-level diff array for grammar correction preview
export function computeWordDiff(original = '', corrected = '') {
  const a = original.split(/(\s+)/);
  const b = corrected.split(/(\s+)/);
  const m = a.length;
  const n = b.length;

  // Guard against giant documents
  if (m * n > 250000) {
    return [
      { type: 'removed', value: original },
      { type: 'added', value: corrected },
    ];
  }

  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'removed', value: a[i] });
      i++;
    } else {
      out.push({ type: 'added', value: b[j] });
      j++;
    }
  }
  while (i < m) out.push({ type: 'removed', value: a[i++] });
  while (j < n) out.push({ type: 'added', value: b[j++] });
  return out;
}

// Advanced canvas preprocessing tuned for handwritten & ruled notebook pages
export function preprocessImageToDataUrl(
  imgElement,
  {
    grayscale = true,
    contrast = 135,
    brightness = 108,
    threshold = 0,
    removeShadows = true,
    removeLines = false,
    adaptiveBinarize = false,
    maxDim = 1500,
  } = {}
) {
  let w = imgElement.naturalWidth || imgElement.width;
  let h = imgElement.naturalHeight || imgElement.height;
  if (w > maxDim || h > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.filter = `${grayscale ? 'grayscale(100%) ' : ''}contrast(${contrast}%) brightness(${brightness}%)`;
  ctx.drawImage(imgElement, 0, 0, w, h);
  ctx.filter = 'none';

  if (!removeShadows && !removeLines && !adaptiveBinarize && threshold <= 0) {
    return canvas.toDataURL('image/png');
  }

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  // 1. Fast shadow / illumination normalization using coarse grid background estimate
  if (removeShadows) {
    const step = 32;
    const gw = Math.ceil(w / step);
    const gh = Math.ceil(h / step);
    const bg = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        // Estimate local paper brightness using 85th percentile approximation (max - small margin)
        let maxVal = 0;
        let sum = 0;
        let cnt = 0;
        const y0 = gy * step;
        const x0 = gx * step;
        const y1 = Math.min(h, y0 + step);
        const x1 = Math.min(w, x0 + step);
        for (let y = y0; y < y1; y += 2) {
          for (let x = x0; x < x1; x += 2) {
            const v = gray[y * w + x];
            if (v > maxVal) maxVal = v;
            sum += v;
            cnt++;
          }
        }
        const mean = cnt ? sum / cnt : 220;
        bg[gy * gw + gx] = Math.max(90, mean * 0.45 + maxVal * 0.55);
      }
    }
    for (let y = 0; y < h; y++) {
      const gy = Math.min(gh - 1, Math.floor(y / step));
      for (let x = 0; x < w; x++) {
        const gx = Math.min(gw - 1, Math.floor(x / step));
        const norm = (gray[y * w + x] / bg[gy * gw + gx]) * 245;
        gray[y * w + x] = Math.max(0, Math.min(255, norm));
      }
    }
  }

  // 2. Suppress thin continuous horizontal ruled notebook lines
  if (removeLines) {
    for (let y = 2; y < h - 2; y++) {
      let darkCount = 0;
      const rowOffset = y * w;
      for (let x = 0; x < w; x += 2) {
        if (gray[rowOffset + x] < 195) darkCount++;
      }
      // If > 48% of the row is dark, it's likely a ruled notebook line
      if (darkCount / (w / 2) > 0.48) {
        for (let x = 0; x < w; x++) {
          const above = gray[(y - 2) * w + x];
          const below = gray[(y + 2) * w + x];
          // Preserve thick pen strokes that continue both above and below the line
          if (!(above < 145 && below < 145)) {
            gray[rowOffset + x] = Math.min(255, gray[rowOffset + x] + 95);
          }
        }
      }
    }
  }

  // 3. Adaptive local thresholding (crisp ink on pure white) using integral image
  if (adaptiveBinarize) {
    const integral = new Float64Array((w + 1) * (h + 1));
    const iw = w + 1;
    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      for (let x = 0; x < w; x++) {
        rowSum += gray[y * w + x];
        integral[(y + 1) * iw + (x + 1)] = integral[y * iw + (x + 1)] + rowSum;
      }
    }
    const radius = Math.max(12, Math.round(Math.min(w, h) / 36));
    const cOffset = 22;
    const borderMargin = Math.round(Math.min(w, h) * 0.03);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(h - 1, y + radius);
      for (let x = 0; x < w; x++) {
        // Keep outer margin clean white so phone-photo borders never turn into solid black blobs
        if (x < borderMargin || y < borderMargin || x > w - borderMargin || y > h - borderMargin) {
          gray[y * w + x] = 255;
          continue;
        }
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(w - 1, x + radius);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sum =
          integral[(y1 + 1) * iw + (x1 + 1)] -
          integral[y0 * iw + (x1 + 1)] -
          integral[(y1 + 1) * iw + x0] +
          integral[y0 * iw + x0];
        const localMean = sum / area;
        gray[y * w + x] = gray[y * w + x] < localMean - cOffset ? 0 : 255;
      }
    }
  } else if (threshold > 0) {
    for (let i = 0; i < gray.length; i++) {
      gray[i] = gray[i] >= threshold ? 255 : 0;
    }
  }

  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const v = Math.round(gray[i]);
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);

  return canvas.toDataURL('image/png');
}

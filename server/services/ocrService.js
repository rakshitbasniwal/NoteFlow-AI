import { createWorker } from 'tesseract.js';

const workerMap = new Map();

const LANG_LABELS = {
  eng: 'English',
  hin: 'Hindi (हिन्दी)',
  'eng+hin': 'English + Hindi',
};

async function getTesseractWorker(lang = 'eng', psm = '6') {
  const safeLang = LANG_LABELS[lang] ? lang : 'eng';
  const cacheKey = `${safeLang}:${psm}`;
  if (workerMap.has(cacheKey)) return workerMap.get(cacheKey);

  const workerPromise = (async () => {
    const worker = await createWorker(safeLang, 1);
    await worker.setParameters({
      tessedit_pageseg_mode: psm,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
    return worker;
  })().catch((err) => {
    workerMap.delete(cacheKey);
    throw err;
  });

  workerMap.set(cacheKey, workerPromise);
  return workerPromise;
}

function buildHandwritingPrompt(lang = 'eng') {
  const langNote =
    lang === 'hin'
      ? 'The image contains handwritten or printed Hindi (Devanagari script). Transcribe accurately in Devanagari script.'
      : lang === 'eng+hin'
        ? 'The image may contain mixed English and Hindi (Devanagari script). Transcribe each word in its original script faithfully.'
        : 'The image contains handwritten or printed English notes.';

  return `You are a highly accurate OCR system specializing in handwritten and printed notes.
${langNote}
Guidelines:
- Preserve logical structure: headings, bullet lists, numbered steps, paragraphs, and equations.
- Correct only obvious ink-break artifacts where a single word was visibly split; do NOT invent missing content.
- If a word is truly illegible, mark it as [unclear].
- Return ONLY the transcribed text with no preamble or commentary.`;
}

async function runGeminiOCR(buffer, mimeType, apiKey, model, lang) {
  const base64 = buffer.toString('base64');
  const candidates = [...new Set([model, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'].filter(Boolean))];
  let lastError = null;

  for (const currentModel of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(currentModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: buildHandwritingPrompt(lang) },
              { inline_data: { mime_type: mimeType || 'image/jpeg', data: base64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0.05 },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
      return {
        text,
        confidence: text ? 97 : 0,
        lowConfidenceWarning: false,
        language: LANG_LABELS[lang] || 'English',
        engine: `Gemini Vision (${currentModel})`,
        provider: 'gemini',
        lineCount: text ? text.split('\n').filter((l) => l.trim()).length : 0,
        wordCount: text ? text.split(/\s+/).filter(Boolean).length : 0,
      };
    }

    const errText = await res.text();
    lastError = `(${res.status}) ${errText.slice(0, 220)}`;
    // Only fall back to another model on 404/model-not-found or 429; fail fast on invalid key (400/401/403)
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new Error(`Invalid Gemini API key or permission error ${lastError}`);
    }
  }

  throw new Error(`Gemini Vision OCR failed: ${lastError}`);
}

export async function testVisionKey(provider, apiKey, model) {
  if (!apiKey?.trim()) throw new Error('Please enter an API key first.');
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
    });
    if (!res.ok) throw new Error(`OpenAI key check failed (${res.status}). Verify your key.`);
    return { ok: true, provider: 'openai', model: model || 'gpt-4o-mini' };
  }
  const testModel = model || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`;
  const res = await fetch(url);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini key check failed (${res.status}): ${errText.slice(0, 140)}`);
  }
  return { ok: true, provider: 'gemini', model: testModel };
}

async function runOpenAIOCR(buffer, mimeType, apiKey, model, lang) {
  const base64 = buffer.toString('base64');
  const dataUrl = `data:${mimeType || 'image/png'};base64,${base64}`;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: buildHandwritingPrompt(lang) },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI Vision OCR failed (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim() || '';
  return {
    text,
    confidence: text ? 96 : 0,
    language: LANG_LABELS[lang] || 'English',
    engine: `OpenAI Vision (${model})`,
    provider: 'openai',
    lineCount: text ? text.split('\n').filter((l) => l.trim()).length : 0,
    wordCount: text ? text.split(/\s+/).filter(Boolean).length : 0,
  };
}

async function runTesseractOCR(buffer, lang = 'eng', psm = '6') {
  const safeLang = LANG_LABELS[lang] ? lang : 'eng';
  let worker;
  try {
    worker = await getTesseractWorker(safeLang, psm);
  } catch (err) {
    throw new Error(
      `Could not initialize Tesseract language "${safeLang}". First run requires internet to fetch traineddata, or configure Gemini/OpenAI Vision in Settings. (${err.message})`
    );
  }
  const { data } = await worker.recognize(buffer);
  const cleanedText = (data.text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/^[|=~_—–-]{3,}$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const lines = (data.lines || [])
    .map((l) => ({
      text: l.text.trim(),
      confidence: Math.round(l.confidence || 0),
    }))
    .filter((l) => l.text.length > 0);

  const confidence = Math.round((data.confidence || 0) * 10) / 10;
  return {
    text: cleanedText,
    confidence,
    lowConfidenceWarning: confidence < 65,
    language: LANG_LABELS[safeLang],
    engine: `Tesseract.js Local (${safeLang})`,
    provider: 'tesseract',
    lineCount: lines.length || (cleanedText ? cleanedText.split('\n').filter((l) => l.trim()).length : 0),
    wordCount: cleanedText ? cleanedText.split(/\s+/).filter(Boolean).length : 0,
    lines: lines.slice(0, 120),
  };
}

export async function recognizeImage(buffer, mimeType, ocrConfig, lang = 'eng', options = {}) {
  const start = Date.now();
  let result;

  if (ocrConfig.provider === 'gemini' && ocrConfig.gemini.apiKey) {
    result = await runGeminiOCR(buffer, mimeType, ocrConfig.gemini.apiKey, ocrConfig.gemini.model, lang);
  } else if (ocrConfig.provider === 'openai' && ocrConfig.openai.apiKey) {
    result = await runOpenAIOCR(buffer, mimeType, ocrConfig.openai.apiKey, ocrConfig.openai.model, lang);
  } else {
    if (
      (ocrConfig.provider === 'gemini' && !ocrConfig.gemini.apiKey) ||
      (ocrConfig.provider === 'openai' && !ocrConfig.openai.apiKey)
    ) {
      throw new Error(
        `No API key configured for ${ocrConfig.provider.toUpperCase()} Vision OCR. Add a key in Settings or switch OCR Engine to Tesseract (Local).`
      );
    }
    const psm = options.psm === '3' ? '3' : '6';
    result = await runTesseractOCR(buffer, lang, psm);
  }

  return {
    ...result,
    durationMs: Date.now() - start,
  };
}

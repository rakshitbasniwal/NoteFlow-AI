const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'when', 'at', 'by', 'for', 'with', 'about',
  'into', 'through', 'during', 'before', 'after', 'to', 'from', 'in', 'out', 'on', 'off', 'over',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'it', 'its', 'as', 'of', 'how',
  'why', 'where', 'can', 'will', 'should', 'could', 'would', 'tell', 'me', 'explain', 'give', 'document',
]);

// Split document text into overlapping chunks with estimated page numbers
export function chunkDocument(text = '', pageCount = 1, chunkSize = 650) {
  const cleaned = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let buffer = '';
  let charCursor = 0;
  const totalChars = Math.max(1, cleaned.length);

  for (const para of paragraphs) {
    if (buffer.length + para.length > chunkSize && buffer.length > 0) {
      const estPage = Math.min(pageCount, Math.max(1, Math.ceil(((charCursor - buffer.length / 2) / totalChars) * pageCount)));
      chunks.push({ index: chunks.length + 1, page: estPage, text: buffer.trim() });
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
    charCursor += para.length + 2;
  }
  if (buffer.trim()) {
    chunks.push({ index: chunks.length + 1, page: pageCount, text: buffer.trim() });
  }
  return chunks;
}

function retrieveRelevantChunks(chunks, query, topK = 3) {
  const qTerms = (query.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((t) => !STOP_WORDS.has(t));
  if (!qTerms.length) return chunks.slice(0, topK).map((c) => ({ ...c, score: 1 }));

  const scored = chunks.map((chunk) => {
    const lower = chunk.text.toLowerCase();
    let score = 0;
    for (const term of qTerms) {
      const hits = lower.split(term).length - 1;
      if (hits > 0) score += 1 + Math.log(hits + 1);
    }
    return { ...chunk, score: Math.round(score * 100) / 100 };
  });

  const matched = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  return (matched.length ? matched : scored).slice(0, topK);
}

async function callLLM(systemPrompt, userPrompt, config) {
  if (config?.provider === 'gemini' && config.gemini?.apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.gemini.model)}:generateContent?key=${encodeURIComponent(config.gemini.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.25 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini error (${res.status})`);
    const data = await res.json();
    return { text: data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '', engine: `Gemini (${config.gemini.model})` };
  }
  if (config?.provider === 'openai' && config.openai?.apiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.openai.apiKey}` },
      body: JSON.stringify({
        model: config.openai.model,
        temperature: 0.25,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI error (${res.status})`);
    const data = await res.json();
    return { text: data?.choices?.[0]?.message?.content?.trim() || '', engine: `OpenAI (${config.openai.model})` };
  }
  if (config?.provider === 'custom' && config.custom?.baseUrl) {
    const base = config.custom.baseUrl.replace(/\/+$/, '');
    const headers = { 'Content-Type': 'application/json' };
    if (config.custom.apiKey) headers.Authorization = `Bearer ${config.custom.apiKey}`;
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.custom.model,
        temperature: 0.25,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Custom AI error (${res.status})`);
    const data = await res.json();
    return { text: data?.choices?.[0]?.message?.content?.trim() || '', engine: `Custom (${config.custom.model})` };
  }
  return null;
}

export async function chatWithDocument({ documentTitle, documentText, chunks, question, history = [], aiConfig }) {
  const activeChunks = Array.isArray(chunks) && chunks.length ? chunks : chunkDocument(documentText, 1);
  const topSources = retrieveRelevantChunks(activeChunks, question, 3);
  const contextStr = topSources
    .map((s) => `[Source #${s.index} • Page ${s.page}]\n${s.text}`)
    .join('\n\n---\n\n');

  const recentHistory = (history || [])
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const llm = await callLLM(
    `You are NoteFlow AI Document Assistant. Answer strictly based on the provided document sources for "${documentTitle}". Cite source numbers like [Source #1] inline. If the answer isn't in the document, say so honestly.`,
    `${recentHistory ? `CONVERSATION HISTORY:\n${recentHistory}\n\n` : ''}DOCUMENT SOURCES:\n${contextStr}\n\nQUESTION: ${question}`,
    aiConfig
  ).catch(() => null);

  if (llm?.text) {
    return {
      answer: llm.text,
      engine: llm.engine,
      sources: topSources.map((s) => ({
        chunkIndex: s.index,
        page: s.page,
        excerpt: s.text.slice(0, 220) + (s.text.length > 220 ? '...' : ''),
        score: s.score,
      })),
    };
  }

  // Local grounded extractive answer
  const qTerms = (question.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((t) => !STOP_WORDS.has(t));
  const bestSentences = [];
  for (const src of topSources) {
    const sents = src.text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 18);
    for (const s of sents) {
      const low = s.toLowerCase();
      const hitCount = qTerms.reduce((acc, t) => acc + (low.includes(t) ? 1 : 0), 0);
      bestSentences.push({ s, hitCount, page: src.page, idx: src.index });
    }
  }
  bestSentences.sort((a, b) => b.hitCount - a.hitCount);
  const picked = bestSentences.slice(0, 3);
  const answer =
    picked.length && picked[0].hitCount > 0
      ? `Based on "${documentTitle}", here is what I found:\n\n${picked.map((p) => `- ${p.s} [Source #${p.idx}, p.${p.page}]`).join('\n')}`
      : `Closest relevant passages from "${documentTitle}" [Source #${topSources[0]?.index || 1}, p.${topSources[0]?.page || 1}]:\n\n${(topSources[0]?.text || '').slice(0, 380)}\n\n(Connect Gemini or OpenAI in Settings for conversational reasoning answers.)`;

  return {
    answer,
    engine: 'Local Retrieval Engine (RAG)',
    sources: topSources.map((s) => ({
      chunkIndex: s.index,
      page: s.page,
      excerpt: s.text.slice(0, 220) + (s.text.length > 220 ? '...' : ''),
      score: s.score,
    })),
  };
}

const LANG_CODES = {
  Hindi: 'hi',
  Spanish: 'es',
  French: 'fr',
  German: 'de',
  Arabic: 'ar',
  'Chinese (Simplified)': 'zh-CN',
  Japanese: 'ja',
  Portuguese: 'pt',
  Russian: 'ru',
  Bengali: 'bn',
  Tamil: 'ta',
  Marathi: 'mr',
  English: 'en',
};

async function translateViaMyMemory(text, targetLanguage) {
  const targetCode = LANG_CODES[targetLanguage] || 'hi';
  const sourceCode = /[\u0900-\u097F]/.test(text) ? 'hi' : 'en';
  if (sourceCode === targetCode) {
    return text;
  }
  // Split into safe <=450 char segments for MyMemory free endpoint
  const chunks = [];
  const paragraphs = text.slice(0, 3500).split(/\n+/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      chunks.push('');
      continue;
    }
    if (trimmed.length <= 450) chunks.push(trimmed);
    else {
      for (let i = 0; i < trimmed.length; i += 450) chunks.push(trimmed.slice(i, i + 450));
    }
  }

  const out = [];
  for (const c of chunks) {
    if (!c) {
      out.push('');
      continue;
    }
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(c)}&langpair=${encodeURIComponent(`${sourceCode}|${targetCode}`)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Translation service returned ${res.status}`);
    const data = await res.json();
    const translated = data?.responseData?.translatedText;
    if (!translated) throw new Error('Empty translation received');
    out.push(translated);
  }
  return out.join('\n');
}

export async function translateDocument({ text, targetLanguage = 'Hindi', aiConfig }) {
  if (!text?.trim()) throw new Error('Provide text to translate.');
  const llm = await callLLM(
    `You are an expert professional translator. Translate the user's document accurately into ${targetLanguage}, preserving headings, bullet points, formatting, and technical meaning. Return ONLY the translation.`,
    text.slice(0, 12000),
    aiConfig
  ).catch(() => null);

  if (llm?.text) {
    return { translatedText: llm.text, targetLanguage, engine: llm.engine, requiresCloudKey: false };
  }

  // Free fallback translator (no API key required!)
  try {
    const freeText = await translateViaMyMemory(text, targetLanguage);
    return {
      translatedText: freeText,
      targetLanguage,
      engine: 'MyMemory Free Translator (add Gemini key for full-doc AI quality)',
      requiresCloudKey: false,
    };
  } catch (err) {
    return {
      translatedText: '',
      targetLanguage,
      engine: 'Translator Unavailable',
      requiresCloudKey: true,
      error: `Could not reach free translation service (${err.message}). Connect a Gemini or OpenAI key in Settings for reliable neural translation.`,
    };
  }
}

export function compareDocuments({ textA = '', titleA = 'Document A', textB = '', titleB = 'Document B' }) {
  const normLines = (t) =>
    String(t || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

  const linesA = normLines(textA);
  const linesB = normLines(textB);
  const setA = new Set(linesA);
  const setB = new Set(linesB);

  const onlyInA = linesA.filter((l) => !setB.has(l));
  const onlyInB = linesB.filter((l) => !setA.has(l));
  const unchanged = linesA.filter((l) => setB.has(l));

  // Jaccard word similarity
  const wordsA = new Set((textA.toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter((w) => !STOP_WORDS.has(w)));
  const wordsB = new Set((textB.toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter((w) => !STOP_WORDS.has(w)));
  const shared = [...wordsA].filter((w) => wordsB.has(w));
  const unionSize = new Set([...wordsA, ...wordsB]).size || 1;
  const similarity = Math.round((shared.length / unionSize) * 100);

  return {
    titleA,
    titleB,
    similarity,
    stats: {
      wordsA: textA.split(/\s+/).filter(Boolean).length,
      wordsB: textB.split(/\s+/).filter(Boolean).length,
      linesA: linesA.length,
      linesB: linesB.length,
      addedCount: onlyInB.length,
      removedCount: onlyInA.length,
      unchangedCount: unchanged.length,
    },
    onlyInA: onlyInA.slice(0, 60),
    onlyInB: onlyInB.slice(0, 60),
    sharedTerms: shared.slice(0, 20),
    summary:
      similarity >= 90
        ? 'The two documents are nearly identical with only minor edits.'
        : similarity >= 60
          ? 'The documents share substantial content with moderate revisions.'
          : 'The documents differ significantly in structure and vocabulary.',
  };
}

export async function extractInformation({ text = '', aiConfig }) {
  if (!text.trim()) throw new Error('Upload or paste document text to extract information.');

  const emails = [...new Set(text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])];
  const phones = [...new Set(text.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g) || [])];
  const urls = [...new Set(text.match(/https?:\/\/[^\s)>"']+/g) || [])];
  const dates = [
    ...new Set(
      text.match(
        /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{2,4}|\d{4}-\d{2}-\d{2})\b/gi
      ) || []
    ),
  ];
  const amounts = [...new Set(text.match(/(?:[$€£₹]\s?[\d,]+(?:\.\d{1,2})?|\b\d+(?:\.\d+)?%)/g) || [])];
  const actionItems = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /\b(must|should|need to|deadline|due|action|todo|submit|complete|follow up|review|approved?)\b/i.test(l))
    .slice(0, 12);

  // Extract capitalized multi-word entities (organizations / proper nouns)
  const entityMatches = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}\b/g) || [];
  const entityFreq = new Map();
  for (const e of entityMatches) entityFreq.set(e, (entityFreq.get(e) || 0) + 1);
  const entities = [...entityFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name]) => name);

  return {
    emails: emails.slice(0, 15),
    phones: phones.slice(0, 15),
    urls: urls.slice(0, 15),
    dates: dates.slice(0, 15),
    amounts: amounts.slice(0, 15),
    entities,
    actionItems,
    wordCount: text.split(/\s+/).filter(Boolean).length,
    engine: aiConfig?.provider && aiConfig.provider !== 'local' ? 'Hybrid Pattern + AI Ready' : 'Local Entity Extractor',
  };
}

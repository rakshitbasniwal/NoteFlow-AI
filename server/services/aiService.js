const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by', 'for', 'with',
  'about', 'against', 'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'to', 'from', 'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again', 'further', 'once',
  'here', 'there', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most',
  'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  's', 't', 'can', 'will', 'just', 'don', 'should', 'now', 'is', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'that', 'this', 'these', 'those', 'it', 'its',
  'as', 'of', 'we', 'they', 'them', 'their', 'our', 'you', 'your', 'i', 'my', 'he', 'she', 'his', 'her',
]);

async function callLLMJsonOrText({ systemPrompt, userPrompt, config, expectJson = false }) {
  if (config.provider === 'gemini' && config.gemini.apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.gemini.model)}:generateContent?key=${encodeURIComponent(config.gemini.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.3,
          ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${err.slice(0, 200)}`);
    }
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
    return { raw, engine: `Gemini (${config.gemini.model})`, provider: 'gemini' };
  }

  if (config.provider === 'openai' && config.openai.apiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.openai.apiKey}`,
      },
      body: JSON.stringify({
        model: config.openai.model,
        temperature: 0.3,
        ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`OpenAI API error (${res.status}): ${err.slice(0, 200)}`);
    }
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content?.trim() || '';
    return { raw, engine: `OpenAI (${config.openai.model})`, provider: 'openai' };
  }

  if (config.provider === 'custom' && config.custom.baseUrl) {
    const base = config.custom.baseUrl.replace(/\/+$/, '');
    const headers = { 'Content-Type': 'application/json' };
    if (config.custom.apiKey) headers.Authorization = `Bearer ${config.custom.apiKey}`;
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.custom.model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Custom AI error (${res.status}): ${err.slice(0, 200)}`);
    }
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content?.trim() || '';
    return { raw, engine: `Custom (${config.custom.model})`, provider: 'custom' };
  }

  return null;
}

function safeParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match) {
      try {
        return JSON.parse(match[1]);
      } catch {
        return null;
      }
    }
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(text.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// Local Fallback NLP Helpers (works offline with zero API keys!)
// ---------------------------------------------------------------------------

function splitSentences(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/([.!?])\s+(?=[A-Z0-9])/g, '$1\n')
    .split(/\n+/)
    .map((s) => s.trim().replace(/^[-*•]\s+/, ''))
    .filter((s) => s.length > 18);
}

function scoreSentences(sentences) {
  const freq = new Map();
  for (const s of sentences) {
    const words = s.toLowerCase().match(/[a-z]{3,}/g) || [];
    for (const w of words) {
      if (!STOP_WORDS.has(w)) {
        freq.set(w, (freq.get(w) || 0) + 1);
      }
    }
  }
  const signalWords = ['important', 'key', 'summary', 'therefore', 'because', 'means', 'defines', 'used', 'requires', 'prevents', 'improves', 'note', 'remember', 'exam'];

  return sentences.map((s, idx) => {
    const words = s.toLowerCase().match(/[a-z]{3,}/g) || [];
    if (!words.length) return { s, idx, score: 0 };
    let score = 0;
    for (const w of words) {
      score += freq.get(w) || 0;
    }
    score = score / Math.sqrt(words.length + 2);
    if (idx === 0) score *= 1.25;
    if (signalWords.some((sig) => s.toLowerCase().includes(sig))) score *= 1.15;
    if (s.includes(':')) score *= 1.12;
    return { s, idx, score };
  });
}

function localSummarize(text, style = 'concise') {
  const sentences = splitSentences(text);
  if (sentences.length === 0) {
    return text.trim() || 'No content to summarize.';
  }
  const scored = scoreSentences(sentences);
  const count =
    style === 'concise' ? Math.min(2, sentences.length) :
    style === 'bullets' ? Math.min(5, sentences.length) :
    style === 'executive' ? Math.min(4, sentences.length) :
    Math.min(6, sentences.length);

  const selected = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.s);

  if (style === 'bullets') {
    return selected.map((line) => `- ${line}`).join('\n');
  }
  if (style === 'executive') {
    return `Overview:\n${selected[0]}\n\nKey Takeaways:\n${selected.slice(1).map((l) => `- ${l}`).join('\n') || `- ${selected[0]}`}`;
  }
  return selected.join(' ');
}

const COMMON_FIXES = [
  [/\bteh\b/gi, 'the', 'Common typo'],
  [/\brecieve\b/gi, 'receive', 'Spelling: i before e except after c'],
  [/\bseperate\b/gi, 'separate', 'Spelling correction'],
  [/\boccured\b/gi, 'occurred', 'Double consonant needed'],
  [/\buntill\b/gi, 'until', 'Spelling correction'],
  [/\bwich\b/gi, 'which', 'Spelling correction'],
  [/\bbecuse\b/gi, 'because', 'Spelling correction'],
  [/\bdefinately\b/gi, 'definitely', 'Spelling correction'],
  [/\bnetwrks\b/gi, 'networks', 'OCR/typo correction'],
  [/\blayred\b/gi, 'layered', 'OCR/typo correction'],
  [/\bactivatons\b/gi, 'activations', 'OCR/typo correction'],
  [/\bbackprop\b/gi, 'backpropagation', 'Expanded shorthand'],
  [/\bw\/\b/gi, 'with', 'Expanded shorthand'],
  [/\b\s{2,}/g, ' ', 'Removed extra spacing'],
  [/\bi\b/g, 'I', 'Capitalized pronoun "I"'],
  [/\bdont\b/gi, "don't", 'Added missing apostrophe'],
  [/\bcant\b/gi, "can't", 'Added missing apostrophe'],
  [/\bwont\b/gi, "won't", 'Added missing apostrophe'],
  [/\bdidnt\b/gi, "didn't", 'Added missing apostrophe'],
  [/\bisnt\b/gi, "isn't", 'Added missing apostrophe'],
  [/\bdoesnt\b/gi, "doesn't", 'Added missing apostrophe'],
  [/\bthier\b/gi, 'their', 'Spelling correction'],
  [/\bwritting\b/gi, 'writing', 'Spelling correction'],
  [/\benviroment\b/gi, 'environment', 'Spelling correction'],
  [/\bperformace\b/gi, 'performance', 'Spelling correction'],
  [/\balgorythm\b/gi, 'algorithm', 'Spelling correction'],
  [/\bimporant\b/gi, 'important', 'Spelling correction'],
];

function localGrammarFix(text) {
  let corrected = text.replace(/\r\n/g, '\n');
  const changes = [];

  for (const [regex, replacement, reason] of COMMON_FIXES) {
    corrected = corrected.replace(regex, (match) => {
      if (match === replacement || (replacement === ' ' && match === ' ')) return match;
      let finalRep = replacement;
      if (replacement !== ' ' && match[0] === match[0].toUpperCase() && match !== 'i') {
        finalRep = replacement.charAt(0).toUpperCase() + replacement.slice(1);
      }
      if (changes.length < 30 && match.trim() !== finalRep.trim()) {
        changes.push({ original: match.trim(), corrected: finalRep.trim(), reason });
      }
      return finalRep;
    });
  }

  // Capitalize start of lines/sentences & normalize trailing punctuation on prose paragraphs
  const lines = corrected.split('\n').map((line) => {
    let trimmed = line.replace(/[ \t]+$/g, '');
    if (!trimmed) return '';
    if (/^[-*•]\s+/.test(trimmed)) {
      const prefix = trimmed.match(/^[-*•]\s+/)[0];
      const rest = trimmed.slice(prefix.length);
      if (rest && /^[a-z]/.test(rest)) {
        const cap = rest.charAt(0).toUpperCase() + rest.slice(1);
        changes.push({ original: rest.slice(0, 14), corrected: cap.slice(0, 14), reason: 'Capitalized bullet item' });
        return prefix + cap;
      }
      return trimmed;
    }
    if (/^[a-z]/.test(trimmed)) {
      const oldStart = trimmed.slice(0, Math.min(18, trimmed.length));
      trimmed = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      changes.push({ original: oldStart, corrected: trimmed.slice(0, oldStart.length), reason: 'Capitalized sentence start' });
    }
    trimmed = trimmed.replace(/([.!?]\s+)([a-z])/g, (_, punct, ch) => {
      changes.push({ original: punct + ch, corrected: punct + ch.toUpperCase(), reason: 'Capitalized sentence after punctuation' });
      return punct + ch.toUpperCase();
    });
    trimmed = trimmed.replace(/!{2,}/g, '!');
    if (trimmed.length > 35 && !/[.!?:;)]$/.test(trimmed)) {
      trimmed += '.';
      changes.push({ original: trimmed.slice(-12, -1), corrected: trimmed.slice(-12), reason: 'Added ending period' });
    }
    return trimmed;
  });

  const finalText = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const uniqueChanges = [];
  const seen = new Set();
  for (const c of changes) {
    const key = `${c.original}->${c.corrected}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueChanges.push(c);
    }
  }

  return {
    correctedText: finalText,
    changes: uniqueChanges.slice(0, 20),
    stats: {
      changesCount: uniqueChanges.length,
      originalWords: text.split(/\s+/).filter(Boolean).length,
      correctedWords: finalText.split(/\s+/).filter(Boolean).length,
    },
  };
}

function localStudyNotes(text, title = 'Study Notes') {
  const sentences = splitSentences(text);
  const scored = scoreSentences(sentences);
  const topSentences = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(6, sentences.length))
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.s);

  // Extract candidate key terms (lines containing "Term: definition" or frequent capitalized/technical words)
  const keyConcepts = [];
  const usedTerms = new Set();

  for (const line of text.split('\n')) {
    const m = line.replace(/^[-*•\d.)\s]+/, '').match(/^([A-Za-z][A-Za-z0-9\s\-()/]{2,36}):\s+(.{12,})$/);
    if (m && keyConcepts.length < 6) {
      const term = m[1].trim();
      if (!usedTerms.has(term.toLowerCase())) {
        usedTerms.add(term.toLowerCase());
        keyConcepts.push({ term, definition: m[2].trim() });
      }
    }
  }

  if (keyConcepts.length < 4) {
    const wordFreq = new Map();
    const matches = text.match(/\b[A-Za-z]{5,}\b/g) || [];
    for (const w of matches) {
      const lower = w.toLowerCase();
      if (!STOP_WORDS.has(lower)) {
        wordFreq.set(lower, (wordFreq.get(lower) || 0) + 1);
      }
    }
    const topWords = [...wordFreq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
    for (const word of topWords) {
      if (keyConcepts.length >= 5) break;
      if (usedTerms.has(word)) continue;
      const contextSentence = sentences.find((s) => s.toLowerCase().includes(word));
      if (contextSentence) {
        usedTerms.add(word);
        keyConcepts.push({
          term: word.charAt(0).toUpperCase() + word.slice(1),
          definition: contextSentence,
        });
      }
    }
  }

  const flashcards = keyConcepts.slice(0, 5).map((kc) => ({
    q: `What is ${kc.term} according to these notes?`,
    a: kc.definition,
  }));

  if (flashcards.length === 0 && topSentences.length > 0) {
    flashcards.push({
      q: `Summarize the core idea of "${title}".`,
      a: topSentences.slice(0, 2).join(' '),
    });
  }

  const quiz = [];
  if (keyConcepts.length >= 2) {
    keyConcepts.slice(0, 3).forEach((kc, idx) => {
      const distractors = keyConcepts
        .filter((_, i) => i !== idx)
        .map((d) => d.term)
        .slice(0, 3);
      while (distractors.length < 3) {
        distractors.push(['Context Drift', 'Linear Collapse', 'Static Caching'][distractors.length]);
      }
      const options = [...distractors];
      const correctIdx = idx % 4;
      options.splice(correctIdx, 0, kc.term);
      const maskedDef = kc.definition.replace(new RegExp(kc.term, 'gi'), '________');
      quiz.push({
        question: `Which concept best matches this description: "${maskedDef.slice(0, 140)}${maskedDef.length > 140 ? '...' : ''}"`,
        options: options.slice(0, 4),
        answerIndex: correctIdx,
        explanation: `${kc.term}: ${kc.definition}`,
      });
    });
  }

  const summary = localSummarize(text, 'concise');
  const markdownParts = [
    `# Study Notes: ${title}`,
    `## Executive Summary\n${summary}`,
    `## Key Takeaways\n${topSentences.map((s) => `- ${s}`).join('\n') || '- Review the original text carefully.'}`,
  ];
  if (keyConcepts.length > 0) {
    markdownParts.push(
      `## Key Terms & Definitions\n${keyConcepts.map((kc) => `- **${kc.term}:** ${kc.definition}`).join('\n')}`
    );
  }
  if (flashcards.length > 0) {
    markdownParts.push(
      `## Flashcards\n${flashcards.map((f, i) => `**Q${i + 1}.** ${f.q}\n> **A:** ${f.a}`).join('\n\n')}`
    );
  }

  return {
    title: `Study Guide — ${title}`,
    summary,
    keyConcepts,
    flashcards,
    quiz,
    markdown: markdownParts.join('\n\n'),
  };
}

function localEnhance(text, mode = 'cleanup_ocr') {
  if (mode === 'cleanup_ocr') {
    const cleaned = localGrammarFix(text).correctedText;
    return cleaned
      .replace(/([a-z])-\s*\n([a-z])/g, '$1$2')
      .replace(/[|]/g, 'I')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n[ \t]+/g, '\n')
      .trim();
  }
  if (mode === 'formal') {
    return localGrammarFix(text).correctedText
      .replace(/\bcan't\b/gi, 'cannot')
      .replace(/\bdon't\b/gi, 'do not')
      .replace(/\bwon't\b/gi, 'will not')
      .replace(/\bget\b/gi, 'obtain')
      .replace(/\bfix\b/gi, 'resolve')
      .replace(/\bshow\b/gi, 'demonstrate')
      .replace(/\bbig\b/gi, 'significant');
  }
  if (mode === 'simple') {
    const sentences = splitSentences(localGrammarFix(text).correctedText);
    return sentences.map((s) => `- ${s}`).join('\n');
  }
  if (mode === 'academic') {
    const cleaned = localGrammarFix(text).correctedText;
    return `Analytical Notes:\n\n${cleaned}\n\nNote: These points should be reviewed in conjunction with primary references and worked examples.`;
  }
  return localGrammarFix(text).correctedText;
}

// ---------------------------------------------------------------------------
// Public AI Studio API
// ---------------------------------------------------------------------------

export async function summarizeText(text, style, config) {
  const styleGuide = {
    concise: 'Write a crisp 2-3 sentence summary capturing the essential thesis and conclusion.',
    bullets: 'Write 4-6 concise bullet points (starting with "- ") highlighting the core ideas.',
    detailed: 'Write a comprehensive multi-paragraph summary preserving nuances, definitions, and examples.',
    executive: 'Write an executive summary with a short "Overview:" paragraph followed by "Key Takeaways:" bullet points.',
  }[style] || 'Write a concise summary.';

  const llm = await callLLMJsonOrText({
    systemPrompt: 'You are NoteFlow AI, an expert academic and productivity editor. Respond cleanly with only the requested summary.',
    userPrompt: `${styleGuide}\n\nSOURCE TEXT:\n${text}`,
    config,
    expectJson: false,
  });

  if (llm && llm.raw) {
    return {
      summary: llm.raw,
      style,
      engine: llm.engine,
      provider: llm.provider,
    };
  }

  return {
    summary: localSummarize(text, style),
    style,
    engine: 'Local NLP Engine (Offline)',
    provider: 'local',
  };
}

export async function correctGrammar(text, config) {
  const llm = await callLLMJsonOrText({
    systemPrompt: `You are NoteFlow AI's grammar and OCR proofreading engine.
Fix spelling, grammar, punctuation, capitalization, and obvious OCR transcription errors while preserving meaning and structure.
Return STRICT JSON with this shape:
{
  "correctedText": "string",
  "changes": [
    { "original": "string", "corrected": "string", "reason": "short explanation" }
  ]
}`,
    userPrompt: `Proofread and correct the following text:\n\n${text}`,
    config,
    expectJson: true,
  });

  if (llm && llm.raw) {
    const parsed = safeParseJson(llm.raw);
    if (parsed && typeof parsed.correctedText === 'string') {
      const changes = Array.isArray(parsed.changes) ? parsed.changes.slice(0, 30) : [];
      return {
        correctedText: parsed.correctedText,
        changes,
        stats: {
          changesCount: changes.length,
          originalWords: text.split(/\s+/).filter(Boolean).length,
          correctedWords: parsed.correctedText.split(/\s+/).filter(Boolean).length,
        },
        engine: llm.engine,
        provider: llm.provider,
      };
    }
  }

  const local = localGrammarFix(text);
  return {
    ...local,
    engine: 'Local Grammar Engine (Offline)',
    provider: 'local',
  };
}

export async function generateStudyNotes(text, title, config) {
  const llm = await callLLMJsonOrText({
    systemPrompt: `You are NoteFlow AI's study-guide architect. Transform raw notes into structured, memorable study materials.
Return STRICT JSON matching this schema:
{
  "title": "string",
  "summary": "2-3 sentence overview",
  "keyConcepts": [{ "term": "string", "definition": "string" }],
  "flashcards": [{ "q": "question", "a": "concise answer" }],
  "quiz": [{ "question": "string", "options": ["A","B","C","D"], "answerIndex": 0, "explanation": "string" }],
  "markdown": "complete clean Markdown study guide with headings, bullets, and bold key terms"
}`,
    userPrompt: `Create a study kit (at least 4 key concepts, 4 flashcards, and 3 multiple-choice quiz questions when enough material exists) for "${title || 'Untitled Note'}":\n\n${text}`,
    config,
    expectJson: true,
  });

  if (llm && llm.raw) {
    const parsed = safeParseJson(llm.raw);
    if (parsed && (parsed.markdown || parsed.summary)) {
      return {
        title: parsed.title || `Study Guide — ${title}`,
        summary: parsed.summary || '',
        keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
        flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
        quiz: Array.isArray(parsed.quiz) ? parsed.quiz : [],
        markdown: parsed.markdown || '',
        engine: llm.engine,
        provider: llm.provider,
      };
    }
  }

  const local = localStudyNotes(text, title);
  return {
    ...local,
    engine: 'Local Study-Note Engine (Offline)',
    provider: 'local',
  };
}

export async function enhanceText(text, mode, config) {
  const instructions = {
    cleanup_ocr: 'Clean up OCR artifacts, broken line wraps, stray symbols, and punctuation while keeping all original facts intact. Format headings and bullets cleanly.',
    formal: 'Rewrite in clear, polished, professional prose suitable for reports or formal documents.',
    simple: 'Simplify into easy-to-read plain language and short bullet points for quick review.',
    academic: 'Rewrite in rigorous academic tone with precise terminology and logical paragraph flow.',
    expand: 'Expand these brief notes into well-explained paragraphs that clarify the implied concepts without inventing false facts.',
  }[mode] || 'Polish and improve clarity.';

  const llm = await callLLMJsonOrText({
    systemPrompt: 'You are NoteFlow AI, a document editor. Return only the improved text cleanly formatted.',
    userPrompt: `${instructions}\n\nSOURCE TEXT:\n${text}`,
    config,
    expectJson: false,
  });

  if (llm && llm.raw) {
    return {
      text: llm.raw,
      mode,
      engine: llm.engine,
      provider: llm.provider,
    };
  }

  return {
    text: localEnhance(text, mode),
    mode,
    engine: 'Local Rewrite Engine (Offline)',
    provider: 'local',
  };
}

export async function generateMindMap(text, title = 'Topic Overview', config) {
  const llm = await callLLMJsonOrText({
    systemPrompt: `You are NoteFlow AI's mind-map architect. Organize notes into a clean hierarchical mind map JSON:
{
  "root": "Central Topic Title",
  "branches": [
    {
      "label": "Main Branch (2-4 words)",
      "color": "#4F46E5",
      "children": [
        { "label": "Sub-idea (2-5 words)", "detail": "One crisp explanatory sentence" }
      ]
    }
  ]
}
Include 4 to 6 main branches and 2 to 4 children per branch.`,
    userPrompt: `Build a mind map for "${title}":\n\n${text.slice(0, 6000)}`,
    config,
    expectJson: true,
  }).catch(() => null);

  if (llm?.raw) {
    const parsed = safeParseJson(llm.raw);
    if (parsed?.root && Array.isArray(parsed.branches) && parsed.branches.length) {
      return { ...parsed, engine: llm.engine };
    }
  }

  // Deterministic local mind map builder
  const palette = ['#4F46E5', '#7C3AED', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];
  const study = localStudyNotes(text, title);
  const branches = [];

  if (study.keyConcepts.length) {
    branches.push(
      ...study.keyConcepts.slice(0, 5).map((kc, idx) => ({
        label: kc.term.slice(0, 26),
        color: palette[idx % palette.length],
        children: kc.definition
          .split(/[.;,]/)
          .map((s) => s.trim())
          .filter((s) => s.length > 6)
          .slice(0, 3)
          .map((frag) => ({
            label: frag.split(' ').slice(0, 5).join(' '),
            detail: frag,
          })),
      }))
    );
  }

  if (branches.length < 2) {
    const sents = splitSentences(text);
    sents.slice(0, 4).forEach((s, i) => {
      const words = s.split(/\s+/);
      branches.push({
        label: words.slice(0, 3).join(' '),
        color: palette[i % palette.length],
        children: [{ label: words.slice(3, 8).join(' ') || s.slice(0, 28), detail: s }],
      });
    });
  }

  return {
    root: title || 'Study Topic',
    branches: branches.length
      ? branches
      : [{ label: 'Key Ideas', color: '#4F46E5', children: [{ label: 'Add more notes', detail: text.slice(0, 80) }] }],
    engine: 'Local Mind-Map Engine (Offline)',
  };
}

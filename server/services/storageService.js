import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '..', 'data');
const uploadsDir = path.join(dataDir, 'uploads');
const notesFile = path.join(dataDir, 'notes.json');

function ensureDirs() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
}

function createSeedNotes() {
  const now = new Date();
  const hourAgo = new Date(now.getTime() - 3600 * 1000).toISOString();
  const dayAgo = new Date(now.getTime() - 86400 * 1000).toISOString();

  return [
    {
      id: crypto.randomUUID(),
      title: 'Neural Networks & Backpropagation — Lecture 04',
      html: `<h1>Neural Networks &amp; Backpropagation</h1>
<p><strong>Course:</strong> CS 410 — Machine Learning Fundamentals</p>
<p>Artificial neural networks compute layered representations by passing inputs through weighted linear combinations followed by non-linear activation functions such as <strong>ReLU</strong>, <strong>Sigmoid</strong>, or <strong>GELU</strong>. Without non-linearity, stacking layers collapses into a single linear transformation.</p>
<h2>Key Concepts</h2>
<ul>
<li><strong>Forward Propagation:</strong> Computes layer activations from input features to the predicted output and evaluates the loss function (e.g., cross-entropy or MSE).</li>
<li><strong>Backpropagation:</strong> Applies the chain rule of calculus in reverse from the output layer to compute partial derivatives of the loss with respect to every weight and bias.</li>
<li><strong>Gradient Descent:</strong> Iteratively updates parameters opposite to the gradient direction scaled by the learning rate.</li>
<li><strong>Regularization:</strong> Techniques such as dropout, weight decay (L2), and early stopping prevent overfitting on training data.</li>
</ul>
<h2>Gradient Update Rule</h2>
<blockquote>Parameters move downhill on the loss surface: choose a learning rate that balances fast convergence against unstable oscillation.</blockquote>
<p>During training, vanishing gradients can occur in very deep networks with saturating activations. Residual connections (skip connections), batch normalization, and ReLU-family activations significantly improve gradient flow.</p>`,
      content: `Neural Networks & Backpropagation\nCourse: CS 410 — Machine Learning Fundamentals\n\nArtificial neural networks compute layered representations by passing inputs through weighted linear combinations followed by non-linear activation functions such as ReLU, Sigmoid, or GELU. Without non-linearity, stacking layers collapses into a single linear transformation.\n\nKey Concepts:\n- Forward Propagation: Computes layer activations from input features to the predicted output and evaluates the loss function (e.g., cross-entropy or MSE).\n- Backpropagation: Applies the chain rule of calculus in reverse from the output layer to compute partial derivatives of the loss with respect to every weight and bias.\n- Gradient Descent: Iteratively updates parameters opposite to the gradient direction scaled by the learning rate.\n- Regularization: Techniques such as dropout, weight decay (L2), and early stopping prevent overfitting on training data.\n\nDuring training, vanishing gradients can occur in very deep networks with saturating activations. Residual connections (skip connections), batch normalization, and ReLU-family activations significantly improve gradient flow.`,
      originalOcrText: `neural netwrks & backprop - lec 04\nNN compute layred reps using weights + non-linear activatons (ReLU, sigmoid).\nForward prop: input -> hidden -> loss.\nBackprop uses chain rule to get dL/dW for each layer.\nVanishing gradients happen in deep nets w/ sigmoid. Use ReLU + skip connections to fix it!!`,
      sourceType: 'handwritten',
      sourceMeta: {
        engine: 'Sample Demo',
        confidence: 94.2,
        fileName: 'lecture-04-notes.png',
      },
      sourceImageUrl: null,
      tags: ['ML', 'Lecture Notes', 'Exam Prep'],
      pinned: true,
      studyData: {
        summary: 'Neural networks learn layered representations via non-linear activations, forward propagation, and backpropagation using the chain rule. Regularization, ReLU activations, and residual connections stabilize training and prevent overfitting.',
        keyConcepts: [
          { term: 'Forward Propagation', definition: 'Passes input features through weighted layers and activations to produce predictions and loss.' },
          { term: 'Backpropagation', definition: 'Uses the calculus chain rule backwards to compute weight gradients from the loss.' },
          { term: 'Vanishing Gradients', definition: 'Shrinking gradient magnitudes in deep networks caused by saturating activations like sigmoid.' },
          { term: 'Regularization', definition: 'Methods like dropout and L2 weight decay that improve generalization and curb overfitting.' },
        ],
        flashcards: [
          {
            q: 'Why are non-linear activation functions required between neural network layers?',
            a: 'Without non-linear activations, stacking multiple linear layers mathematically collapses into a single linear transformation.',
          },
          {
            q: 'What calculus rule powers backpropagation?',
            a: 'The chain rule, applied backward from the loss function to compute partial derivatives with respect to every weight and bias.',
          },
          {
            q: 'Name three techniques that mitigate vanishing gradients in deep networks.',
            a: 'ReLU-family activations, residual (skip) connections, and batch normalization.',
          },
        ],
        quiz: [
          {
            question: 'Which technique applies the chain rule in reverse to compute weight gradients?',
            options: ['Forward propagation', 'Backpropagation', 'Batch normalization', 'Dropout'],
            answerIndex: 1,
            explanation: 'Backpropagation computes partial derivatives of the loss with respect to each weight starting from the output layer.',
          },
          {
            question: 'Which activation issue is mitigated by skip connections and ReLU?',
            options: ['Tokenization drift', 'Vanishing gradients', 'Data leakage', 'Under-sampling'],
            answerIndex: 1,
            explanation: 'Saturating activations shrink gradients across many layers; ReLU and residual connections keep gradient flow strong.',
          },
        ],
      },
      versions: [
        {
          id: crypto.randomUUID(),
          label: 'Initial OCR Capture',
          createdAt: dayAgo,
          content: `neural netwrks & backprop - lec 04\nNN compute layred reps using weights + non-linear activatons (ReLU, sigmoid).\nForward prop: input -> hidden -> loss.\nBackprop uses chain rule to get dL/dW for each layer.\nVanishing gradients happen in deep nets w/ sigmoid. Use ReLU + skip connections to fix it!!`,
        },
      ],
      createdAt: dayAgo,
      updatedAt: hourAgo,
    },
    {
      id: crypto.randomUUID(),
      title: 'Welcome to NoteFlow AI — Quick Start Guide',
      html: `<h1>Welcome to NoteFlow AI</h1>
<p>Turn messy handwritten pages, PDFs, and Word documents into clean, searchable, study-ready digital notes in seconds.</p>
<h2>What You Can Do</h2>
<ul>
<li><strong>Scan Handwriting (OCR):</strong> Upload a photo of handwritten notes, paste an image from your clipboard, or sketch directly on the built-in handwriting pad.</li>
<li><strong>Image Preprocessing:</strong> Boost contrast, convert to grayscale, and apply crisp thresholding before running OCR for sharper text extraction.</li>
<li><strong>AI Studio:</strong> Summarize notes into TL;DRs or bullet points, fix grammar and OCR typos with an interactive diff view, or generate structured study guides with flashcards and quizzes.</li>
<li><strong>PDF &amp; Word Conversion:</strong> Import existing <code>.pdf</code> and <code>.docx</code> files directly into the editor and export polished PDF, Word (<code>.docx</code>), Markdown, or plain text documents anytime.</li>
</ul>
<h2>Try It Now</h2>
<p>Click <strong>Scan Note</strong> in the top-left sidebar to draw or upload handwritten text, or open the <strong>AI Studio</strong> panel on the right to summarize or turn this note into a Study Kit!</p>`,
      content: `Welcome to NoteFlow AI\n\nTurn messy handwritten pages, PDFs, and Word documents into clean, searchable, study-ready digital notes in seconds.\n\nWhat You Can Do:\n- Scan Handwriting (OCR): Upload a photo of handwritten notes, paste an image from your clipboard, or sketch directly on the built-in handwriting pad.\n- Image Preprocessing: Boost contrast, convert to grayscale, and apply crisp thresholding before running OCR for sharper text extraction.\n- AI Studio: Summarize notes into TL;DRs or bullet points, fix grammar and OCR typos with an interactive diff view, or generate structured study guides with flashcards and quizzes.\n- PDF & Word Conversion: Import existing .pdf and .docx files directly into the editor and export polished PDF, Word (.docx), Markdown, or plain text documents anytime.\n\nTry It Now:\nClick Scan Note in the top-left sidebar to draw or upload handwritten text, or open the AI Studio panel on the right to summarize or turn this note into a Study Kit!`,
      originalOcrText: null,
      sourceType: 'manual',
      sourceMeta: null,
      sourceImageUrl: null,
      tags: ['Guide', 'Getting Started'],
      pinned: false,
      studyData: null,
      versions: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];
}

function readNotes() {
  ensureDirs();
  if (!fs.existsSync(notesFile)) {
    const seeded = createSeedNotes();
    fs.writeFileSync(notesFile, JSON.stringify(seeded, null, 2), 'utf-8');
    return seeded;
  }
  try {
    const raw = fs.readFileSync(notesFile, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeNotes(notes) {
  ensureDirs();
  const tmpFile = notesFile + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(notes, null, 2), 'utf-8');
  fs.renameSync(tmpFile, notesFile);
}

export function listNotes({ search = '', tag = '', sourceType = '', pinnedOnly = false } = {}) {
  let notes = readNotes();

  if (search) {
    const q = search.toLowerCase();
    notes = notes.filter(
      (n) =>
        (n.title || '').toLowerCase().includes(q) ||
        (n.content || '').toLowerCase().includes(q) ||
        (n.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  }
  if (tag) {
    notes = notes.filter((n) => (n.tags || []).some((t) => t.toLowerCase() === tag.toLowerCase()));
  }
  if (sourceType) {
    notes = notes.filter((n) => n.sourceType === sourceType);
  }
  if (pinnedOnly) {
    notes = notes.filter((n) => Boolean(n.pinned));
  }

  return notes.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
  });
}

export function getNoteById(id) {
  return readNotes().find((n) => n.id === id) || null;
}

export function createNote(payload = {}) {
  const notes = readNotes();
  const now = new Date().toISOString();
  const note = {
    id: crypto.randomUUID(),
    title: payload.title?.trim() || 'Untitled Note',
    html: payload.html ?? (payload.content ? textToBasicHtml(payload.content) : '<p></p>'),
    content: payload.content ?? '',
    originalOcrText: payload.originalOcrText ?? null,
    sourceType: payload.sourceType || 'manual',
    sourceMeta: payload.sourceMeta || null,
    sourceImageUrl: payload.sourceImageUrl || null,
    tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 12) : [],
    pinned: Boolean(payload.pinned),
    studyData: payload.studyData || null,
    versions: Array.isArray(payload.versions) ? payload.versions : [],
    createdAt: now,
    updatedAt: now,
  };
  notes.unshift(note);
  writeNotes(notes);
  return note;
}

export function updateNote(id, patch = {}) {
  const notes = readNotes();
  const idx = notes.findIndex((n) => n.id === id);
  if (idx === -1) return null;

  const existing = notes[idx];
  const next = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };

  if (patch.saveVersion && typeof patch.versionLabel === 'string') {
    const versions = Array.isArray(existing.versions) ? [...existing.versions] : [];
    versions.unshift({
      id: crypto.randomUUID(),
      label: patch.versionLabel,
      createdAt: new Date().toISOString(),
      content: existing.content || '',
      html: existing.html || '',
    });
    next.versions = versions.slice(0, 15);
  }
  delete next.saveVersion;
  delete next.versionLabel;

  notes[idx] = next;
  writeNotes(notes);
  return next;
}

export function deleteNote(id) {
  const notes = readNotes();
  const target = notes.find((n) => n.id === id);
  if (!target) return false;
  const remaining = notes.filter((n) => n.id !== id);
  writeNotes(remaining);

  if (target.sourceImageUrl && target.sourceImageUrl.startsWith('/api/uploads/')) {
    const filename = path.basename(target.sourceImageUrl);
    const fullPath = path.join(uploadsDir, filename);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
  return true;
}

export function saveUploadedImage(buffer, originalName = 'note.png', mimeType = 'image/png') {
  ensureDirs();
  const extFromName = path.extname(originalName).toLowerCase();
  const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'];
  let ext = allowed.includes(extFromName) ? extFromName : '';
  if (!ext) {
    if (mimeType.includes('jpeg')) ext = '.jpg';
    else if (mimeType.includes('webp')) ext = '.webp';
    else if (mimeType.includes('gif')) ext = '.gif';
    else ext = '.png';
  }
  const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
  const fullPath = path.join(uploadsDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return {
    filename,
    url: `/api/uploads/${filename}`,
    fullPath,
  };
}

export function getUploadFilePath(filename) {
  const safeName = path.basename(filename);
  const fullPath = path.join(uploadsDir, safeName);
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function textToBasicHtml(text = '') {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const blocks = escaped.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      const lines = trimmed.split('\n');
      if (lines.every((l) => /^[-*•]\s+/.test(l.trim()))) {
        const items = lines.map((l) => `<li>${l.trim().replace(/^[-*•]\s+/, '')}</li>`).join('');
        return `<ul>${items}</ul>`;
      }
      if (lines.every((l) => /^\d+[.)]\s+/.test(l.trim()))) {
        const items = lines.map((l) => `<li>${l.trim().replace(/^\d+[.)]\s+/, '')}</li>`).join('');
        return `<ol>${items}</ol>`;
      }
      if (trimmed.startsWith('# ')) return `<h1>${trimmed.slice(2)}</h1>`;
      if (trimmed.startsWith('## ')) return `<h2>${trimmed.slice(3)}</h2>`;
      if (trimmed.startsWith('### ')) return `<h3>${trimmed.slice(4)}</h3>`;
      return `<p>${lines.join('<br />')}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

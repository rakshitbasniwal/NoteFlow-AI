const SETTINGS_KEY = 'noteflow_ai_settings_v1';

export const DEFAULT_SETTINGS = {
  aiProvider: 'auto',
  aiApiKey: '',
  aiModel: '',
  aiBaseUrl: '',
  ocrProvider: 'auto',
  ocrApiKey: '',
  theme: 'light',
  fontStyle: 'sans',
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(next) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
}

function buildHeaders(settings, isJson = true) {
  const headers = {};
  if (isJson) headers['Content-Type'] = 'application/json';
  if (settings) {
    if (settings.aiProvider && settings.aiProvider !== 'auto') headers['x-ai-provider'] = settings.aiProvider;
    if (settings.aiApiKey) headers['x-ai-api-key'] = settings.aiApiKey;
    if (settings.aiModel) headers['x-ai-model'] = settings.aiModel;
    if (settings.aiBaseUrl) headers['x-ai-base-url'] = settings.aiBaseUrl;
    if (settings.ocrProvider && settings.ocrProvider !== 'auto') headers['x-ocr-provider'] = settings.ocrProvider;
    if (settings.ocrApiKey) headers['x-ocr-api-key'] = settings.ocrApiKey;
    else if (settings.ocrProvider === settings.aiProvider && settings.aiApiKey) {
      headers['x-ocr-api-key'] = settings.aiApiKey;
    }
  }
  return headers;
}

async function handleJson(res) {
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || `Request failed (${res.status})` };
  }
  if (!res.ok) {
    if ((res.status === 500 || res.status === 502 || res.status === 503) && !text.trim()) {
      throw new Error('Backend server (port 5000) is offline or restarting. Check your terminal and restart "npm run dev".');
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function handleBinaryDownload(res, fallbackName) {
  if (!res.ok) {
    const text = await res.text();
    let msg = text;
    try {
      msg = JSON.parse(text).error || text;
    } catch {
      // plain text
    }
    throw new Error(msg || `Processing failed (${res.status})`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const match = disp.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : fallbackName;
  const metaRaw = res.headers.get('X-NoteFlow-Meta');
  let meta = null;
  if (metaRaw) {
    try {
      meta = JSON.parse(metaRaw);
    } catch {
      meta = null;
    }
  }
  triggerDownload(blob, filename);
  return { filename, size: blob.size, blob, meta };
}

export const api = {
  // System & Dashboard
  getConfigStatus: () => fetch('/api/config/status').then(handleJson),
  testOcrKey: (provider, apiKey, model = '') =>
    fetch('/api/config/test-ocr-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, apiKey, model }),
    }).then(handleJson),
  getDashboardOverview: (search = '') =>
    fetch(`/api/dashboard/overview${search ? `?search=${encodeURIComponent(search)}` : ''}`).then(handleJson),
  updateProfile: (patch) =>
    fetch('/api/dashboard/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).then(handleJson),

  // Notes (Smart Study Workspace)
  listNotes: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.tag) qs.set('tag', params.tag);
    if (params.sourceType) qs.set('sourceType', params.sourceType);
    if (params.pinned) qs.set('pinned', 'true');
    return fetch(`/api/notes${qs.toString() ? `?${qs}` : ''}`).then(handleJson);
  },
  createNote: (payload) =>
    fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(handleJson),
  updateNote: (id, patch) =>
    fetch(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).then(handleJson),
  deleteNote: (id) => fetch(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(handleJson),

  // Study Planner & Quiz History
  listStudyTasks: () => fetch('/api/dashboard/study/tasks').then(handleJson),
  saveStudyTask: (task) =>
    fetch(task.id ? `/api/dashboard/study/tasks/${encodeURIComponent(task.id)}` : '/api/dashboard/study/tasks', {
      method: task.id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task),
    }).then(handleJson),
  deleteStudyTask: (id) => fetch(`/api/dashboard/study/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(handleJson),
  listQuizHistory: () => fetch('/api/dashboard/study/quiz-history').then(handleJson),
  recordQuizAttempt: (payload) =>
    fetch('/api/dashboard/study/quiz-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(handleJson),

  // OCR (Image + PDF page + English/Hindi)
  recognizeHandwriting: async ({ file, imageDataUrl, fileName, lang = 'eng', psm = '6', skipLog = false }, settings) => {
    if (file) {
      const form = new FormData();
      form.append('image', file);
      form.append('lang', lang);
      form.append('psm', psm);
      if (skipLog) form.append('skipLog', 'true');
      return fetch('/api/ocr/recognize', {
        method: 'POST',
        headers: buildHeaders(settings, false),
        body: form,
      }).then(handleJson);
    }
    return fetch('/api/ocr/recognize', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ imageDataUrl, fileName, lang, psm, skipLog }),
    }).then(handleJson);
  },

  // AI Studio & Mind Maps
  summarize: (text, style, settings) =>
    fetch('/api/ai/summarize', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ text, style }),
    }).then(handleJson),
  correctGrammar: (text, settings) =>
    fetch('/api/ai/grammar', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ text }),
    }).then(handleJson),
  generateStudyNotes: (text, title, settings) =>
    fetch('/api/ai/study-notes', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ text, title }),
    }).then(handleJson),
  enhanceText: (text, mode, settings) =>
    fetch('/api/ai/enhance', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ text, mode }),
    }).then(handleJson),
  generateMindMap: (text, title, settings) =>
    fetch('/api/ai/mind-map', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ text, title }),
    }).then(handleJson),

  // Generic Document Import / Export
  importDocument: (file) => {
    const form = new FormData();
    form.append('file', file);
    return fetch('/api/documents/import', { method: 'POST', body: form }).then(handleJson);
  },
  exportDocument: async (format, payload) => {
    const ext = format === 'markdown' ? 'md' : format;
    const res = await fetch(`/api/documents/export/${format}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const out = await handleBinaryDownload(res, `noteflow-note.${ext}`);
    return out.filename;
  },

  // PDF Studio Tools (all real binary processing)
  inspectPdf: (file, password = '') => {
    const form = new FormData();
    form.append('file', file);
    if (password) form.append('password', password);
    return fetch('/api/pdf/inspect', { method: 'POST', body: form }).then(handleJson);
  },
  runPdfTool: async (endpoint, formData, fallbackFilename = 'noteflow-output.pdf') => {
    const res = await fetch(`/api/pdf/${endpoint}`, { method: 'POST', body: formData });
    return handleBinaryDownload(res, fallbackFilename);
  },
  buildOcrPdf: async (title, content) => {
    const res = await fetch('/api/pdf/ocr-to-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, content }),
    });
    return handleBinaryDownload(res, 'noteflow-ocr.pdf');
  },

  // Resume Intelligence
  parseResumeFile: (file) => {
    const form = new FormData();
    form.append('file', file);
    return fetch('/api/resume/parse', { method: 'POST', body: form }).then(handleJson);
  },
  analyzeResume: ({ file, resumeText, jobDescription, fileName }, settings) => {
    if (file) {
      const form = new FormData();
      form.append('file', file);
      if (jobDescription) form.append('jobDescription', jobDescription);
      return fetch('/api/resume/analyze', {
        method: 'POST',
        headers: buildHeaders(settings, false),
        body: form,
      }).then(handleJson);
    }
    return fetch('/api/resume/analyze', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ resumeText, jobDescription, fileName }),
    }).then(handleJson);
  },
  exportResume: async (format, resume, template) => {
    const res = await fetch(`/api/resume/export/${format}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume, template }),
    });
    return handleBinaryDownload(res, `resume-${template}.${format}`);
  },
  listSavedResumes: () => fetch('/api/resume/saved').then(handleJson),
  saveResume: (payload) =>
    fetch('/api/resume/saved', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(handleJson),
  deleteResume: (id) => fetch(`/api/resume/saved/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(handleJson),

  // AI Document Assistant
  listChatSessions: () => fetch('/api/assistant/sessions').then(handleJson),
  getChatSession: (id) => fetch(`/api/assistant/sessions/${encodeURIComponent(id)}`).then(handleJson),
  deleteChatSession: (id) => fetch(`/api/assistant/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(handleJson),
  uploadChatDoc: ({ file, text, title }) => {
    if (file) {
      const form = new FormData();
      form.append('file', file);
      return fetch('/api/assistant/upload', { method: 'POST', body: form }).then(handleJson);
    }
    return fetch('/api/assistant/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, title }),
    }).then(handleJson);
  },
  sendChatQuestion: (sessionId, question, settings) =>
    fetch('/api/assistant/chat', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ sessionId, question }),
    }).then(handleJson),
  translateText: (text, targetLanguage, settings) =>
    fetch('/api/assistant/translate', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ text, targetLanguage }),
    }).then(handleJson),
  compareDocs: (formData) =>
    fetch('/api/assistant/compare', { method: 'POST', body: formData }).then(handleJson),
  extractDocInfo: ({ file, text, title }, settings) => {
    if (file) {
      const form = new FormData();
      form.append('file', file);
      return fetch('/api/assistant/extract', {
        method: 'POST',
        headers: buildHeaders(settings, false),
        body: form,
      }).then(handleJson);
    }
    return fetch('/api/assistant/extract', {
      method: 'POST',
      headers: buildHeaders(settings, true),
      body: JSON.stringify({ text, title }),
    }).then(handleJson);
  },
};

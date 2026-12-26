import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// Mongoose Schemas
const DocumentRecordSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    module: {
      type: String,
      enum: ['pdf-studio', 'resume', 'ocr', 'assistant', 'study'],
      required: true,
      index: true,
    },
    action: { type: String, default: 'processed' },
    fileName: { type: String, default: '' },
    fileType: { type: String, default: 'pdf' },
    fileSize: { type: Number, default: 0 },
    previewText: { type: String, default: '' },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

const ResumeRecordSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, default: 'Untitled Resume' },
    template: { type: String, default: 'modern' },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    atsScore: { type: Number, default: null },
    lastAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

const ChatSessionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    documentTitle: { type: String, required: true },
    documentType: { type: String, default: 'pdf' },
    pageCount: { type: Number, default: 1 },
    documentText: { type: String, default: '' },
    chunks: { type: [mongoose.Schema.Types.Mixed], default: [] },
    messages: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);

const StudyTaskSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    subject: { type: String, default: 'General' },
    dueDate: { type: String, default: '' },
    durationMin: { type: Number, default: 45 },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    completed: { type: Boolean, default: false },
    noteId: { type: String, default: null },
  },
  { timestamps: true }
);

const QuizHistorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    noteTitle: { type: String, default: 'Quiz' },
    score: { type: Number, required: true },
    total: { type: Number, required: true },
    percentage: { type: Number, required: true },
  },
  { timestamps: true }
);

const UserProfileSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    name: { type: String, default: 'Alex Rivera' },
    email: { type: String, default: 'alex@noteflow.ai' },
    role: { type: String, default: 'Product Designer & CS Student' },
    dailyGoalMinutes: { type: Number, default: 90 },
  },
  { timestamps: true }
);

export const DocumentRecordModel =
  mongoose.models.DocumentRecord || mongoose.model('DocumentRecord', DocumentRecordSchema);
export const ResumeRecordModel =
  mongoose.models.ResumeRecord || mongoose.model('ResumeRecord', ResumeRecordSchema);
export const ChatSessionModel =
  mongoose.models.ChatSession || mongoose.model('ChatSession', ChatSessionSchema);
export const StudyTaskModel =
  mongoose.models.StudyTask || mongoose.model('StudyTask', StudyTaskSchema);
export const QuizHistoryModel =
  mongoose.models.QuizHistory || mongoose.model('QuizHistory', QuizHistorySchema);
export const UserProfileModel =
  mongoose.models.UserProfile || mongoose.model('UserProfile', UserProfileSchema);

let dbState = {
  connected: false,
  mode: 'local-json',
  uri: '',
  lastError: null,
};

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/noteflow_ai';
  dbState.uri = uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:***@');

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 2500,
      connectTimeoutMS: 2500,
    });
    dbState.connected = true;
    dbState.mode = 'mongodb';
    dbState.lastError = null;
    console.log(`[DB] Connected to MongoDB: ${dbState.uri}`);
    await seedDefaultsIfEmpty();
  } catch (err) {
    dbState.connected = false;
    dbState.mode = 'local-json';
    dbState.lastError = err.message;
    console.warn(`[DB] MongoDB unavailable (${err.message}). Using local JSON persistence fallback.`);
  }
  return dbState;
}

export function getDbStatus() {
  return {
    connected: dbState.connected && mongoose.connection.readyState === 1,
    mode: dbState.connected && mongoose.connection.readyState === 1 ? 'mongodb' : 'local-json',
    uri: dbState.uri,
    lastError: dbState.lastError,
  };
}

// Local JSON fallback helper
function jsonPath(name) {
  return path.join(dataDir, `${name}.json`);
}

function readJson(name, fallback = []) {
  const p = jsonPath(name);
  if (!fs.existsSync(p)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {
    return fallback;
  }
}

function writeJson(name, value) {
  const p = jsonPath(name);
  const tmp = p + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf-8');
  fs.renameSync(tmp, p);
}

function useMongo() {
  return dbState.connected && mongoose.connection.readyState === 1;
}

// Seed default records cleanly
async function seedDefaultsIfEmpty() {
  const profileCount = await UserProfileModel.countDocuments();
  if (profileCount === 0) {
    await UserProfileModel.create({
      key: 'default',
      name: 'Alex Rivera',
      email: 'alex@noteflow.ai',
      role: 'Software Engineer & Researcher',
      dailyGoalMinutes: 90,
    });
  }
}

// --- Recent Documents / Activity Tracking ---
export async function logDocumentActivity({
  title,
  module,
  action = 'processed',
  fileName = '',
  fileType = 'pdf',
  fileSize = 0,
  previewText = '',
  meta = {},
}) {
  const record = {
    id: crypto.randomUUID(),
    title: title || fileName || 'Untitled Document',
    module,
    action,
    fileName,
    fileType,
    fileSize,
    previewText: String(previewText || '').slice(0, 200),
    meta,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (useMongo()) {
    const doc = await DocumentRecordModel.create(record);
    return doc.toObject();
  }
  const all = readJson('recent_docs', []);
  all.unshift(record);
  writeJson('recent_docs', all.slice(0, 80));
  return record;
}

export async function listRecentDocuments({ search = '', module = '', limit = 30 } = {}) {
  if (useMongo()) {
    const filter = {};
    if (module) filter.module = module;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { fileName: { $regex: search, $options: 'i' } },
        { previewText: { $regex: search, $options: 'i' } },
      ];
    }
    return DocumentRecordModel.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  }
  let all = readJson('recent_docs', []);
  if (module) all = all.filter((d) => d.module === module);
  if (search) {
    const q = search.toLowerCase();
    all = all.filter(
      (d) =>
        (d.title || '').toLowerCase().includes(q) ||
        (d.fileName || '').toLowerCase().includes(q) ||
        (d.previewText || '').toLowerCase().includes(q)
    );
  }
  return all.slice(0, limit);
}

// --- Resume Records ---
export async function listResumes() {
  if (useMongo()) return ResumeRecordModel.find().sort({ updatedAt: -1 }).lean();
  return readJson('resumes', []).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function saveResumeRecord(payload) {
  const now = new Date().toISOString();
  const id = payload.id || crypto.randomUUID();
  const record = {
    id,
    title: payload.title || 'Untitled Resume',
    template: payload.template || 'modern',
    data: payload.data || {},
    atsScore: payload.atsScore ?? null,
    lastAnalysis: payload.lastAnalysis ?? null,
    updatedAt: now,
  };
  if (useMongo()) {
    const doc = await ResumeRecordModel.findOneAndUpdate(
      { id },
      { $set: record, $setOnInsert: { createdAt: now } },
      { upsert: true, new: true }
    ).lean();
    return doc;
  }
  const all = readJson('resumes', []);
  const idx = all.findIndex((r) => r.id === id);
  if (idx >= 0) all[idx] = { ...all[idx], ...record };
  else all.unshift({ ...record, createdAt: now });
  writeJson('resumes', all);
  return idx >= 0 ? all[idx] : all[0];
}

export async function deleteResumeRecord(id) {
  if (useMongo()) {
    const res = await ResumeRecordModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const all = readJson('resumes', []);
  const next = all.filter((r) => r.id !== id);
  writeJson('resumes', next);
  return next.length < all.length;
}

// --- AI Assistant Chat Sessions ---
export async function listChatSessions() {
  if (useMongo()) {
    return ChatSessionModel.find({}, { documentText: 0, chunks: 0 }).sort({ updatedAt: -1 }).lean();
  }
  return readJson('chat_sessions', [])
    .map(({ documentText, chunks, ...rest }) => rest)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function getChatSession(id) {
  if (useMongo()) return ChatSessionModel.findOne({ id }).lean();
  return readJson('chat_sessions', []).find((s) => s.id === id) || null;
}

export async function upsertChatSession(session) {
  const now = new Date().toISOString();
  const id = session.id || crypto.randomUUID();
  const rec = { ...session, id, updatedAt: now };
  if (useMongo()) {
    return ChatSessionModel.findOneAndUpdate(
      { id },
      { $set: rec, $setOnInsert: { createdAt: now } },
      { upsert: true, new: true }
    ).lean();
  }
  const all = readJson('chat_sessions', []);
  const idx = all.findIndex((s) => s.id === id);
  if (idx >= 0) all[idx] = { ...all[idx], ...rec };
  else all.unshift({ ...rec, createdAt: now });
  writeJson('chat_sessions', all.slice(0, 30));
  return idx >= 0 ? all[idx] : all[0];
}

export async function deleteChatSession(id) {
  if (useMongo()) {
    const r = await ChatSessionModel.deleteOne({ id });
    return r.deletedCount > 0;
  }
  const all = readJson('chat_sessions', []);
  const next = all.filter((s) => s.id !== id);
  writeJson('chat_sessions', next);
  return next.length < all.length;
}

// --- Study Planner & Progress ---
export async function listStudyTasks() {
  if (useMongo()) return StudyTaskModel.find().sort({ completed: 1, dueDate: 1, createdAt: -1 }).lean();
  const items = readJson('study_tasks', []);
  return items.sort((a, b) => Number(a.completed) - Number(b.completed));
}

export async function upsertStudyTask(task) {
  const now = new Date().toISOString();
  const id = task.id || crypto.randomUUID();
  const rec = {
    id,
    title: task.title || 'Study session',
    subject: task.subject || 'General',
    dueDate: task.dueDate || new Date().toISOString().slice(0, 10),
    durationMin: Number(task.durationMin || 45),
    priority: task.priority || 'medium',
    completed: Boolean(task.completed),
    noteId: task.noteId || null,
    updatedAt: now,
  };
  if (useMongo()) {
    return StudyTaskModel.findOneAndUpdate(
      { id },
      { $set: rec, $setOnInsert: { createdAt: now } },
      { upsert: true, new: true }
    ).lean();
  }
  const all = readJson('study_tasks', []);
  const idx = all.findIndex((t) => t.id === id);
  if (idx >= 0) all[idx] = { ...all[idx], ...rec };
  else all.unshift({ ...rec, createdAt: now });
  writeJson('study_tasks', all);
  return idx >= 0 ? all[idx] : all[0];
}

export async function deleteStudyTask(id) {
  if (useMongo()) {
    const r = await StudyTaskModel.deleteOne({ id });
    return r.deletedCount > 0;
  }
  const all = readJson('study_tasks', []);
  const next = all.filter((t) => t.id !== id);
  writeJson('study_tasks', next);
  return next.length < all.length;
}

export async function recordQuizAttempt({ noteTitle, score, total }) {
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  const entry = {
    id: crypto.randomUUID(),
    noteTitle: noteTitle || 'Study Quiz',
    score: Number(score),
    total: Number(total),
    percentage,
    createdAt: new Date().toISOString(),
  };
  if (useMongo()) {
    return (await QuizHistoryModel.create(entry)).toObject();
  }
  const all = readJson('quiz_history', []);
  all.unshift(entry);
  writeJson('quiz_history', all.slice(0, 50));
  return entry;
}

export async function listQuizHistory() {
  if (useMongo()) return QuizHistoryModel.find().sort({ createdAt: -1 }).limit(30).lean();
  return readJson('quiz_history', []);
}

// --- User Profile ---
export async function getProfile() {
  if (useMongo()) {
    const doc = await UserProfileModel.findOne({ key: 'default' }).lean();
    if (doc) return doc;
  }
  return readJson('profile', {
    key: 'default',
    name: 'Alex Rivera',
    email: 'alex@noteflow.ai',
    role: 'Software Engineer & Researcher',
    dailyGoalMinutes: 90,
  });
}

export async function updateProfile(patch) {
  const current = await getProfile();
  const next = {
    ...current,
    name: patch.name ?? current.name,
    email: patch.email ?? current.email,
    role: patch.role ?? current.role,
    dailyGoalMinutes: Number(patch.dailyGoalMinutes ?? current.dailyGoalMinutes ?? 90),
    key: 'default',
  };
  if (useMongo()) {
    return UserProfileModel.findOneAndUpdate({ key: 'default' }, { $set: next }, { upsert: true, new: true }).lean();
  }
  writeJson('profile', next);
  return next;
}

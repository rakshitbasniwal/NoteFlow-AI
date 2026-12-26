import express from 'express';
import {
  deleteStudyTask,
  getDbStatus,
  getProfile,
  listChatSessions,
  listQuizHistory,
  listRecentDocuments,
  listResumes,
  listStudyTasks,
  recordQuizAttempt,
  updateProfile,
  upsertStudyTask,
} from '../services/dbService.js';
import { listNotes } from '../services/storageService.js';

const router = express.Router();

router.get('/overview', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const [recentDocs, resumes, chatSessions, tasks, quizHistory, profile] = await Promise.all([
      listRecentDocuments({ search, limit: 25 }),
      listResumes(),
      listChatSessions(),
      listStudyTasks(),
      listQuizHistory(),
      getProfile(),
    ]);
    const notes = listNotes({ search });
    const completedTasks = tasks.filter((t) => t.completed).length;
    const avgQuizScore = quizHistory.length
      ? Math.round(quizHistory.reduce((acc, q) => acc + (q.percentage || 0), 0) / quizHistory.length)
      : null;

    res.json({
      profile,
      db: getDbStatus(),
      stats: {
        documentsProcessed: recentDocs.length + notes.length,
        pdfOperations: recentDocs.filter((d) => d.module === 'pdf-studio').length,
        ocrScans: notes.filter((n) => n.sourceType === 'handwritten').length + recentDocs.filter((d) => d.module === 'ocr').length,
        resumesSaved: resumes.length,
        chatSessions: chatSessions.length,
        studyNotes: notes.length,
        studyTasksCompleted: completedTasks,
        studyTasksTotal: tasks.length,
        avgQuizScore,
      },
      recentFiles: recentDocs.slice(0, 12),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load dashboard overview.' });
  }
});

router.put('/profile', async (req, res) => {
  const profile = await updateProfile(req.body || {});
  res.json({ profile });
});

router.get('/study/tasks', async (_req, res) => {
  res.json({ tasks: await listStudyTasks() });
});

router.post('/study/tasks', async (req, res) => {
  const task = await upsertStudyTask(req.body || {});
  res.status(201).json({ task });
});

router.put('/study/tasks/:id', async (req, res) => {
  const task = await upsertStudyTask({ ...req.body, id: req.params.id });
  res.json({ task });
});

router.delete('/study/tasks/:id', async (req, res) => {
  const ok = await deleteStudyTask(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Task not found' });
  res.json({ deleted: true });
});

router.get('/study/quiz-history', async (_req, res) => {
  res.json({ history: await listQuizHistory() });
});

router.post('/study/quiz-history', async (req, res) => {
  const entry = await recordQuizAttempt(req.body || {});
  res.status(201).json({ entry });
});

export default router;

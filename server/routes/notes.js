import express from 'express';
import {
  listNotes,
  getNoteById,
  createNote,
  updateNote,
  deleteNote,
} from '../services/storageService.js';

const router = express.Router();

router.get('/', (req, res) => {
  const { search = '', tag = '', sourceType = '', pinned } = req.query;
  const notes = listNotes({
    search: String(search),
    tag: String(tag),
    sourceType: String(sourceType),
    pinnedOnly: pinned === 'true',
  });
  res.json({ notes });
});

router.get('/:id', (req, res) => {
  const note = getNoteById(req.params.id);
  if (!note) return res.status(404).json({ error: 'Note not found' });
  res.json({ note });
});

router.post('/', (req, res) => {
  const note = createNote(req.body || {});
  res.status(201).json({ note });
});

router.put('/:id', (req, res) => {
  const note = updateNote(req.params.id, req.body || {});
  if (!note) return res.status(404).json({ error: 'Note not found' });
  res.json({ note });
});

router.delete('/:id', (req, res) => {
  const ok = deleteNote(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Note not found' });
  res.json({ deleted: true });
});

export default router;

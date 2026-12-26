import express from 'express';
import { getRequestAIConfig } from '../services/configService.js';
import {
  summarizeText,
  correctGrammar,
  generateStudyNotes,
  enhanceText,
  generateMindMap,
} from '../services/aiService.js';

const router = express.Router();

router.post('/summarize', async (req, res) => {
  try {
    const { text = '', style = 'concise' } = req.body || {};
    if (!text.trim()) return res.status(400).json({ error: 'Please provide text to summarize.' });
    const result = await summarizeText(text, style, getRequestAIConfig(req));
    res.json(result);
  } catch (err) {
    console.error('[AI Summarize Error]', err);
    res.status(500).json({ error: err.message || 'Summarization failed.' });
  }
});

router.post('/grammar', async (req, res) => {
  try {
    const { text = '' } = req.body || {};
    if (!text.trim()) return res.status(400).json({ error: 'Please provide text to proofread.' });
    const result = await correctGrammar(text, getRequestAIConfig(req));
    res.json(result);
  } catch (err) {
    console.error('[AI Grammar Error]', err);
    res.status(500).json({ error: err.message || 'Grammar correction failed.' });
  }
});

router.post('/study-notes', async (req, res) => {
  try {
    const { text = '', title = 'Study Notes' } = req.body || {};
    if (!text.trim()) return res.status(400).json({ error: 'Please provide note content to generate study notes.' });
    const result = await generateStudyNotes(text, title, getRequestAIConfig(req));
    res.json(result);
  } catch (err) {
    console.error('[AI Study Notes Error]', err);
    res.status(500).json({ error: err.message || 'Study-note generation failed.' });
  }
});

router.post('/enhance', async (req, res) => {
  try {
    const { text = '', mode = 'cleanup_ocr' } = req.body || {};
    if (!text.trim()) return res.status(400).json({ error: 'Please provide text to enhance.' });
    const result = await enhanceText(text, mode, getRequestAIConfig(req));
    res.json(result);
  } catch (err) {
    console.error('[AI Enhance Error]', err);
    res.status(500).json({ error: err.message || 'Text enhancement failed.' });
  }
});

router.post('/mind-map', async (req, res) => {
  try {
    const { text = '', title = 'Study Mind Map' } = req.body || {};
    if (!text.trim()) return res.status(400).json({ error: 'Provide note content to generate a mind map.' });
    const result = await generateMindMap(text, title, getRequestAIConfig(req));
    res.json(result);
  } catch (err) {
    console.error('[AI MindMap Error]', err);
    res.status(500).json({ error: err.message || 'Mind map generation failed.' });
  }
});

export default router;

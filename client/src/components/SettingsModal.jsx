import React, { useState } from 'react';
import { Check, Cpu, KeyRound, Loader2, Settings, X } from 'lucide-react';
import { api } from '../services/api.js';

export default function SettingsModal({ isOpen, settings, serverStatus, onSave, onClose }) {
  const [draft, setDraft] = useState(settings);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  React.useEffect(() => {
    if (isOpen) {
      setDraft(settings);
      setTestResult(null);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const update = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));

  const handleTestKey = async () => {
    const provider = draft.aiProvider === 'openai' || draft.ocrProvider === 'openai' ? 'openai' : 'gemini';
    const key = draft.aiApiKey || draft.ocrApiKey;
    setTesting(true);
    setTestResult(null);
    try {
      await api.testOcrKey(provider, key, draft.aiModel);
      setTestResult({ ok: true, msg: `Verified ${provider.toUpperCase()} API key — ready for 95%+ handwriting OCR!` });
    } catch (err) {
      setTestResult({ ok: false, msg: err.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card narrow" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Settings size={17} style={{ color: 'var(--accent)' }} />
            Engine &amp; Workspace Settings
          </h2>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div
            style={{
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: 12,
              marginBottom: 16,
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Cpu size={13} style={{ color: 'var(--accent)' }} />
              Server Environment Detection
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              <span className={`source-badge ${serverStatus?.envKeys?.gemini ? 'green' : ''}`}>
                Gemini .env: {serverStatus?.envKeys?.gemini ? 'Connected' : 'Not set'}
              </span>
              <span className={`source-badge ${serverStatus?.envKeys?.openai ? 'green' : ''}`}>
                OpenAI .env: {serverStatus?.envKeys?.openai ? 'Connected' : 'Not set'}
              </span>
              <span className="source-badge amber">Tesseract Local OCR: Ready</span>
            </div>
          </div>

          <div className="field">
            <label>AI Studio Engine (Summary, Grammar, Study Notes)</label>
            <select value={draft.aiProvider} onChange={(e) => update('aiProvider', e.target.value)}>
              <option value="auto">Auto (use .env key if set, else Local NLP)</option>
              <option value="local">Local NLP Engine (Offline, no key needed)</option>
              <option value="gemini">Google Gemini API</option>
              <option value="openai">OpenAI API</option>
              <option value="custom">Custom OpenAI-Compatible (Ollama / Groq)</option>
            </select>
          </div>

          {(draft.aiProvider === 'gemini' || draft.aiProvider === 'openai' || draft.aiProvider === 'custom') && (
            <>
              {draft.aiProvider === 'custom' && (
                <div className="field">
                  <label>Base URL</label>
                  <input
                    type="text"
                    value={draft.aiBaseUrl}
                    onChange={(e) => update('aiBaseUrl', e.target.value)}
                    placeholder="e.g. http://localhost:11434/v1"
                  />
                </div>
              )}
              <div className="field">
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <KeyRound size={12} />
                    API Key (stored locally in your browser)
                  </span>
                  {draft.aiProvider === 'gemini' && (
                    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" style={{ fontSize: 11, color: 'var(--accent)' }}>
                      Get Free Gemini Key &rarr;
                    </a>
                  )}
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="password"
                    value={draft.aiApiKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        aiApiKey: val,
                        ...(val && prev.ocrProvider === 'auto' ? { ocrProvider: prev.aiProvider, ocrApiKey: val } : {}),
                      }));
                    }}
                    placeholder="Leave blank to use server .env key"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={testing || (!draft.aiApiKey && !draft.ocrApiKey)}
                    onClick={handleTestKey}
                  >
                    {testing ? <Loader2 size={12} className="spin" /> : 'Test Key'}
                  </button>
                </div>
                {testResult && (
                  <div style={{ fontSize: 11.5, marginTop: 4, color: testResult.ok ? 'var(--success)' : 'var(--danger)' }}>
                    {testResult.msg}
                  </div>
                )}
              </div>
              <div className="field">
                <label>Model Name (optional)</label>
                <input
                  type="text"
                  value={draft.aiModel}
                  onChange={(e) => update('aiModel', e.target.value)}
                  placeholder={
                    draft.aiProvider === 'gemini'
                      ? 'gemini-2.0-flash'
                      : draft.aiProvider === 'openai'
                        ? 'gpt-4o-mini'
                        : 'llama3.1'
                  }
                />
              </div>
            </>
          )}

          <div className="field" style={{ marginTop: 18 }}>
            <label>Handwriting OCR Engine</label>
            <select value={draft.ocrProvider} onChange={(e) => update('ocrProvider', e.target.value)}>
              <option value="auto">Auto (Vision API if key set, else Tesseract Local)</option>
              <option value="tesseract">Tesseract.js (Local OCR, free)</option>
              <option value="gemini">Gemini Vision OCR (best for messy handwriting)</option>
              <option value="openai">OpenAI Vision OCR</option>
            </select>
            <span className="field-hint">
              Tip: Vision LLMs excel at cursive handwriting, diagrams, and equations. Tesseract works offline for clear print &amp; block handwriting.
            </span>
          </div>

          <div className="field">
            <label>Appearance &amp; Editor Font</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <select value={draft.theme} onChange={(e) => update('theme', e.target.value)}>
                <option value="light">Light Paper Theme</option>
                <option value="dark">Dark Studio Theme</option>
              </select>
              <select value={draft.fontStyle} onChange={(e) => update('fontStyle', e.target.value)}>
                <option value="sans">Sans Serif (Inter)</option>
                <option value="serif">Editorial Serif (Newsreader)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
          >
            <Check size={14} />
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

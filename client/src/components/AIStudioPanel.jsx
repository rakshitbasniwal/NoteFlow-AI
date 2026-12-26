import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  Copy,
  FilePlus2,
  GraduationCap,
  Loader2,
  Replace,
  Sparkles,
  SpellCheck,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../services/api.js';
import { computeWordDiff } from '../utils/helpers.js';

const TABS = [
  { id: 'summarize', label: 'Summary', icon: BookOpenCheck },
  { id: 'grammar', label: 'Grammar', icon: SpellCheck },
  { id: 'study', label: 'Study', icon: GraduationCap },
  { id: 'enhance', label: 'Rewrite', icon: Wand2 },
];

const SUMMARY_STYLES = [
  { id: 'concise', label: 'Concise TL;DR' },
  { id: 'bullets', label: 'Bullet Points' },
  { id: 'detailed', label: 'Detailed' },
  { id: 'executive', label: 'Executive' },
];

const ENHANCE_MODES = [
  { id: 'cleanup_ocr', label: 'Clean OCR Text' },
  { id: 'formal', label: 'Formal Tone' },
  { id: 'simple', label: 'Simple Bullets' },
  { id: 'academic', label: 'Academic' },
];

export default function AIStudioPanel({
  collapsed,
  note,
  settings,
  onClose,
  onReplaceNote,
  onInsertBelow,
  onCreateNewNote,
  onSaveStudyData,
  onToast,
}) {
  const [tab, setTab] = useState('summarize');
  const [loading, setLoading] = useState(false);

  const [summaryStyle, setSummaryStyle] = useState('concise');
  const [summaryRes, setSummaryRes] = useState(null);

  const [grammarRes, setGrammarRes] = useState(null);

  const [studyRes, setStudyRes] = useState(null);

  const [enhanceMode, setEnhanceMode] = useState('cleanup_ocr');
  const [enhanceRes, setEnhanceRes] = useState(null);

  const sourceText = note?.content || '';

  const diffTokens = useMemo(() => {
    if (!grammarRes?.correctedText) return [];
    return computeWordDiff(sourceText, grammarRes.correctedText);
  }, [sourceText, grammarRes]);

  const runAction = async () => {
    if (!sourceText.trim()) {
      onToast('Add some text to the note first.', 'error');
      return;
    }
    setLoading(true);
    try {
      if (tab === 'summarize') {
        const res = await api.summarize(sourceText, summaryStyle, settings);
        setSummaryRes(res);
      } else if (tab === 'grammar') {
        const res = await api.correctGrammar(sourceText, settings);
        setGrammarRes(res);
      } else if (tab === 'study') {
        const res = await api.generateStudyNotes(sourceText, note?.title || 'Study Notes', settings);
        setStudyRes(res);
        onSaveStudyData(res);
        onToast('Study Kit generated & saved to this note!', 'success');
      } else if (tab === 'enhance') {
        const res = await api.enhanceText(sourceText, enhanceMode, settings);
        setEnhanceRes(res);
      }
    } catch (err) {
      onToast(err.message || 'AI request failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast('Copied to clipboard', 'success');
    } catch {
      onToast('Copy failed', 'error');
    }
  };

  const activeResultText =
    tab === 'summarize'
      ? summaryRes?.summary
      : tab === 'grammar'
        ? grammarRes?.correctedText
        : tab === 'study'
          ? studyRes?.markdown
          : enhanceRes?.text;

  const activeEngine =
    tab === 'summarize'
      ? summaryRes?.engine
      : tab === 'grammar'
        ? grammarRes?.engine
        : tab === 'study'
          ? studyRes?.engine
          : enhanceRes?.engine;

  return (
    <aside className={`ai-panel ${collapsed ? 'collapsed' : ''}`}>
      <div className="ai-panel-header">
        <div className="ai-title">
          <Sparkles size={16} style={{ color: 'var(--accent)' }} />
          AI Studio
        </div>
        <button className="btn-icon" onClick={onClose} title="Close AI Studio">
          <X size={16} />
        </button>
      </div>

      <div className="ai-tabs" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              className={`ai-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="ai-panel-body">
        {tab === 'summarize' && (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Condense the active note into crisp, scannable takeaways.
            </div>
            <div className="option-grid">
              {SUMMARY_STYLES.map((s) => (
                <button
                  key={s.id}
                  className={`option-pill ${summaryStyle === s.id ? 'active' : ''}`}
                  onClick={() => setSummaryStyle(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button className="btn btn-primary" onClick={runAction} disabled={loading || !note}>
              {loading ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              {loading ? 'Summarizing...' : 'Generate Summary'}
            </button>
          </>
        )}

        {tab === 'grammar' && (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Fix spelling, punctuation, capitalization, and OCR typos with an inline diff preview.
            </div>
            <button className="btn btn-primary" onClick={runAction} disabled={loading || !note}>
              {loading ? <Loader2 size={14} className="spin" /> : <SpellCheck size={14} />}
              {loading ? 'Proofreading...' : 'Check Grammar & OCR'}
            </button>
          </>
        )}

        {tab === 'study' && (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Build structured study notes, key definitions, flip flashcards, and a practice quiz.
            </div>
            <button className="btn btn-primary" onClick={runAction} disabled={loading || !note}>
              {loading ? <Loader2 size={14} className="spin" /> : <GraduationCap size={14} />}
              {loading ? 'Building Study Kit...' : 'Generate Study Notes & Quiz'}
            </button>
          </>
        )}

        {tab === 'enhance' && (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Polish formatting, fix broken OCR wraps, or change the writing tone.
            </div>
            <div className="option-grid">
              {ENHANCE_MODES.map((m) => (
                <button
                  key={m.id}
                  className={`option-pill ${enhanceMode === m.id ? 'active' : ''}`}
                  onClick={() => setEnhanceMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button className="btn btn-primary" onClick={runAction} disabled={loading || !note}>
              {loading ? <Loader2 size={14} className="spin" /> : <Wand2 size={14} />}
              {loading ? 'Rewriting...' : 'Enhance Note'}
            </button>
          </>
        )}

        {/* Grammar Diff Output */}
        {tab === 'grammar' && grammarRes && (
          <div className="ai-result-card">
            <div className="ai-result-header">
              <span className="source-badge green">
                <Check size={11} />
                {grammarRes.stats?.changesCount || 0} fix{grammarRes.stats?.changesCount === 1 ? '' : 'es'} found
              </span>
              <span>{grammarRes.engine}</span>
            </div>

            <div className="diff-box">
              {diffTokens.map((tok, i) => {
                if (tok.type === 'removed') {
                  return (
                    <span key={i} className="diff-removed">
                      {tok.value}
                    </span>
                  );
                }
                if (tok.type === 'added') {
                  return (
                    <span key={i} className="diff-added">
                      {tok.value}
                    </span>
                  );
                }
                return <React.Fragment key={i}>{tok.value}</React.Fragment>;
              })}
            </div>

            {(grammarRes.changes || []).length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 165, overflowY: 'auto' }}>
                {grammarRes.changes.map((c, idx) => (
                  <div key={idx} className="change-item">
                    <div className="change-item-arrow">
                      <span className="diff-removed">{c.original}</span>
                      <ArrowRight size={11} style={{ color: 'var(--text-muted)' }} />
                      <span className="diff-added">{c.corrected}</span>
                    </div>
                    <div className="change-reason">{c.reason}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="ai-actions-row">
              <button
                className="btn btn-sm btn-primary"
                onClick={() => onReplaceNote(grammarRes.correctedText, 'Applied Grammar Fix')}
              >
                <Check size={12} />
                Apply All
              </button>
              <button className="btn btn-sm btn-secondary" onClick={() => copyText(grammarRes.correctedText)}>
                <Copy size={12} />
                Copy
              </button>
            </div>
          </div>
        )}

        {/* Generic Result Card for Summary / Study / Enhance */}
        {tab !== 'grammar' && activeResultText && (
          <div className="ai-result-card">
            <div className="ai-result-header">
              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Output</span>
              <span>{activeEngine}</span>
            </div>

            {tab === 'study' && studyRes && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className="source-badge">{studyRes.keyConcepts?.length || 0} concepts</span>
                <span className="source-badge green">{studyRes.flashcards?.length || 0} flashcards</span>
                <span className="source-badge amber">{studyRes.quiz?.length || 0} quiz Qs</span>
              </div>
            )}

            <div className="ai-result-text">{activeResultText}</div>

            <div className="ai-actions-row">
              <button
                className="btn btn-sm btn-primary"
                onClick={() => onInsertBelow(activeResultText, tab === 'summarize' ? 'AI Summary' : tab === 'study' ? 'Study Notes' : 'Enhanced Version')}
              >
                <FilePlus2 size={12} />
                Insert Below
              </button>
              <button
                className="btn btn-sm btn-secondary"
                onClick={() => onReplaceNote(activeResultText, `Replaced with ${tab}`)}
              >
                <Replace size={12} />
                Replace
              </button>
              <button
                className="btn btn-sm btn-secondary"
                onClick={() =>
                  onCreateNewNote(
                    `${tab === 'summarize' ? 'Summary' : tab === 'study' ? 'Study Guide' : 'Polished'} — ${note?.title || 'Note'}`,
                    activeResultText,
                    tab === 'study' ? studyRes : null
                  )
                }
              >
                New Note
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => copyText(activeResultText)}>
                <Copy size={12} />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

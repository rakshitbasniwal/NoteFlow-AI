import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpenCheck,
  Database,
  FileText,
  Languages,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../services/api.js';

const LANGUAGES = [
  'Hindi', 'Spanish', 'French', 'German', 'Arabic', 'Chinese (Simplified)',
  'Japanese', 'Portuguese', 'Russian', 'Bengali', 'Tamil', 'Marathi', 'English',
];

export default function AiAssistantView({ settings, onToast, onActivityChanged }) {
  const [tab, setTab] = useState('chat'); // 'chat' | 'summarize' | 'translate' | 'compare' | 'extract'

  // Chat state
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [question, setQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const chatInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  // Summarizer
  const [sumText, setSumText] = useState('');
  const [sumStyle, setSumStyle] = useState('executive');
  const [sumResult, setSumResult] = useState(null);
  const [sumLoading, setSumLoading] = useState(false);

  // Translator
  const [transText, setTransText] = useState('');
  const [transLang, setTransLang] = useState('Hindi');
  const [transResult, setTransResult] = useState(null);
  const [transLoading, setTransLoading] = useState(false);

  // Compare
  const [compFileA, setCompFileA] = useState(null);
  const [compFileB, setCompFileB] = useState(null);
  const [compTextA, setCompTextA] = useState('');
  const [compTextB, setCompTextB] = useState('');
  const [compResult, setCompResult] = useState(null);
  const [compLoading, setCompLoading] = useState(false);

  // Extract
  const [extFile, setExtFile] = useState(null);
  const [extText, setExtText] = useState('');
  const [extResult, setExtResult] = useState(null);
  const [extLoading, setExtLoading] = useState(false);

  const loadSessions = async () => {
    try {
      const { sessions: list } = await api.listChatSessions();
      setSessions(list || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages?.length]);

  const handleUploadForChat = async (file) => {
    if (!file) return;
    setUploadingDoc(true);
    try {
      const { session } = await api.uploadChatDoc({ file });
      setActiveSession(session);
      await loadSessions();
      onToast(`Indexed "${file.name}" for AI Chat!`, 'success');
      onActivityChanged?.();
    } catch (err) {
      onToast(err.message || 'Upload failed', 'error');
    } finally {
      setUploadingDoc(false);
    }
  };

  const openSession = async (id) => {
    try {
      const { session } = await api.getChatSession(id);
      setActiveSession(session);
    } catch {
      onToast('Could not load chat session', 'error');
    }
  };

  const sendQuestion = async () => {
    if (!activeSession || !question.trim()) return;
    const q = question.trim();
    setQuestion('');
    setChatLoading(true);
    try {
      const { session } = await api.sendChatQuestion(activeSession.id, q, settings);
      setActiveSession(session);
    } catch (err) {
      onToast(err.message || 'Chat failed', 'error');
    } finally {
      setChatLoading(false);
    }
  };

  const runSummarize = async () => {
    if (!sumText.trim()) return;
    setSumLoading(true);
    try {
      setSumResult(await api.summarize(sumText, sumStyle, settings));
    } catch (err) {
      onToast(err.message || 'Summarize failed', 'error');
    } finally {
      setSumLoading(false);
    }
  };

  const runTranslate = async () => {
    if (!transText.trim()) return;
    setTransLoading(true);
    try {
      const res = await api.translateText(transText, transLang, settings);
      setTransResult(res);
      if (res.requiresCloudKey) onToast(res.error, 'error');
    } catch (err) {
      onToast(err.message || 'Translation failed', 'error');
    } finally {
      setTransLoading(false);
    }
  };

  const runCompare = async () => {
    setCompLoading(true);
    try {
      const fd = new FormData();
      if (compFileA) fd.append('fileA', compFileA);
      else fd.append('textA', compTextA);
      if (compFileB) fd.append('fileB', compFileB);
      else fd.append('textB', compTextB);
      setCompResult(await api.compareDocs(fd));
      onActivityChanged?.();
    } catch (err) {
      onToast(err.message || 'Comparison failed', 'error');
    } finally {
      setCompLoading(false);
    }
  };

  const runExtract = async () => {
    setExtLoading(true);
    try {
      setExtResult(await api.extractDocInfo({ file: extFile, text: extText }, settings));
    } catch (err) {
      onToast(err.message || 'Extraction failed', 'error');
    } finally {
      setExtLoading(false);
    }
  };

  return (
    <div className="module-container">
      <div className="module-header">
        <div>
          <h1>
            <MessageSquareText size={24} style={{ color: '#8b5cf6' }} />
            AI Document Assistant
          </h1>
          <p>Chat with PDFs using source citations, summarize, translate, compare versions, and extract structured entities.</p>
        </div>
        <div className="segmented">
          <button className={`seg-btn ${tab === 'chat' ? 'active' : ''}`} onClick={() => setTab('chat')}>
            <MessageSquareText size={13} /> Chat PDF
          </button>
          <button className={`seg-btn ${tab === 'summarize' ? 'active' : ''}`} onClick={() => setTab('summarize')}>
            <BookOpenCheck size={13} /> Summarize
          </button>
          <button className={`seg-btn ${tab === 'translate' ? 'active' : ''}`} onClick={() => setTab('translate')}>
            <Languages size={13} /> Translate
          </button>
          <button className={`seg-btn ${tab === 'compare' ? 'active' : ''}`} onClick={() => setTab('compare')}>
            <ArrowLeftRight size={13} /> Compare
          </button>
          <button className={`seg-btn ${tab === 'extract' ? 'active' : ''}`} onClick={() => setTab('extract')}>
            <Database size={13} /> Extract
          </button>
        </div>
      </div>

      {/* CHAT WITH PDF */}
      {tab === 'chat' && (
        <div className="assistant-shell">
          <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', overflow: 'hidden' }}>
            <input
              ref={chatInputRef}
              type="file"
              hidden
              accept=".pdf,.docx,.txt,.md"
              onChange={(e) => {
                handleUploadForChat(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              className="btn btn-primary"
              disabled={uploadingDoc}
              onClick={() => chatInputRef.current?.click()}
            >
              {uploadingDoc ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
              {uploadingDoc ? 'Indexing...' : 'Upload PDF / DOCX'}
            </button>

            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginTop: 6 }}>
              Indexed Documents ({sessions.length})
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {sessions.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '16px 4px', textAlign: 'center' }}>
                  Upload a PDF, Word, or text file to start chatting with source citations.
                </div>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`note-item ${activeSession?.id === s.id ? 'active' : ''}`}
                    onClick={() => openSession(s.id)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="note-item-top">
                      <span className="note-item-title" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <FileText size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                        {s.documentTitle}
                      </span>
                      <button
                        className="btn-icon btn-danger-ghost"
                        style={{ padding: 2 }}
                        onClick={async (e) => {
                          e.stopPropagation();
                          await api.deleteChatSession(s.id);
                          if (activeSession?.id === s.id) setActiveSession(null);
                          loadSessions();
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {s.pageCount} page(s) &bull; {s.documentType?.toUpperCase()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="chat-box">
            {!activeSession ? (
              <div className="empty-state">
                <div className="empty-icon">
                  <MessageSquareText size={26} />
                </div>
                <h3 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>Chat with Any Document</h3>
                <p style={{ maxWidth: 390, fontSize: 13 }}>
                  Upload a PDF, DOCX, or TXT file. NoteFlow indexes it into searchable page-tagged chunks and answers questions with inline source citations.
                </p>
                <button className="btn btn-primary" onClick={() => chatInputRef.current?.click()}>
                  <Upload size={14} /> Upload Your First Document
                </button>
              </div>
            ) : (
              <>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{activeSession.documentTitle}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {activeSession.pageCount} page(s) indexed &bull; Grounded RAG citations enabled
                    </div>
                  </div>
                </div>
                <div className="chat-messages">
                  {(activeSession.messages || []).map((m, i) => (
                    <div key={i} className={`chat-msg ${m.role}`}>
                      <div>{m.content}</div>
                      {m.sources?.length > 0 && (
                        <div style={{ marginTop: 8 }}>
                          <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>
                            Source References
                          </div>
                          {m.sources.map((src, si) => (
                            <div key={si} className="citation-card">
                              <strong>[Source #{src.chunkIndex} &bull; Page {src.page}]</strong> {src.excerpt}
                            </div>
                          ))}
                        </div>
                      )}
                      {m.engine && (
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                          {m.engine}
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
                <div className="chat-input-bar">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendQuestion()}
                    placeholder="Ask anything about this document..."
                    style={{
                      flex: 1,
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                      borderRadius: 9,
                      padding: '9px 12px',
                      outline: 'none',
                    }}
                  />
                  <button className="btn btn-primary" disabled={chatLoading || !question.trim()} onClick={sendQuestion}>
                    {chatLoading ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
                    Ask
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* AI SUMMARIZER */}
      {tab === 'summarize' && (
        <div className="two-col-grid">
          <div className="panel-card">
            <div className="field">
              <label>Source Document Text</label>
              <textarea className="ocr-output-box" style={{ minHeight: 290 }} value={sumText} onChange={(e) => setSumText(e.target.value)} placeholder="Paste any article, report, or document text..." />
            </div>
            <div className="option-grid" style={{ marginBottom: 12 }}>
              {[
                { id: 'concise', label: 'Concise TL;DR' },
                { id: 'bullets', label: 'Bullet Points' },
                { id: 'executive', label: 'Executive Summary' },
                { id: 'detailed', label: 'Detailed' },
              ].map((s) => (
                <button key={s.id} className={`option-pill ${sumStyle === s.id ? 'active' : ''}`} onClick={() => setSumStyle(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} disabled={sumLoading} onClick={runSummarize}>
              {sumLoading ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              Summarize Document
            </button>
          </div>
          <div className="panel-card">
            <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Summary Output</h3>
            {sumResult ? (
              <>
                <span className="source-badge" style={{ marginBottom: 10 }}>{sumResult.engine}</span>
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: 13.5, marginTop: 10 }}>{sumResult.summary}</div>
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Run the summarizer to view structured takeaways.</div>
            )}
          </div>
        </div>
      )}

      {/* DOCUMENT TRANSLATOR */}
      {tab === 'translate' && (
        <div className="two-col-grid">
          <div className="panel-card">
            <div className="field">
              <label>Target Language</label>
              <select value={transLang} onChange={(e) => setTransLang(e.target.value)}>
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Source Text</label>
              <textarea className="ocr-output-box" style={{ minHeight: 260 }} value={transText} onChange={(e) => setTransText(e.target.value)} placeholder="Paste text to translate..." />
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} disabled={transLoading} onClick={runTranslate}>
              {transLoading ? <Loader2 size={14} className="spin" /> : <Languages size={14} />}
              Translate to {transLang}
            </button>
          </div>
          <div className="panel-card">
            <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Translation ({transLang})</h3>
            {transResult?.requiresCloudKey ? (
              <div style={{ padding: 14, borderRadius: 10, background: 'var(--warning-soft)', color: 'var(--warning)', fontSize: 13 }}>
                {transResult.error}
              </div>
            ) : transResult?.translatedText ? (
              <>
                <span className="source-badge green">{transResult.engine}</span>
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: 13.5, marginTop: 12 }}>
                  {transResult.translatedText}
                </div>
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.6 }}>
                Supports instant free translation via <strong>MyMemory</strong> across 13 languages, or connect Gemini / OpenAI / Ollama in Settings for high-accuracy full-document neural translation.
              </div>
            )}
          </div>
        </div>
      )}

      {/* DOCUMENT COMPARISON */}
      {tab === 'compare' && (
        <div>
          <div className="two-col-grid" style={{ gap: 16, marginBottom: 14 }}>
            <div className="panel-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong>Document A (Original)</strong>
                <input type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => setCompFileA(e.target.files?.[0] || null)} style={{ fontSize: 11.5 }} />
              </div>
              <textarea className="ocr-output-box" style={{ minHeight: 160 }} value={compTextA} onChange={(e) => setCompTextA(e.target.value)} placeholder="...or paste Document A text" />
            </div>
            <div className="panel-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong>Document B (Revised)</strong>
                <input type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => setCompFileB(e.target.files?.[0] || null)} style={{ fontSize: 11.5 }} />
              </div>
              <textarea className="ocr-output-box" style={{ minHeight: 160 }} value={compTextB} onChange={(e) => setCompTextB(e.target.value)} placeholder="...or paste Document B text" />
            </div>
          </div>
          <button className="btn btn-primary" disabled={compLoading} onClick={runCompare} style={{ marginBottom: 16 }}>
            {compLoading ? <Loader2 size={14} className="spin" /> : <ArrowLeftRight size={14} />}
            Compare Documents
          </button>

          {compResult && (
            <div className="panel-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
                <span className="source-badge" style={{ fontSize: 13 }}>Similarity: {compResult.similarity}%</span>
                <span className="source-badge green">+{compResult.stats.addedCount} added lines</span>
                <span className="source-badge amber">-{compResult.stats.removedCount} removed lines</span>
                <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{compResult.summary}</span>
              </div>
              <div className="two-col-grid" style={{ gap: 14 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--danger)', marginBottom: 6 }}>Only in {compResult.titleA}</div>
                  <div className="diff-box">
                    {compResult.onlyInA.length ? compResult.onlyInA.map((l, i) => <div key={i} className="diff-removed" style={{ display: 'block', marginBottom: 4 }}>{l}</div>) : 'No removals.'}
                  </div>
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--success)', marginBottom: 6 }}>Only in {compResult.titleB}</div>
                  <div className="diff-box">
                    {compResult.onlyInB.length ? compResult.onlyInB.map((l, i) => <div key={i} className="diff-added" style={{ display: 'block', marginBottom: 4 }}>{l}</div>) : 'No additions.'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* INFORMATION EXTRACTION */}
      {tab === 'extract' && (
        <div className="two-col-grid">
          <div className="panel-card">
            <div className="field">
              <label>Upload File (PDF/DOCX/TXT) or Paste Text</label>
              <input type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => setExtFile(e.target.files?.[0] || null)} />
            </div>
            <div className="field">
              <textarea className="ocr-output-box" style={{ minHeight: 240 }} value={extText} onChange={(e) => setExtText(e.target.value)} placeholder="Paste contracts, emails, reports, or resumes to extract emails, dates, phone numbers, amounts, entities, and action items..." />
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} disabled={extLoading} onClick={runExtract}>
              {extLoading ? <Loader2 size={14} className="spin" /> : <Database size={14} />}
              Extract Structured Information
            </button>
          </div>
          <div className="panel-card">
            <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Extracted Fields</h3>
            {!extResult ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Results will appear grouped by entity type.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {[
                  { label: 'Emails', items: extResult.emails },
                  { label: 'Phone Numbers', items: extResult.phones },
                  { label: 'Dates', items: extResult.dates },
                  { label: 'Amounts & Percentages', items: extResult.amounts },
                  { label: 'URLs', items: extResult.urls },
                  { label: 'Key Entities / Organizations', items: extResult.entities },
                ].map((group) => (
                  <div key={group.label}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{group.label} ({group.items.length})</div>
                    <div className="feature-chips">
                      {group.items.length ? group.items.map((it) => <span key={it} className="feature-chip">{it}</span>) : <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>None detected</span>}
                    </div>
                  </div>
                ))}
                {extResult.actionItems?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Action Items &amp; Deadlines</div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>
                      {extResult.actionItems.map((a, i) => <li key={i}>{a}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

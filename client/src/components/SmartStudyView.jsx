import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  GitFork,
  GraduationCap,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Sidebar from './Sidebar.jsx';
import HeaderBar from './HeaderBar.jsx';
import RichEditor from './RichEditor.jsx';
import StudyKitView from './StudyKitView.jsx';
import AIStudioPanel from './AIStudioPanel.jsx';
import { api } from '../services/api.js';
import { textToHtml } from '../utils/helpers.js';

function MindMapCanvas({ mapData, onGenerate, generating }) {
  if (!mapData) {
    return (
      <div className="empty-state">
        <div className="empty-icon"><GitFork size={26} /></div>
        <h3 style={{ margin: '0 0 8px', color: 'var(--text-primary)' }}>No Mind Map Yet</h3>
        <p style={{ maxWidth: 420, fontSize: 13 }}>
          Convert the active note into a hierarchical visual mind map showing core concepts and connected sub-ideas.
        </p>
        <button className="btn btn-primary" disabled={generating} onClick={onGenerate}>
          {generating ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
          {generating ? 'Building Mind Map...' : 'Generate Mind Map'}
        </button>
      </div>
    );
  }

  const branches = mapData.branches || [];
  const rowH = 110;
  const height = Math.max(420, branches.length * rowH + 80);
  const centerY = height / 2;

  return (
    <div style={{ padding: 20, width: '100%', overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span className="source-badge">{mapData.engine || 'Mind Map'}</span>
        <button className="btn btn-sm btn-soft" disabled={generating} onClick={onGenerate}>
          <Sparkles size={13} /> Regenerate
        </button>
      </div>
      <div className="mindmap-stage">
        <svg width="920" height={height} viewBox={`0 0 920 ${height}`}>
          {/* Root Node */}
          <rect x="24" y={centerY - 30} width="200" height="60" rx="14" fill="#4F46E5" />
          <text x="124" y={centerY + 5} textAnchor="middle" fill="#FFFFFF" fontSize="13.5" fontWeight="700">
            {(mapData.root || 'Topic').slice(0, 26)}
          </text>

          {/* Branches */}
          {branches.map((br, i) => {
            const by = 60 + i * ((height - 120) / Math.max(1, branches.length - 1 || 1));
            const branchColor = br.color || '#4F46E5';
            const children = br.children || [];
            return (
              <g key={i}>
                <path
                  d={`M 224 ${centerY} C 280 ${centerY}, 260 ${by}, 320 ${by}`}
                  stroke={branchColor}
                  strokeWidth="2.5"
                  fill="none"
                  opacity="0.7"
                />
                <rect x="320" y={by - 20} width="195" height="40" rx="10" fill={branchColor} />
                <text x="417" y={by + 5} textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="600">
                  {(br.label || '').slice(0, 24)}
                </text>

                {children.slice(0, 3).map((ch, ci) => {
                  const spread = (children.length - 1) * 32;
                  const cy = by - spread / 2 + ci * 32;
                  return (
                    <g key={ci}>
                      <path
                        d={`M 515 ${by} C 555 ${by}, 555 ${cy}, 590 ${cy}`}
                        stroke={branchColor}
                        strokeWidth="1.5"
                        fill="none"
                        opacity="0.55"
                      />
                      <rect x="590" y={cy - 13} width="305" height="26" rx="7" fill="var(--bg-subtle)" stroke={branchColor} strokeWidth="1" />
                      <text x="602" y={cy + 4} fill="var(--text-primary)" fontSize="11.2">
                        {(ch.label || ch.detail || '').slice(0, 44)}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function StudyPlannerPanel({ tasks, quizHistory, onSaveTask, onToggleTask, onDeleteTask }) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [durationMin, setDurationMin] = useState(45);
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));

  const completed = tasks.filter((t) => t.completed).length;
  const pct = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  const avgQuiz = quizHistory.length
    ? Math.round(quizHistory.reduce((a, q) => a + (q.percentage || 0), 0) / quizHistory.length)
    : null;

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSaveTask({ title: title.trim(), subject: subject.trim() || 'General', durationMin: Number(durationMin), dueDate });
    setTitle('');
    setSubject('');
  };

  return (
    <div style={{ padding: '22px 28px', overflowY: 'auto', flex: 1 }}>
      {/* Progress Overview */}
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="kpi-card">
          <div>
            <div className="kpi-value">{pct}%</div>
            <div className="kpi-label">Study Plan Completion ({completed}/{tasks.length})</div>
          </div>
          <div className="kpi-icon" style={{ background: 'rgba(16,185,129,0.12)', color: '#059669' }}>
            <CheckCircle2 size={20} />
          </div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-value">{avgQuiz !== null ? `${avgQuiz}%` : '—'}</div>
            <div className="kpi-label">Average Quiz Score ({quizHistory.length} tries)</div>
          </div>
          <div className="kpi-icon" style={{ background: 'rgba(79,70,229,0.12)', color: '#4f46e5' }}>
            <GraduationCap size={20} />
          </div>
        </div>
        <div className="kpi-card">
          <div>
            <div className="kpi-value">{tasks.filter((t) => !t.completed).reduce((a, t) => a + (t.durationMin || 0), 0)}m</div>
            <div className="kpi-label">Remaining Study Time</div>
          </div>
          <div className="kpi-icon" style={{ background: 'rgba(245,158,11,0.12)', color: '#d97706' }}>
            <Calendar size={20} />
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 18 }}>
        <div className="panel-card">
          <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Study Planner Tasks</h3>
          <form onSubmit={submit} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Revise Backpropagation & Flashcards"
              style={{ flex: 2, minWidth: 180, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}
            />
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              style={{ flex: 1, minWidth: 90, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}
            />
            <input
              type="number"
              min="10"
              max="240"
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
              title="Minutes"
              style={{ width: 68, padding: '8px 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}
            />
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Add</button>
          </form>

          {tasks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)', fontSize: 13 }}>
              Add your first study task above to track revision progress.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {tasks.map((t) => (
                <div
                  key={t.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    opacity: t.completed ? 0.65 : 1,
                  }}
                >
                  <input type="checkbox" checked={Boolean(t.completed)} onChange={() => onToggleTask(t)} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, textDecoration: t.completed ? 'line-through' : 'none' }}>{t.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {t.subject} &bull; {t.dueDate} &bull; {t.durationMin} min
                    </div>
                  </div>
                  <button className="btn-icon btn-danger-ghost" onClick={() => onDeleteTask(t.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel-card">
          <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Recent Quiz Results</h3>
          {quizHistory.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '20px 0' }}>
              Complete a Practice Quiz in any note&apos;s Study Kit tab to log scores here.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {quizHistory.map((q) => (
                <div key={q.id} style={{ padding: '10px 12px', borderRadius: 9, background: 'var(--bg-subtle)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{q.noteTitle}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{q.score}/{q.total} correct</div>
                  </div>
                  <span className={`source-badge ${q.percentage >= 70 ? 'green' : 'amber'}`}>{q.percentage}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SmartStudyView({
  notes,
  activeNote,
  activeId,
  settings,
  saveStatus,
  exporting,
  onSelectNote,
  onCreateNote,
  onDeleteNote,
  onTogglePin,
  onUpdateActiveNote,
  onExport,
  onOpenScanner,
  onTriggerImport,
  onOpenSettings,
  onOpenHistory,
  onToggleTheme,
  onToggleFontStyle,
  engineLabel,
  isLocalEngine,
  onToast,
  onActivityChanged,
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [mode, setMode] = useState('edit'); // 'edit' | 'study' | 'mindmap' | 'planner'
  const [generatingStudy, setGeneratingStudy] = useState(false);
  const [mindMap, setMindMap] = useState(null);
  const [generatingMap, setGeneratingMap] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [quizHistory, setQuizHistory] = useState([]);

  const loadStudyMeta = async () => {
    try {
      const [tRes, qRes] = await Promise.all([api.listStudyTasks(), api.listQuizHistory()]);
      setTasks(tRes.tasks || []);
      setQuizHistory(qRes.history || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadStudyMeta();
  }, []);

  useEffect(() => {
    setMindMap(activeNote?.mindMap || null);
  }, [activeNote?.id]);

  const filtered = notes.filter((n) => {
    if (filter === 'pinned' && !n.pinned) return false;
    if (filter === 'handwritten' && n.sourceType !== 'handwritten') return false;
    if (filter === 'docs' && n.sourceType !== 'pdf' && n.sourceType !== 'docx') return false;
    if (filter === 'study' && !n.studyData) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (n.title || '').toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q);
  });

  const handleGenerateStudy = async () => {
    if (!activeNote?.content?.trim()) return onToast('Add note content first.', 'error');
    setGeneratingStudy(true);
    try {
      const study = await api.generateStudyNotes(activeNote.content, activeNote.title, settings);
      onUpdateActiveNote({ studyData: study }, true);
      setMode('study');
      onToast('Study Kit generated!', 'success');
    } catch (err) {
      onToast(err.message || 'Study Kit failed', 'error');
    } finally {
      setGeneratingStudy(false);
    }
  };

  const handleGenerateMindMap = async () => {
    if (!activeNote?.content?.trim()) return onToast('Add note content first.', 'error');
    setGeneratingMap(true);
    try {
      const map = await api.generateMindMap(activeNote.content, activeNote.title, settings);
      setMindMap(map);
      onUpdateActiveNote({ mindMap: map }, true);
      onToast('Mind map generated!', 'success');
    } catch (err) {
      onToast(err.message || 'Mind map failed', 'error');
    } finally {
      setGeneratingMap(false);
    }
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, height: '100%', overflow: 'hidden' }}>
      <Sidebar
        collapsed={sidebarCollapsed}
        notes={filtered}
        activeId={activeId}
        search={search}
        filter={filter}
        onSearchChange={setSearch}
        onFilterChange={setFilter}
        onSelectNote={(id) => {
          onSelectNote(id);
          if (mode === 'planner') setMode('edit');
        }}
        onCreateNote={() => onCreateNote()}
        onOpenScanner={onOpenScanner}
        onTriggerImport={onTriggerImport}
        onTogglePin={onTogglePin}
        onDeleteNote={onDeleteNote}
        onOpenSettings={onOpenSettings}
        theme={settings.theme}
        onToggleTheme={onToggleTheme}
        engineLabel={engineLabel}
        isLocalEngine={isLocalEngine}
      />

      <div className="main-area" style={{ flex: 1 }}>
        <HeaderBar
          note={activeNote}
          sidebarCollapsed={sidebarCollapsed}
          aiOpen={aiOpen}
          viewMode={mode === 'study' ? 'study' : 'edit'}
          saveStatus={saveStatus}
          onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
          onToggleAI={() => setAiOpen((v) => !v)}
          onTitleChange={(title) => onUpdateActiveNote({ title })}
          onViewModeChange={(m) => setMode(m)}
          onExport={onExport}
          exporting={exporting}
        />

        {/* Extra Study Workspace Sub-Tabs */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 16px',
            background: 'var(--bg-subtle)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {[
            { id: 'edit', label: 'Revision Notes Editor' },
            { id: 'study', label: 'Flashcards & Quizzes' },
            { id: 'mindmap', label: 'Mind Map' },
            { id: 'planner', label: 'Study Planner & Progress' },
          ].map((t) => (
            <button
              key={t.id}
              className={`filter-pill ${mode === t.id ? 'active' : ''}`}
              onClick={() => setMode(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="workspace-body">
          {mode === 'planner' ? (
            <StudyPlannerPanel
              tasks={tasks}
              quizHistory={quizHistory}
              onSaveTask={async (task) => {
                await api.saveStudyTask(task);
                await loadStudyMeta();
                onActivityChanged?.();
                onToast('Task added to planner', 'success');
              }}
              onToggleTask={async (t) => {
                await api.saveStudyTask({ ...t, completed: !t.completed });
                await loadStudyMeta();
                onActivityChanged?.();
              }}
              onDeleteTask={async (id) => {
                await api.deleteStudyTask(id);
                await loadStudyMeta();
              }}
            />
          ) : mode === 'mindmap' ? (
            <MindMapCanvas mapData={mindMap} generating={generatingMap} onGenerate={handleGenerateMindMap} />
          ) : mode === 'study' ? (
            <StudyKitView
              note={activeNote}
              generating={generatingStudy}
              onGenerateStudyKit={handleGenerateStudy}
              onInsertMarkdown={(md) => {
                const mergedText = `${activeNote.content || ''}\n\n## Study Guide\n${md}`;
                const mergedHtml = `${activeNote.html || ''}\n<h2>Study Guide</h2>\n${textToHtml(md)}`;
                onUpdateActiveNote({ content: mergedText, html: mergedHtml }, true, 'Added Study Guide');
                setMode('edit');
              }}
            />
          ) : (
            <RichEditor
              note={activeNote}
              fontStyle={settings.fontStyle}
              onToggleFontStyle={onToggleFontStyle || (() => {})}
              onChangeContent={({ html, content }) => onUpdateActiveNote({ html, content })}
              onAddTag={(tag) => {
                const existing = activeNote.tags || [];
                if (!existing.includes(tag)) onUpdateActiveNote({ tags: [...existing, tag] }, true);
              }}
              onRemoveTag={(tag) =>
                onUpdateActiveNote({ tags: (activeNote.tags || []).filter((t) => t !== tag) }, true)
              }
              onSaveSnapshot={() => {
                onUpdateActiveNote({ content: activeNote.content, html: activeNote.html }, true, 'Manual Snapshot');
                onToast('Snapshot saved', 'success');
              }}
              onOpenHistory={onOpenHistory}
              onOpenScanner={onOpenScanner}
            />
          )}

          <AIStudioPanel
            collapsed={!aiOpen}
            note={activeNote}
            settings={settings}
            onClose={() => setAiOpen(false)}
            onReplaceNote={(txt, lbl) => onUpdateActiveNote({ content: txt, html: textToHtml(txt) }, true, lbl)}
            onInsertBelow={(extra, heading) =>
              onUpdateActiveNote(
                {
                  content: `${activeNote.content || ''}\n\n## ${heading}\n${extra}`,
                  html: `${activeNote.html || ''}\n<h2>${heading}</h2>\n${textToHtml(extra)}`,
                },
                true,
                heading
              )
            }
            onCreateNewNote={(title, content, studyData) => onCreateNote({ title, content, studyData })}
            onSaveStudyData={(studyData) => onUpdateActiveNote({ studyData }, true)}
            onToast={onToast}
          />
        </div>
      </div>
    </div>
  );
}

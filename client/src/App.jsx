import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Database,
  FileCheck2,
  FileStack,
  GraduationCap,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  PanelLeft,
  ScanLine,
  Search,
  Settings,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import DashboardView from './components/DashboardView.jsx';
import PdfStudioView from './components/PdfStudioView.jsx';
import ResumeIntelligenceView from './components/ResumeIntelligenceView.jsx';
import HandwritingOcrView from './components/HandwritingOcrView.jsx';
import AiAssistantView from './components/AiAssistantView.jsx';
import SmartStudyView from './components/SmartStudyView.jsx';
import HandwritingScannerModal from './components/HandwritingScannerModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import VersionHistoryModal from './components/VersionHistoryModal.jsx';
import ProfileModal from './components/ProfileModal.jsx';
import { api, loadSettings, saveSettings } from './services/api.js';
import { textToHtml } from './utils/helpers.js';
import { loadPdfDocument, renderPdfPageToDataUrl } from './utils/pdfClient.js';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: '#4f46e5' },
  { id: 'pdf-studio', label: 'PDF Studio', icon: FileStack, color: '#ef4444' },
  { id: 'resume', label: 'Resume Intelligence', icon: FileCheck2, color: '#4f46e5' },
  { id: 'ocr', label: 'Handwriting OCR', icon: ScanLine, color: '#0ea5e9' },
  { id: 'assistant', label: 'AI Doc Assistant', icon: MessageSquareText, color: '#8b5cf6' },
  { id: 'study', label: 'Smart Study', icon: GraduationCap, color: '#10b981' },
];

export default function App() {
  const [activeModule, setActiveModule] = useState('dashboard');
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const [overview, setOverview] = useState(null);
  const [serverStatus, setServerStatus] = useState(null);
  const [notes, setNotes] = useState([]);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [exporting, setExporting] = useState(false);

  const [settings, setSettings] = useState(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const saveTimerRef = useRef(null);
  const quickUploadRef = useRef(null);

  const toast = useCallback((message, type = 'default') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => {
      const deduped = prev.filter((t) => t.message !== message);
      return [...deduped.slice(-1), { id, message, type }];
    });
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'light');
  }, [settings.theme]);

  const refreshOverview = useCallback(
    async (q = '') => {
      try {
        const data = await api.getDashboardOverview(q);
        setOverview(data);
      } catch {
        // ignore transient refresh error
      }
    },
    []
  );

  useEffect(() => {
    (async () => {
      try {
        const [ov, status, noteData] = await Promise.all([
          api.getDashboardOverview(),
          api.getConfigStatus(),
          api.listNotes(),
        ]);
        setOverview(ov);
        setServerStatus(status);
        setNotes(noteData.notes || []);
        if (noteData.notes?.length) setActiveNoteId(noteData.notes[0].id);
      } catch {
        toast('Could not reach NoteFlow AI backend on port 5000.', 'error');
      }
    })();
  }, [toast]);

  // Global search debounced refresh
  useEffect(() => {
    const t = setTimeout(() => refreshOverview(globalSearch), 350);
    return () => clearTimeout(t);
  }, [globalSearch, refreshOverview]);

  const activeNote = useMemo(() => notes.find((n) => n.id === activeNoteId) || null, [notes, activeNoteId]);

  const scheduleSave = useCallback((id, patch) => {
    setSaveStatus('saving');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        const { note } = await api.updateNote(id, patch);
        setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, updatedAt: note.updatedAt } : n)));
      } finally {
        setSaveStatus('saved');
      }
    }, 550);
  }, []);

  const updateActiveNote = useCallback(
    (patch, immediate = false, versionLabel = null) => {
      if (!activeNoteId) return;
      setNotes((prev) => prev.map((n) => (n.id === activeNoteId ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)));
      if (immediate) {
        api
          .updateNote(activeNoteId, { ...patch, ...(versionLabel ? { saveVersion: true, versionLabel } : {}) })
          .then(({ note }) => {
            setNotes((prev) => prev.map((n) => (n.id === activeNoteId ? note : n)));
            setSaveStatus('saved');
          })
          .catch(() => toast('Save failed', 'error'));
      } else {
        scheduleSave(activeNoteId, patch);
      }
    },
    [activeNoteId, scheduleSave, toast]
  );

  const handleCreateNote = async (overrides = {}) => {
    try {
      const { note } = await api.createNote({
        title: overrides.title || 'Untitled Note',
        content: overrides.content || '',
        html: overrides.html || (overrides.content ? textToHtml(overrides.content) : '<p></p>'),
        sourceType: overrides.sourceType || 'manual',
        sourceMeta: overrides.sourceMeta || null,
        sourceImageUrl: overrides.sourceImageUrl || null,
        originalOcrText: overrides.originalOcrText || null,
        tags: overrides.tags || [],
        studyData: overrides.studyData || null,
      });
      setNotes((prev) => [note, ...prev]);
      setActiveNoteId(note.id);
      refreshOverview();
      return note;
    } catch (err) {
      toast(err.message || 'Could not create note', 'error');
      return null;
    }
  };

  const handleDeleteNote = async (note) => {
    if (!window.confirm(`Delete "${note.title || 'Untitled Note'}"?`)) return;
    await api.deleteNote(note.id);
    setNotes((prev) => {
      const rest = prev.filter((n) => n.id !== note.id);
      if (activeNoteId === note.id) setActiveNoteId(rest[0]?.id || null);
      return rest;
    });
    toast('Note deleted');
  };

  const handleTogglePin = async (note) => {
    const { note: updated } = await api.updateNote(note.id, { pinned: !note.pinned });
    setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
  };

  const handleQuickUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(ext)) {
      setActiveModule('ocr');
      toast(`Switched to Handwriting OCR — drop "${file.name}" to recognize.`);
      return;
    }
    try {
      toast(`Importing "${file.name}"...`);
      const result = await api.importDocument(file);
      let finalContent = result.content || '';
      let finalHtml = result.html || '';
      let sourceImageUrl = null;
      let ocrUsed = false;

      // For PDFs, ALWAYS render page 1 preview so the user can view the original side-by-side!
      if (ext === 'pdf' || file.type === 'application/pdf') {
        try {
          const pdfDoc = await loadPdfDocument(file);
          const page1 = await renderPdfPageToDataUrl(pdfDoc, 1, { scale: 1.5, format: 'image/png' });
          sourceImageUrl = page1.dataUrl;

          // If scanned / image-based PDF (no embedded text), automatically run OCR!
          if (result.meta?.isEmptyScanned || finalContent.trim().length < 25) {
            const pagesToScan = Math.min(pdfDoc.numPages, 4);
            toast(`Scanned PDF detected (${pdfDoc.numPages}p) — running OCR on ${pagesToScan} page(s)...`);
            const pageTexts = [];
            for (let p = 1; p <= pagesToScan; p++) {
              const rendered = p === 1 ? page1 : await renderPdfPageToDataUrl(pdfDoc, p, { scale: 1.5, format: 'image/png' });
              const ocr = await api.recognizeHandwriting(
                { imageDataUrl: rendered.dataUrl, fileName: `${file.name}-p${p}.png`, lang: 'eng', psm: '3', skipLog: p > 1 },
                settings
              );
              if (ocr.text?.trim()) {
                pageTexts.push(`### Page ${p} (${ocr.confidence}% confidence)\n${ocr.text.trim()}`);
              }
            }
            if (pageTexts.length > 0) {
              finalContent = pageTexts.join('\n\n');
              finalHtml = textToHtml(finalContent);
              ocrUsed = true;
            }
          }
        } catch (pdfErr) {
          console.warn('PDF preview/OCR fallback:', pdfErr);
        }
      }

      await handleCreateNote({
        title: result.title,
        content: finalContent,
        html: finalHtml || (finalContent ? textToHtml(finalContent) : '<p></p>'),
        sourceType: result.sourceType,
        sourceImageUrl,
        sourceMeta: { ...(result.meta || {}), ocrApplied: ocrUsed },
        tags: [result.sourceType?.toUpperCase() || 'DOC', ...(ocrUsed ? ['OCR'] : [])],
      });
      setActiveModule('study');

      if (!finalContent.trim()) {
        toast(`"${file.name}" has no selectable text — original page preview attached on the right!`, 'error');
      } else if (ocrUsed) {
        toast(`Scanned PDF "${file.name}" extracted with OCR!`, 'success');
      } else {
        toast(`Imported "${file.name}" into Smart Study Workspace!`, 'success');
      }
    } catch (err) {
      toast(err.message || 'Import failed', 'error');
    }
  };

  const handleExportActiveNote = async (format) => {
    if (!activeNote) return;
    setExporting(true);
    try {
      const fname = await api.exportDocument(format, {
        title: activeNote.title,
        tags: activeNote.tags || [],
        html: activeNote.html || '',
        content: activeNote.content || '',
      });
      toast(`Exported ${fname}`, 'success');
    } catch (err) {
      toast(err.message || 'Export failed', 'error');
    } finally {
      setExporting(false);
    }
  };

  const engineStatus = useMemo(() => {
    if (settings.aiProvider === 'gemini' && (settings.aiApiKey || serverStatus?.envKeys?.gemini)) {
      return { label: 'Gemini AI Ready', local: false };
    }
    if (settings.aiProvider === 'openai' && (settings.aiApiKey || serverStatus?.envKeys?.openai)) {
      return { label: 'OpenAI Ready', local: false };
    }
    if (settings.aiProvider === 'auto' && serverStatus?.envKeys?.gemini) return { label: 'Gemini AI (.env)', local: false };
    if (settings.aiProvider === 'auto' && serverStatus?.envKeys?.openai) return { label: 'OpenAI (.env)', local: false };
    return { label: 'Local AI + Tesseract', local: true };
  }, [settings, serverStatus]);

  const dbStatus = overview?.db || serverStatus?.db || { connected: false, mode: 'local-json' };
  const profile = overview?.profile || { name: 'Alex Rivera', role: 'Workspace Owner' };
  const initials = (profile.name || 'A')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="platform-shell">
      <input
        ref={quickUploadRef}
        type="file"
        hidden
        accept=".pdf,.docx,.md,.txt,image/*"
        onChange={handleQuickUpload}
      />

      {/* Global SaaS Navigation Rail */}
      <aside className={`nav-rail ${navCollapsed ? 'collapsed' : ''}`}>
        <div className="nav-rail-brand" onClick={() => setActiveModule('dashboard')}>
          <div className="nav-brand-logo">
            <Sparkles size={18} />
          </div>
          {!navCollapsed && (
            <div>
              <div className="nav-brand-name">NoteFlow AI</div>
              <div className="nav-brand-tag">Doc Intelligence</div>
            </div>
          )}
        </div>

        <nav className="nav-menu">
          {!navCollapsed && <div className="nav-section-label">Workspace</div>}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setActiveModule(item.id)}
                title={item.label}
              >
                <Icon size={18} style={{ color: isActive ? 'var(--accent)' : item.color, flexShrink: 0 }} />
                {!navCollapsed && <span>{item.label}</span>}
                {!navCollapsed && isActive && <span className="nav-item-dot" style={{ background: 'var(--accent)' }} />}
              </button>
            );
          })}

          {!navCollapsed && <div className="nav-section-label" style={{ marginTop: 12 }}>System</div>}
          <button className="nav-item" onClick={() => setSettingsOpen(true)} title="AI & OCR Settings">
            <Settings size={18} style={{ flexShrink: 0 }} />
            {!navCollapsed && <span>Settings &amp; Engines</span>}
          </button>
        </nav>

        <div className="nav-rail-footer">
          <button className="profile-mini" onClick={() => setProfileOpen(true)} title="Profile & Database Status">
            <div className="profile-avatar">{initials}</div>
            {!navCollapsed && (
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {profile.name}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {dbStatus.connected ? 'MongoDB Connected' : 'Local JSON DB'}
                </div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="platform-main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="btn-icon" onClick={() => setNavCollapsed((v) => !v)} title="Toggle navigation">
              <PanelLeft size={18} />
            </button>
            <div className="global-search">
              <Search size={15} />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search documents, modules, or tools..."
              />
            </div>
          </div>

          <div className="topbar-right">
            <button
              className={`db-badge ${dbStatus.connected ? 'mongo' : ''}`}
              onClick={() => setProfileOpen(true)}
              style={{ cursor: 'pointer' }}
              title="View Database Status"
            >
              <Database size={12} />
              {dbStatus.connected ? 'MongoDB' : 'Local DB'}
            </button>

            <button className="btn btn-primary" onClick={() => quickUploadRef.current?.click()}>
              <Upload size={14} />
              Upload Document
            </button>

            <button
              className="btn-icon"
              onClick={() => {
                const next = { ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' };
                setSettings(next);
                saveSettings(next);
              }}
              title="Toggle Light / Dark Theme"
            >
              {settings.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>

        <main className="module-viewport">
          {activeModule === 'dashboard' && (
            <DashboardView
              overview={overview}
              search={globalSearch}
              onOpenModule={(id) => setActiveModule(id)}
              onQuickUpload={() => quickUploadRef.current?.click()}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {activeModule === 'pdf-studio' && (
            <PdfStudioView settings={settings} onToast={toast} onActivityChanged={() => refreshOverview(globalSearch)} />
          )}

          {activeModule === 'resume' && (
            <ResumeIntelligenceView settings={settings} onToast={toast} onActivityChanged={() => refreshOverview(globalSearch)} />
          )}

          {activeModule === 'ocr' && (
            <HandwritingOcrView
              settings={settings}
              onToast={toast}
              onOpenSettings={() => setSettingsOpen(true)}
              onUpdateSettings={(next) => {
                setSettings(next);
                saveSettings(next);
              }}
              onActivityChanged={() => refreshOverview(globalSearch)}
              onSaveToStudyWorkspace={async ({ title, text, sourceImageUrl, sourceMeta }) => {
                await handleCreateNote({
                  title,
                  content: text,
                  originalOcrText: text,
                  sourceType: 'handwritten',
                  sourceImageUrl,
                  sourceMeta,
                  tags: ['Handwritten', 'OCR'],
                });
                setActiveModule('study');
                toast('Sent to Smart Study Workspace!', 'success');
              }}
            />
          )}

          {activeModule === 'assistant' && (
            <AiAssistantView settings={settings} onToast={toast} onActivityChanged={() => refreshOverview(globalSearch)} />
          )}

          {activeModule === 'study' && (
            <SmartStudyView
              notes={notes}
              activeNote={activeNote}
              activeId={activeNoteId}
              settings={settings}
              saveStatus={saveStatus}
              exporting={exporting}
              onSelectNote={(id) => setActiveNoteId(id)}
              onCreateNote={handleCreateNote}
              onDeleteNote={handleDeleteNote}
              onTogglePin={handleTogglePin}
              onUpdateActiveNote={updateActiveNote}
              onExport={handleExportActiveNote}
              onOpenScanner={() => setScannerOpen(true)}
              onTriggerImport={() => quickUploadRef.current?.click()}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenHistory={() => setHistoryOpen(true)}
              onToggleTheme={() => {
                const next = { ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' };
                setSettings(next);
                saveSettings(next);
              }}
              onToggleFontStyle={() => {
                const next = { ...settings, fontStyle: settings.fontStyle === 'serif' ? 'sans' : 'serif' };
                setSettings(next);
                saveSettings(next);
              }}
              engineLabel={engineStatus.label}
              isLocalEngine={engineStatus.local}
              onToast={toast}
              onActivityChanged={() => refreshOverview(globalSearch)}
            />
          )}
        </main>
      </div>

      {/* Shared Modals */}
      <HandwritingScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        settings={settings}
        hasActiveNote={Boolean(activeNote)}
        onCreateNoteFromOCR={async ({ title, text, sourceImageUrl, sourceMeta }) => {
          await handleCreateNote({
            title,
            content: text,
            originalOcrText: text,
            sourceType: 'handwritten',
            sourceImageUrl,
            sourceMeta,
            tags: ['Handwritten', 'OCR'],
          });
          setActiveModule('study');
        }}
        onInsertIntoActiveNote={({ text, sourceImageUrl, sourceMeta }) => {
          if (!activeNote) return;
          updateActiveNote(
            {
              content: [activeNote.content, text].filter(Boolean).join('\n\n'),
              html: [activeNote.html, '<hr />', textToHtml(text)].filter(Boolean).join('\n'),
              ...(sourceImageUrl && !activeNote.sourceImageUrl ? { sourceImageUrl, sourceMeta } : {}),
            },
            true,
            'Inserted OCR'
          );
        }}
        onToast={toast}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        serverStatus={serverStatus}
        onSave={(next) => {
          setSettings(next);
          saveSettings(next);
          toast('Settings saved', 'success');
        }}
        onClose={() => setSettingsOpen(false)}
      />

      <VersionHistoryModal
        isOpen={historyOpen}
        note={activeNote}
        onRestore={(version) => {
          updateActiveNote(
            { content: version.content, html: version.html || textToHtml(version.content || '') },
            true,
            `Before restoring ${version.label}`
          );
          toast(`Restored "${version.label}"`, 'success');
        }}
        onClose={() => setHistoryOpen(false)}
      />

      <ProfileModal
        isOpen={profileOpen}
        profile={profile}
        dbStatus={dbStatus}
        onSave={async (patch) => {
          await api.updateProfile(patch);
          await refreshOverview(globalSearch);
          toast('Profile updated', 'success');
        }}
        onClose={() => setProfileOpen(false)}
      />

      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}

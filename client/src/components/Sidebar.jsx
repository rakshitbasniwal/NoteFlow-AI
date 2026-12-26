import React from 'react';
import {
  FileText,
  FileUp,
  Moon,
  PenTool,
  Pin,
  Plus,
  ScanLine,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { formatRelativeTime } from '../utils/helpers.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'handwritten', label: 'Scanned' },
  { id: 'docs', label: 'Docs' },
  { id: 'study', label: 'Study' },
];

export default function Sidebar({
  collapsed,
  notes,
  activeId,
  search,
  filter,
  onSearchChange,
  onFilterChange,
  onSelectNote,
  onCreateNote,
  onOpenScanner,
  onTriggerImport,
  onTogglePin,
  onDeleteNote,
  onOpenSettings,
  theme,
  onToggleTheme,
  engineLabel,
  isLocalEngine,
}) {
  const getSourceIcon = (note) => {
    if (note.sourceType === 'handwritten') return <PenTool size={11} title="Handwritten OCR" />;
    if (note.sourceType === 'pdf' || note.sourceType === 'docx') return <FileText size={11} title="Imported Document" />;
    return null;
  };

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <div className="brand-mark">
          <div className="brand-icon">
            <Sparkles size={16} />
          </div>
          <div>
            <div className="brand-title">NoteFlow AI</div>
            <div className="brand-sub">OCR &bull; Studio &bull; Docs</div>
          </div>
        </div>
      </div>

      <div className="sidebar-actions">
        <button className="btn btn-primary" onClick={onOpenScanner} style={{ width: '100%' }}>
          <ScanLine size={15} />
          Scan Handwriting
        </button>
        <div className="sidebar-action-row">
          <button className="btn btn-secondary" onClick={onCreateNote}>
            <Plus size={14} />
            New Note
          </button>
          <button className="btn btn-secondary" onClick={onTriggerImport}>
            <FileUp size={14} />
            Import
          </button>
        </div>
      </div>

      <div className="sidebar-search">
        <div className="search-box">
          <Search size={13} />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes or tags..."
          />
        </div>
      </div>

      <div className="filter-pills">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            className={`filter-pill ${filter === f.id ? 'active' : ''}`}
            onClick={() => onFilterChange(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="note-list">
        {notes.length === 0 ? (
          <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
            No notes match this filter.
          </div>
        ) : (
          notes.map((note) => {
            const snippet = (note.content || '').replace(/\s+/g, ' ').trim().slice(0, 95) || 'Empty note...';
            return (
              <div
                key={note.id}
                role="button"
                tabIndex={0}
                className={`note-item ${note.id === activeId ? 'active' : ''}`}
                onClick={() => onSelectNote(note.id)}
                onKeyDown={(e) => e.key === 'Enter' && onSelectNote(note.id)}
              >
                <div className="note-item-top">
                  <span className="note-item-title">{note.title || 'Untitled Note'}</span>
                  {note.pinned && <Pin size={11} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                </div>
                <div className="note-item-snippet">{snippet}</div>
                <div className="note-item-meta">
                  <div className="note-item-badges">
                    {getSourceIcon(note)}
                    {note.studyData && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: 'var(--accent-text)',
                          background: 'var(--accent-soft)',
                          padding: '1px 5px',
                          borderRadius: 4,
                        }}
                      >
                        Study Kit
                      </span>
                    )}
                    {note.tags?.[0] && <span>#{note.tags[0]}</span>}
                  </div>
                  <span className="note-item-time">{formatRelativeTime(note.updatedAt)}</span>
                  <div className="note-item-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="btn-icon"
                      style={{ padding: 3 }}
                      title={note.pinned ? 'Unpin note' : 'Pin note'}
                      onClick={() => onTogglePin(note)}
                    >
                      <Pin size={12} style={{ color: note.pinned ? 'var(--accent)' : undefined }} />
                    </button>
                    <button
                      className="btn-icon btn-danger-ghost"
                      style={{ padding: 3 }}
                      title="Delete note"
                      onClick={() => onDeleteNote(note)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="sidebar-footer">
        <button className="engine-chip" onClick={onOpenSettings} title="Configure AI & OCR engines">
          <span className={`engine-dot ${isLocalEngine ? 'local' : ''}`} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{engineLabel}</span>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            className="btn-icon"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button className="btn-icon" onClick={onOpenSettings} title="Engine Settings">
            <Settings size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileCode2,
  FileText,
  FileType2,
  GraduationCap,
  Loader2,
  PanelLeft,
  PanelRight,
  PenTool,
  Printer,
  Sparkles,
} from 'lucide-react';

export default function HeaderBar({
  note,
  sidebarCollapsed,
  aiOpen,
  viewMode,
  saveStatus,
  onToggleSidebar,
  onToggleAI,
  onTitleChange,
  onViewModeChange,
  onExport,
  exporting,
}) {
  const [exportOpen, setExportOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setExportOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleExportPick = (format) => {
    setExportOpen(false);
    if (format === 'print') {
      window.print();
      return;
    }
    onExport(format);
  };

  return (
    <header className="header-bar">
      <div className="header-left">
        <button
          className="btn-icon"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
        >
          <PanelLeft size={17} />
        </button>

        {note ? (
          <>
            <input
              type="text"
              className="title-input"
              value={note.title || ''}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="Untitled Note"
              aria-label="Note title"
            />
            <span className="save-status">
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 size={11} className="spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check size={12} style={{ color: 'var(--success)' }} />
                  Saved
                </>
              )}
            </span>
          </>
        ) : (
          <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>NoteFlow AI</span>
        )}
      </div>

      {note && (
        <div className="header-right">
          <div className="segmented" role="tablist" aria-label="View mode">
            <button
              className={`seg-btn ${viewMode === 'edit' ? 'active' : ''}`}
              onClick={() => onViewModeChange('edit')}
            >
              <PenTool size={13} />
              Editor
            </button>
            <button
              className={`seg-btn ${viewMode === 'study' ? 'active' : ''}`}
              onClick={() => onViewModeChange('study')}
            >
              <GraduationCap size={14} />
              Study Kit
            </button>
          </div>

          <div className="dropdown-wrap" ref={menuRef}>
            <button
              className="btn btn-secondary"
              disabled={exporting}
              onClick={() => setExportOpen((v) => !v)}
            >
              {exporting ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
              Export
              <ChevronDown size={13} />
            </button>
            {exportOpen && (
              <div className="dropdown-menu">
                <button className="dropdown-item" onClick={() => handleExportPick('pdf')}>
                  <FileText size={16} style={{ color: '#dc2626' }} />
                  <span>
                    Export as PDF
                    <small>Print-ready .pdf document</small>
                  </span>
                </button>
                <button className="dropdown-item" onClick={() => handleExportPick('docx')}>
                  <FileType2 size={16} style={{ color: '#2563eb' }} />
                  <span>
                    Export as Word
                    <small>Editable .docx document</small>
                  </span>
                </button>
                <button className="dropdown-item" onClick={() => handleExportPick('markdown')}>
                  <FileCode2 size={16} style={{ color: '#4f46e5' }} />
                  <span>
                    Export Markdown
                    <small>Clean .md file</small>
                  </span>
                </button>
                <button className="dropdown-item" onClick={() => handleExportPick('txt')}>
                  <FileText size={16} style={{ color: 'var(--text-secondary)' }} />
                  <span>
                    Plain Text
                    <small>Unformatted .txt file</small>
                  </span>
                </button>
                <div className="dropdown-divider" />
                <button className="dropdown-item" onClick={() => handleExportPick('print')}>
                  <Printer size={16} style={{ color: 'var(--text-secondary)' }} />
                  <span>Print Document</span>
                </button>
              </div>
            )}
          </div>

          <button
            className={`btn ${aiOpen ? 'btn-soft' : 'btn-primary'}`}
            onClick={onToggleAI}
            title="Toggle AI Studio panel"
          >
            <Sparkles size={14} />
            AI Studio
            <PanelRight size={14} />
          </button>
        </div>
      )}
    </header>
  );
}

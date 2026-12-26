import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  Bold,
  Code,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  History,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  PenTool,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Type,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import { computeWordStats, htmlToText, textToHtml } from '../utils/helpers.js';

export default function RichEditor({
  note,
  fontStyle,
  onToggleFontStyle,
  onChangeContent,
  onAddTag,
  onRemoveTag,
  onSaveSnapshot,
  onOpenHistory,
  onOpenScanner,
}) {
  const editorRef = useRef(null);
  const lastLoadedIdRef = useRef(null);
  const [sourceMode, setSourceMode] = useState(false);
  const [showImageRef, setShowImageRef] = useState(Boolean(note?.sourceImageUrl));
  const [tagDraft, setTagDraft] = useState('');

  // Sync editor DOM when switching notes or when external AI/OCR updates arrive
  useEffect(() => {
    if (!note) return;
    if (sourceMode) return;
    const el = editorRef.current;
    if (!el) return;

    const incomingHtml = note.html || textToHtml(note.content || '');
    if (lastLoadedIdRef.current !== note.id || el.innerHTML !== incomingHtml) {
      if (document.activeElement !== el || lastLoadedIdRef.current !== note.id) {
        el.innerHTML = incomingHtml;
      }
      lastLoadedIdRef.current = note.id;
    }
  }, [note?.id, note?.html, note?.content, sourceMode]);

  useEffect(() => {
    setShowImageRef(Boolean(note?.sourceImageUrl));
  }, [note?.id, note?.sourceImageUrl]);

  if (!note) return null;

  const exec = (cmd, value = null) => {
    const el = editorRef.current;
    if (!el || sourceMode) return;
    el.focus();
    document.execCommand(cmd, false, value);
    emitChange();
  };

  const formatBlock = (tag) => {
    exec('formatBlock', `<${tag}>`);
  };

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    const content = htmlToText(html);
    onChangeContent({ html, content });
  };

  const handleToggleSource = () => {
    if (sourceMode) {
      const nextHtml = textToHtml(note.content || '');
      onChangeContent({ html: nextHtml, content: note.content || '' });
      setSourceMode(false);
      lastLoadedIdRef.current = null;
    } else {
      setSourceMode(true);
    }
  };

  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const cleaned = tagDraft.trim().replace(/^#/, '');
      if (cleaned) {
        onAddTag(cleaned);
        setTagDraft('');
      }
    }
  };

  const stats = computeWordStats(note.content || '');
  const sourceBadge =
    note.sourceType === 'handwritten'
      ? { label: `Handwritten OCR${note.sourceMeta?.confidence ? ` · ${note.sourceMeta.confidence}%` : ''}`, cls: '' }
      : note.sourceType === 'pdf'
        ? { label: `Imported PDF${note.sourceMeta?.pageCount ? ` · ${note.sourceMeta.pageCount}p` : ''}`, cls: 'amber' }
        : note.sourceType === 'docx'
          ? { label: 'Imported Word (.docx)', cls: 'green' }
          : { label: 'Rich Note', cls: 'green' };

  return (
    <div className="editor-pane">
      {/* Sticky formatting toolbar */}
      <div className="editor-toolbar">
        <div className="toolbar-group">
          <button className="btn-icon" title="Undo" onClick={() => exec('undo')} disabled={sourceMode}>
            <Undo2 size={15} />
          </button>
          <button className="btn-icon" title="Redo" onClick={() => exec('redo')} disabled={sourceMode}>
            <Redo2 size={15} />
          </button>

          <span className="toolbar-sep" />

          <button className="btn-icon" title="Heading 1" onClick={() => formatBlock('h1')} disabled={sourceMode}>
            <Heading1 size={15} />
          </button>
          <button className="btn-icon" title="Heading 2" onClick={() => formatBlock('h2')} disabled={sourceMode}>
            <Heading2 size={15} />
          </button>
          <button className="btn-icon" title="Heading 3" onClick={() => formatBlock('h3')} disabled={sourceMode}>
            <Heading3 size={15} />
          </button>
          <button className="btn-icon" title="Paragraph" onClick={() => formatBlock('p')} disabled={sourceMode}>
            <Type size={14} />
          </button>

          <span className="toolbar-sep" />

          <button className="btn-icon" title="Bold (Ctrl+B)" onClick={() => exec('bold')} disabled={sourceMode}>
            <Bold size={15} />
          </button>
          <button className="btn-icon" title="Italic (Ctrl+I)" onClick={() => exec('italic')} disabled={sourceMode}>
            <Italic size={15} />
          </button>
          <button className="btn-icon" title="Underline (Ctrl+U)" onClick={() => exec('underline')} disabled={sourceMode}>
            <Underline size={15} />
          </button>
          <button className="btn-icon" title="Strikethrough" onClick={() => exec('strikeThrough')} disabled={sourceMode}>
            <Strikethrough size={15} />
          </button>

          <span className="toolbar-sep" />

          <button className="btn-icon" title="Bullet list" onClick={() => exec('insertUnorderedList')} disabled={sourceMode}>
            <List size={15} />
          </button>
          <button className="btn-icon" title="Numbered list" onClick={() => exec('insertOrderedList')} disabled={sourceMode}>
            <ListOrdered size={15} />
          </button>
          <button className="btn-icon" title="Blockquote" onClick={() => formatBlock('blockquote')} disabled={sourceMode}>
            <Quote size={14} />
          </button>
          <button className="btn-icon" title="Code block" onClick={() => formatBlock('pre')} disabled={sourceMode}>
            <Code size={15} />
          </button>
          <button className="btn-icon" title="Align left" onClick={() => exec('justifyLeft')} disabled={sourceMode}>
            <AlignLeft size={14} />
          </button>
          <button className="btn-icon" title="Align center" onClick={() => exec('justifyCenter')} disabled={sourceMode}>
            <AlignCenter size={14} />
          </button>
          <button className="btn-icon" title="Clear formatting" onClick={() => exec('removeFormat')} disabled={sourceMode}>
            <RemoveFormatting size={14} />
          </button>
        </div>

        <div className="toolbar-group">
          {note.sourceImageUrl && (
            <button
              className={`btn btn-sm ${showImageRef ? 'btn-soft' : 'btn-ghost'}`}
              onClick={() => setShowImageRef((v) => !v)}
              title="Toggle original handwritten scan side-by-side"
            >
              <ImageIcon size={13} />
              Original
            </button>
          )}
          <button
            className="btn btn-sm btn-ghost"
            onClick={onToggleFontStyle}
            title="Switch font style"
          >
            {fontStyle === 'serif' ? 'Serif' : 'Sans'}
          </button>
          <button
            className={`btn btn-sm ${sourceMode ? 'btn-soft' : 'btn-ghost'}`}
            onClick={handleToggleSource}
            title="Toggle plain text / Markdown editing"
          >
            {sourceMode ? 'Rich View' : 'Plain Text'}
          </button>
        </div>
      </div>

      {/* Main scroll area */}
      <div className="editor-scroll">
        <div className={`paper-sheet ${showImageRef && note.sourceImageUrl ? 'split-active' : ''}`}>
          <div className="paper-meta-bar">
            <span className={`source-badge ${sourceBadge.cls}`}>
              {note.sourceType === 'handwritten' ? <PenTool size={11} /> : <FileText size={11} />}
              {sourceBadge.label}
            </span>

            {(note.tags || []).map((tag) => (
              <span key={tag} className="tag-chip">
                #{tag}
                <button onClick={() => onRemoveTag(tag)} title={`Remove #${tag}`}>
                  <X size={10} />
                </button>
              </span>
            ))}

            <input
              className="tag-add-input"
              placeholder="+ Add tag"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={handleTagKeyDown}
              onBlur={() => {
                const cleaned = tagDraft.trim().replace(/^#/, '');
                if (cleaned) {
                  onAddTag(cleaned);
                  setTagDraft('');
                }
              }}
            />

            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <button className="btn btn-sm btn-ghost" onClick={onOpenScanner} title="Insert OCR from handwriting">
                <PenTool size={12} />
                Scan More
              </button>
            </div>
          </div>

          {sourceMode ? (
            <textarea
              className="raw-textarea"
              value={note.content || ''}
              onChange={(e) =>
                onChangeContent({
                  content: e.target.value,
                  html: textToHtml(e.target.value),
                })
              }
              placeholder="Write plain text or Markdown (# Heading, - Bullet, **Bold**)..."
            />
          ) : (
            <div
              ref={editorRef}
              className={`doc-editor ${fontStyle === 'serif' ? 'font-serif' : ''}`}
              contentEditable
              suppressContentEditableWarning
              data-placeholder="Start typing, paste notes, or click Scan Handwriting to digitize handwritten pages..."
              onInput={emitChange}
              onBlur={emitChange}
            />
          )}
        </div>

        {showImageRef && note.sourceImageUrl && (
          <div className="image-reference-pane">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-secondary)',
              }}
            >
              <span>{note.sourceType === 'pdf' ? 'Original PDF Page Preview' : 'Original Handwritten Scan'}</span>
              <button className="btn-icon" onClick={() => setShowImageRef(false)} title="Hide preview">
                <X size={14} />
              </button>
            </div>
            <img src={note.sourceImageUrl} alt="Original document page" />
            {note.sourceMeta?.engine && (
              <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-muted)' }}>
                Engine: {note.sourceMeta.engine}
                {note.sourceMeta.confidence ? ` • Confidence: ${note.sourceMeta.confidence}%` : ''}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom status bar */}
      <div className="editor-statusbar">
        <div className="statusbar-group">
          <span>{stats.words} words</span>
          <span>{stats.chars} chars</span>
          <span>{stats.readMinutes} min read</span>
        </div>
        <div className="statusbar-group">
          <button
            className="btn btn-sm btn-ghost"
            onClick={onSaveSnapshot}
            title="Save a restore point of this note"
          >
            Save Snapshot
          </button>
          <button
            className="btn btn-sm btn-ghost"
            onClick={onOpenHistory}
            title="View version history"
          >
            <History size={12} />
            History ({(note.versions || []).length + (note.originalOcrText ? 1 : 0)})
          </button>
        </div>
      </div>
    </div>
  );
}

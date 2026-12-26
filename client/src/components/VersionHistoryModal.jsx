import React from 'react';
import { History, RotateCcw, X } from 'lucide-react';
import { formatRelativeTime } from '../utils/helpers.js';

export default function VersionHistoryModal({ isOpen, note, onRestore, onClose }) {
  if (!isOpen || !note) return null;

  const versions = [...(note.versions || [])];
  if (note.originalOcrText) {
    versions.push({
      id: '__original_ocr__',
      label: 'Raw Original OCR Capture',
      createdAt: note.createdAt,
      content: note.originalOcrText,
    });
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card narrow" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <History size={17} style={{ color: 'var(--accent)' }} />
            Version History
          </h2>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          {versions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)', fontSize: 13 }}>
              No saved snapshots yet. Click <strong>Save Snapshot</strong> in the editor status bar or apply an AI edit to create one automatically.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {versions.map((v) => (
                <div
                  key={v.id}
                  style={{
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)',
                    padding: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{v.label}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {formatRelativeTime(v.createdAt)}
                      </div>
                    </div>
                    <button
                      className="btn btn-sm btn-secondary"
                      onClick={() => {
                        onRestore(v);
                        onClose();
                      }}
                    >
                      <RotateCcw size={12} />
                      Restore
                    </button>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      fontFamily: 'var(--font-mono)',
                      whiteSpace: 'pre-wrap',
                      maxHeight: 90,
                      overflow: 'hidden',
                    }}
                  >
                    {(v.content || '').slice(0, 260)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Restoring creates a snapshot of your current note first.
          </span>
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

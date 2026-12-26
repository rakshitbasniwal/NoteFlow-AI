import React, { useEffect, useState } from 'react';
import { Check, Database, User, X } from 'lucide-react';

export default function ProfileModal({ isOpen, profile, dbStatus, onSave, onClose }) {
  const [draft, setDraft] = useState(profile || { name: '', email: '', role: '', dailyGoalMinutes: 90 });

  useEffect(() => {
    if (isOpen && profile) setDraft(profile);
  }, [isOpen, profile]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card narrow" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <User size={17} style={{ color: 'var(--accent)' }} />
            Workspace Profile &amp; Database
          </h2>
          <button className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <div
            style={{
              padding: 12,
              borderRadius: 10,
              background: dbStatus?.connected ? 'var(--success-soft)' : 'var(--warning-soft)',
              color: dbStatus?.connected ? 'var(--success)' : 'var(--warning)',
              fontSize: 12.5,
              marginBottom: 16,
              display: 'flex',
              gap: 8,
              alignItems: 'center',
            }}
          >
            <Database size={16} />
            <div>
              <strong>{dbStatus?.connected ? 'MongoDB Connected' : 'Local JSON Persistence Active'}</strong>
              <div style={{ fontSize: 11.5, opacity: 0.9 }}>
                {dbStatus?.connected
                  ? `Database: ${dbStatus.uri}`
                  : 'Set MONGODB_URI in .env or start local mongod service to persist directly in MongoDB.'}
              </div>
            </div>
          </div>

          <div className="field">
            <label>Full Name</label>
            <input value={draft.name || ''} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
          </div>
          <div className="field">
            <label>Email</label>
            <input value={draft.email || ''} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} />
          </div>
          <div className="field">
            <label>Role / Focus</label>
            <input value={draft.role || ''} onChange={(e) => setDraft((d) => ({ ...d, role: e.target.value }))} />
          </div>
          <div className="field">
            <label>Daily Study Goal (minutes)</label>
            <input
              type="number"
              min="15"
              max="600"
              value={draft.dailyGoalMinutes || 90}
              onChange={(e) => setDraft((d) => ({ ...d, dailyGoalMinutes: Number(e.target.value) }))}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => { onSave(draft); onClose(); }}>
            <Check size={14} /> Save Profile
          </button>
        </div>
      </div>
    </div>
  );
}

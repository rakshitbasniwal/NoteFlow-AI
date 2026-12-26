import React from 'react';
import {
  ArrowRight,
  BrainCircuit,
  FileCheck2,
  FileStack,
  FileText,
  GraduationCap,
  Layers,
  MessageSquareText,
  ScanLine,
  Sparkles,
  Upload,
} from 'lucide-react';
import { formatRelativeTime } from '../utils/helpers.js';

const MODULES = [
  {
    id: 'pdf-studio',
    title: 'PDF Studio',
    badge: '15+ Real Tools',
    description:
      'Complete iLovePDF-style document workshop to merge, split, compress, convert, edit, watermark, number, rotate, organize, sign, protect, unlock, and OCR PDFs.',
    gradient: 'linear-gradient(135deg, #ef4444 0%, #f97316 100%)',
    icon: FileStack,
    features: ['Merge & Split', 'Compress', 'PDF ↔ Word', 'JPG ↔ PDF', 'Sign & Edit', 'Protect / Unlock', 'Watermark', 'Organize Pages'],
    featured: true,
  },
  {
    id: 'resume',
    title: 'Resume Intelligence',
    badge: 'ATS + Builder',
    description:
      'Upload any PDF/DOCX resume for instant ATS scoring, job description matching, missing skills detection, AI improvements, and exportable multi-template resume building.',
    gradient: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
    icon: FileCheck2,
    features: ['ATS Score', 'JD Matching', 'Missing Skills', 'Resume Builder', '3 Templates', 'PDF / DOCX Export'],
    featured: false,
  },
  {
    id: 'ocr',
    title: 'Handwriting OCR',
    badge: 'EN + हिन्दी',
    description:
      'Convert handwritten note photos, canvas drawings, and multi-page scanned PDFs into editable digital text with side-by-side comparison and confidence metrics.',
    gradient: 'linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)',
    icon: ScanLine,
    features: ['Image & PDF OCR', 'English & Hindi', 'Drawing Pad', 'Preprocessing', 'Side-by-Side', 'TXT / DOCX / PDF'],
    featured: false,
  },
  {
    id: 'assistant',
    title: 'AI Document Assistant',
    badge: 'Chat & Diff',
    description:
      'Chat with uploaded PDFs using grounded source citations, summarize long files, translate across 12+ languages, compare document versions, and extract key entities.',
    gradient: 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 100%)',
    icon: MessageSquareText,
    features: ['Chat with PDF', 'Source Citations', 'AI Summarizer', 'Translator', 'Doc Compare', 'Entity Extractor'],
    featured: false,
  },
  {
    id: 'study',
    title: 'Smart Study Workspace',
    badge: 'Learn Faster',
    description:
      'Full rich-text notes editor paired with automatic study guides, MCQ quizzes, interactive flip flashcards, hierarchical mind maps, study planner, and progress tracking.',
    gradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    icon: GraduationCap,
    features: ['Rich Notes Editor', 'Auto MCQs & Quiz', 'Flashcards', 'Mind Maps', 'Study Planner', 'Progress Stats'],
    featured: false,
  },
];

const MODULE_LABELS = {
  'pdf-studio': 'PDF Studio',
  resume: 'Resume AI',
  ocr: 'Handwriting OCR',
  assistant: 'AI Assistant',
  study: 'Study Workspace',
};

export default function DashboardView({
  overview,
  search,
  onOpenModule,
  onQuickUpload,
  onOpenSettings,
}) {
  const stats = overview?.stats || {};
  const recentFiles = overview?.recentFiles || [];
  const profile = overview?.profile || { name: 'Alex Rivera' };
  const firstName = (profile.name || 'Creator').split(' ')[0];

  const kpis = [
    {
      label: 'Documents Processed',
      value: stats.documentsProcessed ?? 0,
      icon: Layers,
      bg: 'rgba(79, 70, 229, 0.12)',
      color: '#4f46e5',
    },
    {
      label: 'PDF Studio Jobs',
      value: stats.pdfOperations ?? 0,
      icon: FileStack,
      bg: 'rgba(239, 68, 68, 0.12)',
      color: '#dc2626',
    },
    {
      label: 'OCR Scans & Notes',
      value: (stats.ocrScans ?? 0) + (stats.studyNotes ?? 0),
      icon: ScanLine,
      bg: 'rgba(14, 165, 233, 0.12)',
      color: '#0284c7',
    },
    {
      label: 'Avg Quiz / Study Tasks',
      value:
        stats.avgQuizScore !== null && stats.avgQuizScore !== undefined
          ? `${stats.avgQuizScore}%`
          : `${stats.studyTasksCompleted ?? 0}/${stats.studyTasksTotal ?? 0}`,
      icon: BrainCircuit,
      bg: 'rgba(16, 185, 129, 0.12)',
      color: '#059669',
    },
  ];

  const filteredModules = search.trim()
    ? MODULES.filter(
        (m) =>
          m.title.toLowerCase().includes(search.toLowerCase()) ||
          m.description.toLowerCase().includes(search.toLowerCase()) ||
          m.features.some((f) => f.toLowerCase().includes(search.toLowerCase()))
      )
    : MODULES;

  return (
    <div className="module-container">
      {/* Hero Banner */}
      <section className="dash-hero">
        <div style={{ zIndex: 1 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.22)',
              padding: '4px 10px',
              borderRadius: 99,
              fontSize: 11,
              fontWeight: 600,
              marginBottom: 12,
            }}
          >
            <Sparkles size={12} />
            AI-Powered Document Intelligence Platform
          </div>
          <h1>Welcome back, {firstName}</h1>
          <p>
            Process PDFs, audit resumes for ATS readiness, digitize English &amp; Hindi handwriting, chat with documents, and transform notes into interactive study kits — all inside one unified workspace.
          </p>
        </div>
        <div className="hero-actions">
          <button className="btn-hero-white" onClick={onQuickUpload}>
            <Upload size={15} />
            Upload Document
          </button>
          <button className="btn-hero-glass" onClick={() => onOpenModule('pdf-studio')}>
            Open PDF Studio
            <ArrowRight size={15} />
          </button>
        </div>
      </section>

      {/* KPI Metrics */}
      <section className="kpi-grid">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="kpi-card">
              <div>
                <div className="kpi-value">{k.value}</div>
                <div className="kpi-label">{k.label}</div>
              </div>
              <div className="kpi-icon" style={{ background: k.bg, color: k.color }}>
                <Icon size={20} />
              </div>
            </div>
          );
        })}
      </section>

      {/* 5 Core Modules */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>
          Core Platform Modules
        </h2>
        <button className="btn btn-sm btn-ghost" onClick={onOpenSettings}>
          Configure AI &amp; OCR Engines
        </button>
      </div>

      <section className="module-cards-grid">
        {filteredModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <div key={mod.id} className={`module-card ${mod.featured ? 'featured' : ''}`}>
              <div className="module-card-top">
                <div className="module-icon-lg" style={{ background: mod.gradient }}>
                  <Icon size={23} />
                </div>
                <span className="module-badge">{mod.badge}</span>
              </div>
              <div>
                <h3>{mod.title}</h3>
                <p style={{ marginTop: 6 }}>{mod.description}</p>
              </div>
              <div className="feature-chips">
                {mod.features.map((feat) => (
                  <span key={feat} className="feature-chip">
                    {feat}
                  </span>
                ))}
              </div>
              <div className="module-card-footer">
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Real backend processing
                </span>
                <button className="btn btn-primary" onClick={() => onOpenModule(mod.id)}>
                  Open Module
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Recent Files */}
      <section className="panel-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>Recent Activity &amp; Files</h3>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {recentFiles.length} item{recentFiles.length === 1 ? '' : 's'}
          </span>
        </div>
        {recentFiles.length === 0 ? (
          <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            Processed PDFs, analyzed resumes, OCR scans, and AI chat uploads will automatically appear here.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="recent-table">
              <thead>
                <tr>
                  <th>Document / Action</th>
                  <th>Module</th>
                  <th>Type</th>
                  <th>Details</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {recentFiles.map((file) => (
                  <tr
                    key={file.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onOpenModule(file.module || 'pdf-studio')}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 600 }}>
                        <FileText size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                        <span>{file.title}</span>
                      </div>
                    </td>
                    <td>
                      <span className="feature-chip">{MODULE_LABELS[file.module] || file.module}</span>
                    </td>
                    <td style={{ textTransform: 'uppercase', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {file.fileType || 'file'}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {file.previewText || (file.fileSize ? `${(file.fileSize / 1024).toFixed(1)} KB` : file.action)}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 12, whiteSpace: 'nowrap' }}>
                      {formatRelativeTime(file.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

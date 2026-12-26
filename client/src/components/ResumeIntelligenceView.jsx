import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  FileType2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { api } from '../services/api.js';

const EMPTY_RESUME = {
  fullName: 'Alex Rivera',
  headline: 'Full-Stack Software Engineer',
  email: 'alex.rivera@example.com',
  phone: '+1 (555) 234-5678',
  location: 'Bengaluru, India',
  linkedin: 'linkedin.com/in/alexrivera',
  github: 'github.com/alexrivera',
  summary:
    'Product-focused software engineer specializing in React.js, Node.js, MongoDB, and AI-powered document platforms. Experienced building scalable OCR pipelines and clean SaaS interfaces.',
  experience: [
    {
      role: 'Software Engineering Intern',
      company: 'NovaDocs AI',
      period: 'May 2025 – Aug 2025',
      highlights:
        'Built PDF merging, compression, and OCR workflows processing 2,000+ documents per month.\nReduced average API response latency by 38% via asynchronous streaming and Redis caching.\nCollaborated with designers to ship responsive React components with 99% accessibility score.',
    },
  ],
  projects: [
    {
      name: 'NoteFlow AI',
      tech: 'React, Node.js, MongoDB, OCR',
      description: 'Developed a multi-module document platform with PDF Studio, ATS resume scoring, Hindi/English OCR, and interactive study tools.',
    },
  ],
  education: [
    {
      degree: 'B.Tech in Computer Science',
      school: 'National Institute of Technology',
      year: '2022 – 2026',
      gpa: '8.7 / 10',
    },
  ],
  skills: 'JavaScript, TypeScript, React.js, Node.js, Express, MongoDB, PostgreSQL, Python, Docker, REST API, Git, OCR, NLP',
};

function ScoreRing({ score = 0 }) {
  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.max(0, Math.min(100, score)) / 100) * circ;
  const color = score >= 80 ? '#10b981' : score >= 62 ? '#f59e0b' : '#ef4444';
  return (
    <svg width="104" height="104" viewBox="0 0 104 104" style={{ flexShrink: 0 }}>
      <circle cx="52" cy="52" r={r} stroke="var(--border)" strokeWidth="9" fill="none" />
      <circle
        cx="52"
        cy="52"
        r={r}
        stroke={color}
        strokeWidth="9"
        fill="none"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform="rotate(-90 52 52)"
        style={{ transition: 'stroke-dashoffset 0.5s ease' }}
      />
      <text x="52" y="50" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--text-primary)">
        {score}
      </text>
      <text x="52" y="66" textAnchor="middle" fontSize="10" fill="var(--text-muted)">
        / 100 ATS
      </text>
    </svg>
  );
}

export default function ResumeIntelligenceView({ settings, onToast, onActivityChanged }) {
  const [tab, setTab] = useState('analyzer'); // 'analyzer' | 'builder' | 'saved'
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeText, setResumeText] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [previousScore, setPreviousScore] = useState(null);

  const [resumeDraft, setResumeDraft] = useState(EMPTY_RESUME);
  const [template, setTemplate] = useState('modern');
  const [exporting, setExporting] = useState(false);
  const [savedResumes, setSavedResumes] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const fileInputRef = useRef(null);

  const loadSaved = async () => {
    try {
      const { resumes } = await api.listSavedResumes();
      setSavedResumes(resumes || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSaved();
  }, []);

  const handleFilePick = async (file, autoAnalyze = false) => {
    if (!file) return;
    setResumeFile(file);
    try {
      const parsed = await api.parseResumeFile(file);
      const extracted = parsed.text || '';
      setResumeText(extracted);
      onToast(`Loaded ${file.name} (${parsed.fileType.toUpperCase()})`, 'success');
      if (autoAnalyze && extracted.trim().length >= 30) {
        await runAnalysisWithText(extracted, file.name);
      }
    } catch (err) {
      onToast(err.message || 'Could not read resume file', 'error');
    }
  };

  const runAnalysisWithText = async (textToScore, nameToShow) => {
    setAnalyzing(true);
    try {
      if (analysis?.atsScore !== undefined) {
        setPreviousScore(analysis.atsScore);
      }
      const result = await api.analyzeResume(
        {
          file: !textToScore.trim() ? resumeFile : null,
          resumeText: textToScore.trim(),
          jobDescription: jobDesc,
          fileName: nameToShow || resumeFile?.name || `${resumeDraft.fullName || 'Resume'}.txt`,
        },
        settings
      );
      setAnalysis(result);
      onToast(`ATS Analysis complete — Score: ${result.atsScore}/100`, 'success');
      onActivityChanged?.();
    } catch (err) {
      onToast(err.message || 'Analysis failed', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const runAnalysis = async () => {
    if (!resumeFile && !resumeText.trim()) {
      onToast('Upload a PDF/DOCX resume or paste resume text first.', 'error');
      return;
    }
    await runAnalysisWithText(resumeText, resumeFile?.name);
  };

  const handleResetAnalyzer = () => {
    setResumeFile(null);
    setResumeText('');
    setAnalysis(null);
    setPreviousScore(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSaveBuilder = async () => {
    try {
      const { resume } = await api.saveResume({
        id: editingId || undefined,
        title: `${resumeDraft.fullName || 'Resume'} — ${resumeDraft.headline || 'Draft'}`,
        template,
        data: resumeDraft,
        atsScore: analysis?.atsScore ?? null,
        lastAnalysis: analysis || null,
      });
      setEditingId(resume.id);
      await loadSaved();
      onToast('Resume saved to library!', 'success');
      onActivityChanged?.();
    } catch (err) {
      onToast(err.message || 'Failed to save resume', 'error');
    }
  };

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const out = await api.exportResume(format, resumeDraft, template);
      onToast(`Downloaded ${out.filename}`, 'success');
      onActivityChanged?.();
    } catch (err) {
      onToast(err.message || 'Export failed', 'error');
    } finally {
      setExporting(false);
    }
  };

  const loadSampleTextFromBuilder = () => {
    const built = [
      resumeDraft.fullName,
      resumeDraft.headline,
      [resumeDraft.email, resumeDraft.phone, resumeDraft.linkedin, resumeDraft.github].filter(Boolean).join(' | '),
      '\nSUMMARY\n' + resumeDraft.summary,
      '\nEXPERIENCE\n' + resumeDraft.experience.map((e) => `${e.role} - ${e.company} (${e.period})\n${e.highlights.split('\n').map((h) => `- ${h}`).join('\n')}`).join('\n\n'),
      '\nPROJECTS\n' + resumeDraft.projects.map((p) => `${p.name} (${p.tech}): ${p.description}`).join('\n'),
      '\nEDUCATION\n' + resumeDraft.education.map((e) => `${e.degree}, ${e.school} (${e.year}) GPA: ${e.gpa}`).join('\n'),
      '\nSKILLS\n' + resumeDraft.skills,
    ].join('\n');
    setResumeText(built);
    setResumeFile(null);
    onToast('Loaded builder resume into analyzer');
  };

  const accentColor = template === 'classic' ? '#1F2937' : template === 'minimal' ? '#0F766E' : '#4F46E5';

  return (
    <div className="module-container">
      <div className="module-header">
        <div>
          <h1>
            <FileCheck2 size={24} style={{ color: '#4f46e5' }} />
            Resume Intelligence
          </h1>
          <p>Real ATS scoring, job description keyword matching, AI suggestions, and multi-template PDF/DOCX resume builder.</p>
        </div>
        <div className="segmented">
          <button className={`seg-btn ${tab === 'analyzer' ? 'active' : ''}`} onClick={() => setTab('analyzer')}>
            ATS Analyzer
          </button>
          <button className={`seg-btn ${tab === 'builder' ? 'active' : ''}`} onClick={() => setTab('builder')}>
            Resume Builder
          </button>
          <button className={`seg-btn ${tab === 'saved' ? 'active' : ''}`} onClick={() => setTab('saved')}>
            Saved ({savedResumes.length})
          </button>
        </div>
      </div>

      {/* TAB 1: ATS ANALYZER */}
      {tab === 'analyzer' && (
        <div className="ats-layout">
          <div className="panel-card">
            <input
              ref={fileInputRef}
              type="file"
              hidden
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                handleFilePick(picked, Boolean(analysis));
              }}
            />
            <div
              className="dropzone"
              style={{ padding: 24, marginBottom: 14 }}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilePick(e.dataTransfer.files?.[0], Boolean(analysis));
              }}
            >
              <Upload size={24} style={{ color: 'var(--accent)', marginBottom: 6 }} />
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                {resumeFile ? resumeFile.name : 'Upload PDF or Word (.docx) Resume'}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {resumeFile ? 'Click to replace or re-upload an updated resume' : 'or paste resume text below'}
              </div>
            </div>

            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Resume Content</label>
                <button className="btn btn-sm btn-ghost" onClick={loadSampleTextFromBuilder}>
                  Use Builder Sample
                </button>
              </div>
              <textarea
                className="ocr-output-box"
                style={{ minHeight: 170 }}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Extracted resume text appears here..."
              />
            </div>

            <div className="field">
              <label>Target Job Description (optional — enables exact JD matching)</label>
              <textarea
                className="ocr-output-box"
                style={{ minHeight: 120 }}
                value={jobDesc}
                onChange={(e) => setJobDesc(e.target.value)}
                placeholder="Paste the job posting to detect matched keywords & missing skills..."
              />
            </div>

            <button
              className="btn btn-primary"
              style={{ width: '100%', padding: 11 }}
              disabled={analyzing}
              onClick={runAnalysis}
            >
              {analyzing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
              {analyzing ? 'Running ATS Intelligence...' : 'Analyze Resume & ATS Score'}
            </button>
          </div>

          <div className="panel-card">
            {!analysis ? (
              <div className="empty-state" style={{ padding: '48px 20px' }}>
                <div className="empty-icon">
                  <FileCheck2 size={26} />
                </div>
                <h3 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>Ready to Audit</h3>
                <p style={{ fontSize: 13, maxWidth: 360 }}>
                  Upload a resume or load the sample to calculate your ATS score, formatting checks, keyword coverage, and actionable improvements.
                </p>
              </div>
            ) : (
              <div>
                <div className="score-ring-wrap" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                    <ScoreRing score={analysis.atsScore} />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 18, fontWeight: 700 }}>{analysis.grade}</span>
                        {previousScore !== null && previousScore !== analysis.atsScore && (
                          <span
                            className={`source-badge ${analysis.atsScore > previousScore ? 'green' : 'amber'}`}
                            style={{ fontSize: 11.5 }}
                          >
                            {previousScore} → {analysis.atsScore} ({analysis.atsScore > previousScore ? '+' : ''}
                            {analysis.atsScore - previousScore} pts)
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {analysis.wordCount} words &bull; ~{analysis.estimatedPages} page(s) &bull; {analysis.totalSkillsCount} skills detected
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                        Engine: {analysis.engine}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={analyzing}
                      title="Upload an updated resume and automatically compare ATS score"
                    >
                      <RefreshCw size={13} />
                      Re-upload Resume
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={handleResetAnalyzer}
                      title="Clear analysis and start fresh"
                    >
                      <RotateCcw size={13} />
                      Reset
                    </button>
                  </div>
                </div>

                {/* Category Breakdown Bars */}
                <h4 style={{ margin: '0 0 10px', fontSize: 13.5 }}>Score Breakdown</h4>
                {analysis.breakdown.map((b) => {
                  const fill = b.score >= 80 ? '#10b981' : b.score >= 60 ? '#f59e0b' : '#ef4444';
                  return (
                    <div key={b.key} className="score-bar-row">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <span>
                          <strong>{b.label}</strong> <span style={{ color: 'var(--text-muted)' }}>({b.weight})</span>
                        </span>
                        <span style={{ fontWeight: 600 }}>{b.score}%</span>
                      </div>
                      <div className="score-bar-track">
                        <div className="score-bar-fill" style={{ width: `${b.score}%`, background: fill }} />
                      </div>
                    </div>
                  );
                })}

                {/* Sections & Contact Checks */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}>
                  <div style={{ background: 'var(--bg-subtle)', padding: 12, borderRadius: 10, border: '1px solid var(--border)' }}>
                    <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8 }}>Section Check</div>
                    {analysis.sections.map((s) => (
                      <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginBottom: 4 }}>
                        {s.ok ? <CheckCircle2 size={13} color="#10b981" /> : <AlertTriangle size={13} color="#f59e0b" />}
                        <span>{s.label}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ background: 'var(--bg-subtle)', padding: 12, borderRadius: 10, border: '1px solid var(--border)' }}>
                    <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8 }}>Contact &amp; Links</div>
                    {analysis.contactChecks.map((c) => (
                      <div key={c.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginBottom: 4 }}>
                        {c.ok ? <CheckCircle2 size={13} color="#10b981" /> : <AlertTriangle size={13} color="#ef4444" />}
                        <span>{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Matched / Missing Skills */}
                <div style={{ marginTop: 16 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>
                    Matched Skills ({analysis.matchedKeywords.length})
                  </div>
                  <div className="feature-chips" style={{ marginBottom: 12 }}>
                    {analysis.matchedKeywords.slice(0, 18).map((k) => (
                      <span key={k} className="source-badge green">{k}</span>
                    ))}
                  </div>
                  {analysis.missingSkills.length > 0 && (
                    <>
                      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>
                        Missing Skills / Gaps ({analysis.missingSkills.length})
                      </div>
                      <div className="feature-chips" style={{ marginBottom: 14 }}>
                        {analysis.missingSkills.map((k) => (
                          <span key={k} className="source-badge amber">{k}</span>
                        ))}
                      </div>
                    </>
                  )}
                  {(analysis.skillsOnlyListed || []).length > 0 && (
                    <div style={{ marginBottom: 12, padding: '9px 11px', borderRadius: 8, background: 'var(--warning-soft)', fontSize: 12, color: 'var(--text-primary)' }}>
                      <strong>Skills only listed (not proven in projects/experience):</strong>{' '}
                      {analysis.skillsOnlyListed.join(', ')}
                    </div>
                  )}
                </div>

                {/* Strengths */}
                {(analysis.strengths || []).length > 0 && (
                  <div style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 9, background: 'var(--success-soft)', border: '1px solid rgba(16,185,129,0.25)' }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--success)', marginBottom: 6 }}>Resume Strengths</div>
                    {analysis.strengths.map((st, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 6, fontSize: 12, marginBottom: 3, alignItems: 'flex-start' }}>
                        <CheckCircle2 size={13} color="#059669" style={{ marginTop: 2, flexShrink: 0 }} />
                        <span>{st}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Weak Phrases / Clichés Detected */}
                {(analysis.weakPhrases || []).length > 0 && (
                  <div style={{ marginBottom: 14, padding: '10px 12px', borderRadius: 9, background: 'var(--danger-soft)', border: '1px solid rgba(220,38,38,0.22)' }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--danger)', marginBottom: 6 }}>
                      Weak Phrases &amp; Clichés Detected ({analysis.weakPhrases.length})
                    </div>
                    {analysis.weakPhrases.map((wp, idx) => (
                      <div key={idx} style={{ fontSize: 12, marginBottom: 4 }}>
                        <strong>&ldquo;{wp.phrase}&rdquo;</strong> — <span style={{ color: 'var(--text-secondary)' }}>{wp.reason}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* AI Improvement Suggestions */}
                <h4 style={{ margin: '16px 0 8px', fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Wand2 size={14} style={{ color: 'var(--accent)' }} />
                  Actionable Improvement Suggestions
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {analysis.suggestions.map((s, i) => (
                    <div
                      key={i}
                      style={{
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border)',
                        borderLeft: `3px solid ${s.priority === 'high' ? '#ef4444' : '#4f46e5'}`,
                        borderRadius: 8,
                        padding: '10px 12px',
                        fontSize: 12.5,
                      }}
                    >
                      <div style={{ fontWeight: 600, marginBottom: 3 }}>
                        [{s.category}] {s.title}
                      </div>
                      <div style={{ color: 'var(--text-secondary)', lineHeight: 1.5 }}>{s.detail}</div>
                      {s.exampleRewrite && (
                        <div
                          style={{
                            marginTop: 6,
                            padding: '6px 9px',
                            background: 'var(--bg-surface)',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontStyle: 'italic',
                            color: 'var(--accent-text)',
                          }}
                        >
                          Example: {s.exampleRewrite}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RESUME BUILDER */}
      {tab === 'builder' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div className="segmented">
              {[
                { id: 'modern', label: 'Modern Indigo' },
                { id: 'classic', label: 'Classic Serif' },
                { id: 'minimal', label: 'Minimal Teal' },
              ].map((t) => (
                <button key={t.id} className={`seg-btn ${template === t.id ? 'active' : ''}`} onClick={() => setTemplate(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary" onClick={handleSaveBuilder}>
                <Save size={14} />
                Save Resume
              </button>
              <button className="btn btn-secondary" disabled={exporting} onClick={() => handleExport('docx')}>
                <FileType2 size={14} />
                Export Word (.docx)
              </button>
              <button className="btn btn-primary" disabled={exporting} onClick={() => handleExport('pdf')}>
                <Download size={14} />
                Export PDF
              </button>
            </div>
          </div>

          <div className="resume-builder-grid">
            {/* Form Editor */}
            <div className="panel-card" style={{ maxHeight: 740, overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Full Name</label>
                  <input value={resumeDraft.fullName} onChange={(e) => setResumeDraft((d) => ({ ...d, fullName: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Headline / Target Role</label>
                  <input value={resumeDraft.headline} onChange={(e) => setResumeDraft((d) => ({ ...d, headline: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Email</label>
                  <input value={resumeDraft.email} onChange={(e) => setResumeDraft((d) => ({ ...d, email: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Phone</label>
                  <input value={resumeDraft.phone} onChange={(e) => setResumeDraft((d) => ({ ...d, phone: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Location</label>
                  <input value={resumeDraft.location} onChange={(e) => setResumeDraft((d) => ({ ...d, location: e.target.value }))} />
                </div>
                <div className="field">
                  <label>LinkedIn</label>
                  <input value={resumeDraft.linkedin} onChange={(e) => setResumeDraft((d) => ({ ...d, linkedin: e.target.value }))} />
                </div>
              </div>
              <div className="field">
                <label>GitHub / Portfolio</label>
                <input value={resumeDraft.github} onChange={(e) => setResumeDraft((d) => ({ ...d, github: e.target.value }))} />
              </div>
              <div className="field">
                <label>Professional Summary</label>
                <textarea className="ocr-output-box" style={{ minHeight: 75, fontFamily: 'inherit' }} value={resumeDraft.summary} onChange={(e) => setResumeDraft((d) => ({ ...d, summary: e.target.value }))} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '10px 0 8px' }}>
                <strong style={{ fontSize: 13 }}>Experience</strong>
                <button
                  className="btn btn-sm btn-soft"
                  onClick={() =>
                    setResumeDraft((d) => ({ ...d, experience: [...d.experience, { role: '', company: '', period: '', highlights: '' }] }))
                  }
                >
                  <Plus size={12} /> Add Role
                </button>
              </div>
              {resumeDraft.experience.map((exp, i) => (
                <div key={i} style={{ padding: 10, background: 'var(--bg-subtle)', borderRadius: 8, marginBottom: 10, border: '1px solid var(--border)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <input className="tag-add-input" style={{ width: '100%', borderStyle: 'solid', borderRadius: 6, padding: 6 }} placeholder="Role" value={exp.role} onChange={(e) => {
                      const next = [...resumeDraft.experience]; next[i] = { ...next[i], role: e.target.value }; setResumeDraft((d) => ({ ...d, experience: next }));
                    }} />
                    <input className="tag-add-input" style={{ width: '100%', borderStyle: 'solid', borderRadius: 6, padding: 6 }} placeholder="Company" value={exp.company} onChange={(e) => {
                      const next = [...resumeDraft.experience]; next[i] = { ...next[i], company: e.target.value }; setResumeDraft((d) => ({ ...d, experience: next }));
                    }} />
                  </div>
                  <input className="tag-add-input" style={{ width: '100%', borderStyle: 'solid', borderRadius: 6, padding: 6, marginTop: 6 }} placeholder="Period (e.g. 2024 – Present)" value={exp.period} onChange={(e) => {
                    const next = [...resumeDraft.experience]; next[i] = { ...next[i], period: e.target.value }; setResumeDraft((d) => ({ ...d, experience: next }));
                  }} />
                  <textarea className="ocr-output-box" style={{ minHeight: 72, marginTop: 6, fontFamily: 'inherit', fontSize: 12 }} placeholder="One achievement bullet per line..." value={exp.highlights} onChange={(e) => {
                    const next = [...resumeDraft.experience]; next[i] = { ...next[i], highlights: e.target.value }; setResumeDraft((d) => ({ ...d, experience: next }));
                  }} />
                </div>
              ))}

              <div className="field">
                <label>Skills (comma-separated)</label>
                <input value={resumeDraft.skills} onChange={(e) => setResumeDraft((d) => ({ ...d, skills: e.target.value }))} />
              </div>
            </div>

            {/* Live Template Preview */}
            <div className="resume-preview-paper" style={{ fontFamily: template === 'classic' ? 'Georgia, serif' : 'var(--font-sans)' }}>
              <div
                style={{
                  background: template === 'modern' ? '#4F46E5' : '#FFFFFF',
                  color: template === 'modern' ? '#FFFFFF' : '#18181B',
                  padding: template === 'modern' ? '26px 28px' : '28px 28px 14px',
                  textAlign: template === 'classic' ? 'center' : 'left',
                  borderBottom: template === 'modern' ? 'none' : template === 'classic' ? '2px solid #1F2937' : '1px solid #E4E4E7',
                }}
              >
                <div style={{ fontSize: 22, fontWeight: 700 }}>{resumeDraft.fullName || 'Your Name'}</div>
                <div style={{ fontSize: 12.5, opacity: 0.9, color: template === 'minimal' ? '#0F766E' : undefined }}>
                  {resumeDraft.headline}
                </div>
                <div style={{ fontSize: 10, opacity: 0.8, marginTop: 6 }}>
                  {[resumeDraft.email, resumeDraft.phone, resumeDraft.location, resumeDraft.linkedin, resumeDraft.github].filter(Boolean).join('  •  ')}
                </div>
              </div>
              <div style={{ padding: '20px 28px 28px' }}>
                {resumeDraft.summary && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: accentColor, borderBottom: `1px solid ${template === 'modern' ? '#C7D2FE' : '#D4D4D8'}`, paddingBottom: 3, marginBottom: 6 }}>
                      PROFESSIONAL SUMMARY
                    </div>
                    <div style={{ fontSize: 11.2, color: '#27272A' }}>{resumeDraft.summary}</div>
                  </div>
                )}
                {resumeDraft.experience.some((e) => e.role || e.company) && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: accentColor, borderBottom: `1px solid ${template === 'modern' ? '#C7D2FE' : '#D4D4D8'}`, paddingBottom: 3, marginBottom: 6 }}>
                      EXPERIENCE
                    </div>
                    {resumeDraft.experience.map((e, i) => (
                      <div key={i} style={{ marginBottom: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 11.5 }}>
                          <span>{e.role}{e.company ? ` — ${e.company}` : ''}</span>
                          <span style={{ color: '#71717A', fontWeight: 400 }}>{e.period}</span>
                        </div>
                        <ul style={{ margin: '4px 0 0', paddingLeft: 16, fontSize: 10.8, color: '#3F3F46' }}>
                          {String(e.highlights || '').split('\n').filter(Boolean).map((h, hi) => (
                            <li key={hi}>{h.replace(/^[-*•]\s*/, '')}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
                {resumeDraft.projects.some((p) => p.name) && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: accentColor, borderBottom: `1px solid ${template === 'modern' ? '#C7D2FE' : '#D4D4D8'}`, paddingBottom: 3, marginBottom: 6 }}>
                      PROJECTS
                    </div>
                    {resumeDraft.projects.map((p, i) => (
                      <div key={i} style={{ marginBottom: 6 }}>
                        <strong style={{ fontSize: 11.2 }}>{p.name}</strong> <span style={{ color: '#71717A', fontSize: 10.5 }}>({p.tech})</span>
                        <div style={{ fontSize: 10.8, color: '#3F3F46' }}>{p.description}</div>
                      </div>
                    ))}
                  </div>
                )}
                {resumeDraft.education.some((e) => e.school || e.degree) && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: accentColor, borderBottom: `1px solid ${template === 'modern' ? '#C7D2FE' : '#D4D4D8'}`, paddingBottom: 3, marginBottom: 6 }}>
                      EDUCATION
                    </div>
                    {resumeDraft.education.map((e, i) => (
                      <div key={i} style={{ fontSize: 11 }}>
                        <strong>{e.degree}</strong> — {e.school} <span style={{ color: '#71717A' }}>({e.year}) {e.gpa ? `• GPA ${e.gpa}` : ''}</span>
                      </div>
                    ))}
                  </div>
                )}
                {resumeDraft.skills && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: accentColor, borderBottom: `1px solid ${template === 'modern' ? '#C7D2FE' : '#D4D4D8'}`, paddingBottom: 3, marginBottom: 6 }}>
                      TECHNICAL SKILLS
                    </div>
                    <div style={{ fontSize: 11, color: '#27272A' }}>{resumeDraft.skills}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SAVED RESUMES */}
      {tab === 'saved' && (
        <div className="panel-card">
          {savedResumes.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
              No saved resumes yet. Build one in Resume Builder and click Save Resume.
            </div>
          ) : (
            <table className="recent-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Template</th>
                  <th>ATS Score</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedResumes.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.title}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.template}</td>
                    <td>{r.atsScore !== null && r.atsScore !== undefined ? `${r.atsScore}/100` : '—'}</td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => {
                          setResumeDraft(r.data || EMPTY_RESUME);
                          setTemplate(r.template || 'modern');
                          setEditingId(r.id);
                          setTab('builder');
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-sm btn-danger-ghost"
                        onClick={async () => {
                          await api.deleteResume(r.id);
                          await loadSaved();
                          onToast('Resume deleted');
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

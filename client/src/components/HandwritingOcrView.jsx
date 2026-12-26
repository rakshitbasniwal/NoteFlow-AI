import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eraser,
  FilePlus2,
  FileText,
  FileType2,
  Languages,
  Loader2,
  RotateCcw,
  ScanLine,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { api } from '../services/api.js';
import { preprocessImageToDataUrl } from '../utils/helpers.js';
import { loadPdfDocument, renderPdfPageToDataUrl } from '../utils/pdfClient.js';

export default function HandwritingOcrView({ settings, onSaveToStudyWorkspace, onOpenSettings, onUpdateSettings, onToast, onActivityChanged }) {
  const [inputMode, setInputMode] = useState('upload'); // 'upload' | 'pdf' | 'draw'
  const [lang, setLang] = useState('eng'); // 'eng' | 'hin' | 'eng+hin'
  const [psm, setPsm] = useState('6'); // '6' uniform block | '3' auto
  const [quickKey, setQuickKey] = useState('');
  const [testingKey, setTestingKey] = useState(false);

  const hasCloudVision = Boolean(
    (settings?.ocrProvider === 'gemini' && settings?.ocrApiKey) ||
    (settings?.aiProvider === 'gemini' && settings?.aiApiKey) ||
    (settings?.ocrProvider === 'openai' && settings?.ocrApiKey) ||
    (settings?.aiProvider === 'openai' && settings?.aiApiKey)
  );

  const [rawImageUrl, setRawImageUrl] = useState(null);
  const [processedUrl, setProcessedUrl] = useState(null);
  const [fileName, setFileName] = useState('handwritten-note.png');
  const [pdfFile, setPdfFile] = useState(null);
  const [enhanceOpts, setEnhanceOpts] = useState({
    grayscale: true,
    contrast: 120,
    brightness: 105,
    threshold: 0,
    removeShadows: true,
    removeLines: false,
    adaptiveBinarize: false,
    maxDim: 1600,
  });

  // Canvas drawing
  const canvasRef = useRef(null);
  const drawRef = useRef(false);
  const [penColor, setPenColor] = useState('#111827');
  const [penSize, setPenSize] = useState(4);
  const [isEraser, setIsEraser] = useState(false);
  const [hasDrawing, setHasDrawing] = useState(false);

  // Results
  const [scanning, setScanning] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrMeta, setOcrMeta] = useState(null);
  const [noteTitle, setNoteTitle] = useState('Digitized Handwritten Note');
  const [exporting, setExporting] = useState(false);

  const imgRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (inputMode === 'draw' && canvasRef.current && !hasDrawing) {
      const ctx = canvasRef.current.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  }, [inputMode]);

  useEffect(() => {
    if (imgRef.current && rawImageUrl) {
      setProcessedUrl(preprocessImageToDataUrl(imgRef.current, enhanceOpts));
    }
  }, [rawImageUrl, enhanceOpts]);

  const loadFile = (file) => {
    if (!file) return;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setInputMode('pdf');
      setPdfFile(file);
      setFileName(file.name);
      setNoteTitle(file.name.replace(/\.pdf$/i, ''));
      // Preview first page
      loadPdfDocument(file)
        .then((doc) => renderPdfPageToDataUrl(doc, 1, { scale: 1.4, format: 'image/png' }))
        .then((res) => setRawImageUrl(res.dataUrl))
        .catch(() => {});
      return;
    }
    if (!file.type.startsWith('image/')) {
      onToast('Upload an image (PNG, JPG, WebP) or a handwritten PDF.', 'error');
      return;
    }
    setInputMode('upload');
    setFileName(file.name);
    setNoteTitle(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        imgRef.current = img;
        setRawImageUrl(reader.result);
        setProcessedUrl(preprocessImageToDataUrl(img, enhanceOpts));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const getCoords = (e) => {
    const c = canvasRef.current;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const drawStart = (e) => {
    const c = canvasRef.current;
    const ctx = c.getContext('2d');
    const { x, y } = getCoords(e);
    drawRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.strokeStyle = isEraser ? '#FFFFFF' : penColor;
    ctx.lineWidth = isEraser ? penSize * 4 : penSize;
    setHasDrawing(true);
  };
  const drawMove = (e) => {
    if (!drawRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const loadSample = () => {
    const c = canvasRef.current;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1;
    for (let y = 55; y < c.height - 20; y += 44) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(c.width - 20, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('Database Indexing Notes', 32, 46);
    ctx.font = '22px Georgia, serif';
    ctx.fillText('- B-Tree index enables fast range queries.', 32, 92);
    ctx.fillText('- Hash index gives O(1) exact lookups.', 32, 136);
    ctx.fillText('- Composite index order matters!', 32, 180);
    ctx.fillText('- Tradeoff: faster reads, slower writes.', 32, 224);
    setHasDrawing(true);
    setNoteTitle('Database Indexing Notes');
    setFileName('sample-db-notes.png');
  };

  const runOCR = async (overrideSettings = null) => {
    const activeSettings = overrideSettings || settings;
    const useCloudOriginal = Boolean(
      (activeSettings?.ocrProvider === 'gemini' && (activeSettings?.ocrApiKey || activeSettings?.aiApiKey)) ||
      (activeSettings?.aiProvider === 'gemini' && activeSettings?.aiApiKey) ||
      (activeSettings?.ocrProvider === 'openai' && (activeSettings?.ocrApiKey || activeSettings?.aiApiKey)) ||
      (activeSettings?.aiProvider === 'openai' && activeSettings?.aiApiKey)
    );
    setScanning(true);
    setProgressMsg(useCloudOriginal ? 'Reading handwriting with Vision AI...' : 'Running Local Tesseract OCR...');
    try {
      if (inputMode === 'pdf') {
        if (!pdfFile) {
          onToast('Upload a handwritten PDF first.', 'error');
          setScanning(false);
          return;
        }
        const pdfDoc = await loadPdfDocument(pdfFile);
        const total = Math.min(pdfDoc.numPages, 8);
        const combined = [];
        let avgConf = 0;
        let lastEngine = '';
        for (let i = 1; i <= total; i++) {
          setProgressMsg(`Recognizing page ${i} of ${total}...`);
          const rendered = await renderPdfPageToDataUrl(pdfDoc, i, { scale: 1.5, format: 'image/png' });
          const res = await api.recognizeHandwriting(
            { imageDataUrl: rendered.dataUrl, fileName: `${pdfFile.name}-p${i}.png`, lang, psm, skipLog: i > 1 },
            activeSettings
          );
          combined.push(`## Page ${i}\n${res.text}`);
          avgConf += res.confidence || 0;
          lastEngine = res.engine;
        }
        const finalText = combined.join('\n\n');
        setOcrText(finalText);
        setOcrMeta({
          confidence: Math.round((avgConf / total) * 10) / 10,
          engine: lastEngine,
          language: lang === 'hin' ? 'Hindi' : lang === 'eng+hin' ? 'English + Hindi' : 'English',
          wordCount: finalText.split(/\s+/).filter(Boolean).length,
          sourceImageUrl: null,
        });
        onToast(`Recognized ${total} PDF page(s)!`, 'success');
      } else {
        // Vision LLMs read ORIGINAL full-color photos far better than harsh B&W binarization!
        const dataUrl =
          inputMode === 'draw'
            ? canvasRef.current?.toDataURL('image/png')
            : useCloudOriginal
              ? rawImageUrl
              : processedUrl || rawImageUrl;
        if (!dataUrl || (inputMode === 'draw' && !hasDrawing)) {
          onToast('Upload an image or draw on the canvas first.', 'error');
          setScanning(false);
          return;
        }
        const res = await api.recognizeHandwriting({ imageDataUrl: dataUrl, fileName, lang, psm }, activeSettings);
        setOcrText(res.text || '');
        setOcrMeta(res);
        if (res.lowConfidenceWarning) {
          onToast(`Low confidence (${res.confidence}%). Connect Gemini Vision below for accurate cursive handwriting OCR.`, 'error');
        } else {
          onToast(`Extracted ${res.wordCount} words (${res.confidence}% confidence)`, 'success');
        }
      }
      onActivityChanged?.();
    } catch (err) {
      onToast(err.message || 'OCR recognition failed.', 'error');
    } finally {
      setScanning(false);
      setProgressMsg('');
    }
  };

  const handleQuickConnectGemini = async () => {
    const key = quickKey.trim();
    if (!key) return onToast('Paste your Gemini API key first.', 'error');
    setTestingKey(true);
    try {
      await api.testOcrKey('gemini', key);
      const next = {
        ...settings,
        aiProvider: 'gemini',
        aiApiKey: key,
        ocrProvider: 'gemini',
        ocrApiKey: key,
      };
      onUpdateSettings?.(next);
      setQuickKey('');
      onToast('Gemini Vision connected! Re-scanning your image now...', 'success');
      if (rawImageUrl || pdfFile || hasDrawing) {
        await runOCR(next);
      }
    } catch (err) {
      onToast(err.message || 'Key validation failed.', 'error');
    } finally {
      setTestingKey(false);
    }
  };

  const handleExport = async (format) => {
    if (!ocrText.trim()) return;
    setExporting(true);
    try {
      const filename = await api.exportDocument(format, {
        title: noteTitle || 'Handwritten OCR Output',
        content: ocrText,
        tags: ['Handwriting OCR', lang.toUpperCase()],
      });
      onToast(`Exported ${filename}`, 'success');
    } catch (err) {
      onToast(err.message || 'Export failed', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="module-container">
      <div className="module-header">
        <div>
          <h1>
            <ScanLine size={24} style={{ color: '#0ea5e9' }} />
            Handwriting OCR Studio
          </h1>
          <p>Convert handwritten note photos, multi-page scanned PDFs, and drawings into editable text — English &amp; Hindi supported.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 10px' }}>
            <Languages size={14} style={{ color: 'var(--accent)' }} />
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              style={{ border: 'none', background: 'transparent', fontSize: 12.5, outline: 'none', fontWeight: 500 }}
            >
              <option value="eng">English (eng)</option>
              <option value="hin">Hindi / हिन्दी (hin)</option>
              <option value="eng+hin">English + Hindi</option>
            </select>
          </div>
          <div className="segmented">
            <button className={`seg-btn ${inputMode === 'upload' ? 'active' : ''}`} onClick={() => setInputMode('upload')}>Image</button>
            <button className={`seg-btn ${inputMode === 'pdf' ? 'active' : ''}`} onClick={() => setInputMode('pdf')}>PDF OCR</button>
            <button className={`seg-btn ${inputMode === 'draw' ? 'active' : ''}`} onClick={() => setInputMode('draw')}>Draw Pad</button>
          </div>
        </div>
      </div>

      {/* Side-by-Side Original & Extracted Text */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, alignItems: 'start' }}>
        <div className="panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Original Source</h3>
            {(rawImageUrl || pdfFile) && inputMode !== 'draw' && (
              <button className="btn btn-sm btn-ghost" onClick={() => fileInputRef.current?.click()}>
                Change File
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            hidden
            accept="image/*,.pdf,application/pdf"
            onChange={(e) => loadFile(e.target.files?.[0])}
          />

          {inputMode === 'draw' ? (
            <>
              <div className="canvas-wrap">
                <canvas
                  ref={canvasRef}
                  width={680}
                  height={330}
                  className="draw-canvas"
                  onMouseDown={drawStart}
                  onMouseMove={drawMove}
                  onMouseUp={() => (drawRef.current = false)}
                  onMouseLeave={() => (drawRef.current = false)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {['#111827', '#1d4ed8', '#4f46e5'].map((c) => (
                    <button key={c} onClick={() => { setIsEraser(false); setPenColor(c); }} style={{ width: 22, height: 22, borderRadius: '50%', background: c, border: !isEraser && penColor === c ? '2px solid var(--accent)' : '2px solid transparent' }} />
                  ))}
                  <button className={`btn btn-sm ${isEraser ? 'btn-soft' : 'btn-secondary'}`} onClick={() => setIsEraser((v) => !v)}>
                    <Eraser size={13} />
                  </button>
                  <input type="range" min="2" max="10" value={penSize} onChange={(e) => setPenSize(Number(e.target.value))} style={{ width: 64 }} />
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-sm btn-soft" onClick={loadSample}>
                    <Sparkles size={12} /> Sample Note
                  </button>
                  <button
                    className="btn btn-sm btn-secondary"
                    onClick={() => {
                      const ctx = canvasRef.current.getContext('2d');
                      ctx.fillStyle = '#FFFFFF';
                      ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                      setHasDrawing(false);
                    }}
                  >
                    <RotateCcw size={12} /> Clear
                  </button>
                </div>
              </div>
            </>
          ) : !rawImageUrl ? (
            <div
              className="dropzone"
              style={{ padding: '64px 24px' }}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                loadFile(e.dataTransfer.files?.[0]);
              }}
            >
              <Upload size={30} style={{ color: 'var(--accent)', marginBottom: 10 }} />
              <div style={{ fontWeight: 600 }}>
                {inputMode === 'pdf' ? 'Drop a handwritten / scanned PDF' : 'Drop handwritten image here'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                PNG, JPG, WebP, BMP, or multi-page PDF
              </div>
            </div>
          ) : (
            <>
              <div className="preview-img-box" style={{ maxHeight: 380 }}>
                <img
                  src={inputMode === 'pdf' || hasCloudVision ? rawImageUrl : processedUrl || rawImageUrl}
                  alt="Source note preview"
                  style={{ maxHeight: 360 }}
                />
              </div>
              {hasCloudVision && inputMode === 'upload' && (
                <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 8, background: 'var(--success-soft)', color: 'var(--success)', fontSize: 12, fontWeight: 500 }}>
                  Vision AI active — sending clean original color photo for maximum handwriting accuracy.
                </div>
              )}
              {inputMode === 'upload' && !hasCloudVision && (
                <div style={{ marginTop: 12, padding: 12, background: 'var(--bg-subtle)', borderRadius: 10, border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <SlidersHorizontal size={13} style={{ color: 'var(--accent)' }} />
                      Smart Preprocessing Controls
                    </span>
                    <button
                      className="btn btn-sm btn-soft"
                      onClick={() =>
                        setEnhanceOpts({
                          grayscale: true,
                          contrast: 145,
                          brightness: 110,
                          threshold: 0,
                          removeShadows: true,
                          removeLines: true,
                          adaptiveBinarize: true,
                          maxDim: 1500,
                        })
                      }
                    >
                      <Sparkles size={11} /> Auto-Clean Notebook
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px', fontSize: 12, marginBottom: 6 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={enhanceOpts.removeShadows} onChange={(e) => setEnhanceOpts((o) => ({ ...o, removeShadows: e.target.checked }))} />
                      Remove Shadows
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={enhanceOpts.removeLines} onChange={(e) => setEnhanceOpts((o) => ({ ...o, removeLines: e.target.checked }))} />
                      Remove Ruled Lines
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={enhanceOpts.adaptiveBinarize} onChange={(e) => setEnhanceOpts((o) => ({ ...o, adaptiveBinarize: e.target.checked, threshold: e.target.checked ? 0 : o.threshold }))} />
                      Adaptive Crisp B&amp;W
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={enhanceOpts.grayscale} onChange={(e) => setEnhanceOpts((o) => ({ ...o, grayscale: e.target.checked }))} />
                      Grayscale Ink Boost
                    </label>
                  </div>
                  <div className="slider-row">
                    <span style={{ width: 70 }}>Contrast</span>
                    <input type="range" min="80" max="240" value={enhanceOpts.contrast} onChange={(e) => setEnhanceOpts((o) => ({ ...o, contrast: Number(e.target.value) }))} />
                    <span>{enhanceOpts.contrast}%</span>
                  </div>
                  <div className="slider-row">
                    <span style={{ width: 70 }}>Page Mode</span>
                    <select
                      value={psm}
                      onChange={(e) => setPsm(e.target.value)}
                      style={{ flex: 1, padding: '4px 6px', fontSize: 11.5, borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg-surface)' }}
                    >
                      <option value="6">Uniform Text Block (Best for notes)</option>
                      <option value="3">Auto Segmentation (Multi-column/forms)</option>
                    </select>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                    Tip: Tesseract works best on printed/block text. For cursive handwriting, connect <strong>Gemini Vision</strong> in Settings for 95%+ accuracy.
                  </div>
                </div>
              )}
            </>
          )}

          <button className="btn btn-primary" style={{ width: '100%', padding: 11, marginTop: 14 }} disabled={scanning} onClick={() => runOCR()}>
            {scanning ? <Loader2 size={15} className="spin" /> : <ScanLine size={15} />}
            {scanning ? progressMsg || 'Recognizing...' : `Extract Digital Text (${lang.toUpperCase()})`}
          </button>
        </div>

        {/* Right Extracted Text Editor */}
        <div className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Extracted &amp; Editable Text</h3>
            {ocrMeta && (
              <span
                className={`source-badge ${ocrMeta.confidence >= 75 ? 'green' : 'amber'}`}
                style={ocrMeta.confidence < 50 ? { background: 'var(--danger-soft)', color: 'var(--danger)' } : undefined}
              >
                {ocrMeta.confidence >= 75 ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                {ocrMeta.confidence}% Confidence &bull; {ocrMeta.language}
              </span>
            )}
          </div>

          {ocrMeta?.provider === 'tesseract' && ocrMeta.confidence < 65 && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--warning-soft)',
                border: '1px solid rgba(217, 119, 6, 0.35)',
                fontSize: 12,
                lineHeight: 1.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div>
                <strong style={{ color: 'var(--warning)' }}>
                  Why accuracy is {ocrMeta.confidence}%:
                </strong>{' '}
                Local Tesseract <strong>cannot read cursive handwriting on ruled paper</strong> — it only works accurately on printed/typed text.
                Connect a <strong>free Gemini Vision API key</strong> (<a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)', fontWeight: 600 }}>get one in 20 sec</a>) to read cursive English &amp; Hindi notes accurately:
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="password"
                  value={quickKey}
                  onChange={(e) => setQuickKey(e.target.value)}
                  placeholder="Paste AIza... Gemini API Key"
                  style={{
                    flex: 1,
                    minWidth: 190,
                    padding: '6px 10px',
                    borderRadius: 7,
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-surface)',
                    fontSize: 12,
                  }}
                />
                <button className="btn btn-sm btn-primary" disabled={testingKey || !quickKey.trim()} onClick={handleQuickConnectGemini}>
                  {testingKey ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                  Verify &amp; Re-scan
                </button>
                {onOpenSettings && (
                  <button className="btn btn-sm btn-secondary" onClick={onOpenSettings}>
                    <Settings size={12} /> Settings
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="field" style={{ marginBottom: 0 }}>
            <input type="text" value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Document title" />
          </div>

          <textarea
            className="ocr-output-box"
            style={{ minHeight: 340 }}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder="Recognized text will appear here side-by-side with your original note. Edit any corrections freely before exporting..."
          />

          {ocrMeta && (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Engine: <strong>{ocrMeta.engine}</strong> &bull; {ocrMeta.wordCount} words
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              className="btn btn-primary"
              disabled={!ocrText.trim()}
              onClick={() =>
                onSaveToStudyWorkspace({
                  title: noteTitle,
                  text: ocrText,
                  sourceImageUrl: ocrMeta?.sourceImageUrl || null,
                  sourceMeta: ocrMeta,
                })
              }
            >
              <FilePlus2 size={14} />
              Open in Study Workspace
            </button>
            <button className="btn btn-secondary" disabled={!ocrText.trim() || exporting} onClick={() => handleExport('pdf')}>
              <Download size={13} /> PDF
            </button>
            <button className="btn btn-secondary" disabled={!ocrText.trim() || exporting} onClick={() => handleExport('docx')}>
              <FileType2 size={13} /> DOCX
            </button>
            <button className="btn btn-secondary" disabled={!ocrText.trim() || exporting} onClick={() => handleExport('txt')}>
              <FileText size={13} /> TXT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  FilePlus2,
  Image as ImageIcon,
  Loader2,
  PenTool,
  RotateCcw,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../services/api.js';
import { preprocessImageToDataUrl } from '../utils/helpers.js';

export default function HandwritingScannerModal({
  isOpen,
  onClose,
  settings,
  hasActiveNote,
  onCreateNoteFromOCR,
  onInsertIntoActiveNote,
  onToast,
}) {
  const [tab, setTab] = useState('upload'); // 'upload' | 'draw'
  const [dragOver, setDragOver] = useState(false);
  const [rawImageUrl, setRawImageUrl] = useState(null);
  const [processedUrl, setProcessedUrl] = useState(null);
  const [fileName, setFileName] = useState('handwritten-note.png');
  const [enhanceOpts, setEnhanceOpts] = useState({
    grayscale: true,
    contrast: 130,
    brightness: 108,
    threshold: 0,
  });

  // Drawing canvas state
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const [penColor, setPenColor] = useState('#111827');
  const [penSize, setPenSize] = useState(4);
  const [isEraser, setIsEraser] = useState(false);
  const [hasDrawing, setHasDrawing] = useState(false);

  // OCR result state
  const [scanning, setScanning] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [ocrMeta, setOcrMeta] = useState(null);
  const [noteTitle, setNoteTitle] = useState('');

  const fileInputRef = useRef(null);
  const imgObjRef = useRef(null);

  // Initialize white canvas when draw tab opens
  useEffect(() => {
    if (!isOpen || tab !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!hasDrawing) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }, [isOpen, tab]);

  // Re-run preprocessing whenever sliders change
  useEffect(() => {
    if (!imgObjRef.current || !rawImageUrl) return;
    const out = preprocessImageToDataUrl(imgObjRef.current, enhanceOpts);
    setProcessedUrl(out);
  }, [rawImageUrl, enhanceOpts]);

  // Allow pasting screenshots/images directly
  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (e) => {
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            loadImageFile(file);
            setTab('upload');
            onToast('Image pasted from clipboard');
          }
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen]);

  if (!isOpen) return null;

  const loadImageFile = (file) => {
    if (!file || !file.type.startsWith('image/')) {
      onToast('Please choose an image file (PNG, JPG, WebP, BMP).', 'error');
      return;
    }
    setFileName(file.name || 'handwritten-note.png');
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result;
      const img = new Image();
      img.onload = () => {
        imgObjRef.current = img;
        setRawImageUrl(url);
        setProcessedUrl(preprocessImageToDataUrl(img, enhanceOpts));
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasCoords(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isEraser ? '#FFFFFF' : penColor;
    ctx.lineWidth = isEraser ? penSize * 4 : penSize;
    setHasDrawing(true);
  };

  const moveDraw = (e) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawing(false);
  };

  const drawSampleNote = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Light notebook lines
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1;
    for (let y = 55; y < canvas.height - 20; y += 44) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(canvas.width - 20, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText('Operating Systems - Lecture 7', 34, 48);
    ctx.font = '23px "Segoe Print", "Comic Sans MS", Georgia, serif';
    ctx.fillText('Virtual Memory & Paging:', 34, 92);
    ctx.fillText('- Logical addresses map via page table.', 34, 136);
    ctx.fillText('- TLB caches recent page translations.', 34, 180);
    ctx.fillText('- Page fault loads frame from disk.', 34, 224);
    ctx.fillText('Goal: minimize disk thrashing!', 34, 268);
    setHasDrawing(true);
    setFileName('sample-os-lecture.png');
    setNoteTitle('Operating Systems — Lecture 7');
  };

  const runOCR = async () => {
    let dataUrl = null;
    if (tab === 'upload') {
      dataUrl = processedUrl || rawImageUrl;
      if (!dataUrl) {
        onToast('Upload or paste a handwritten note image first.', 'error');
        return;
      }
    } else {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawing) {
        onToast('Draw some text or load the sample note first.', 'error');
        return;
      }
      dataUrl = canvas.toDataURL('image/png');
    }

    setScanning(true);
    try {
      const result = await api.recognizeHandwriting({ imageDataUrl: dataUrl, fileName }, settings);
      setOcrText(result.text || '');
      setOcrMeta(result);
      if (!noteTitle) {
        const firstLine = (result.text || '').split('\n').find((l) => l.trim());
        setNoteTitle(firstLine ? firstLine.slice(0, 56).replace(/^#+\s*/, '') : 'Scanned Note');
      }
      onToast(
        result.text
          ? `Recognized ${result.wordCount} words via ${result.engine}`
          : 'No readable text detected — try boosting contrast.',
        result.text ? 'success' : 'error'
      );
    } catch (err) {
      onToast(err.message || 'OCR recognition failed.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveAsNew = () => {
    if (!ocrText.trim()) return;
    onCreateNoteFromOCR({
      title: noteTitle.trim() || 'Scanned Handwritten Note',
      text: ocrText,
      sourceImageUrl: ocrMeta?.sourceImageUrl || null,
      sourceMeta: {
        engine: ocrMeta?.engine || 'OCR',
        confidence: ocrMeta?.confidence ?? null,
        fileName: ocrMeta?.fileName || fileName,
      },
    });
    resetAndClose();
  };

  const handleInsertCurrent = () => {
    if (!ocrText.trim()) return;
    onInsertIntoActiveNote({
      text: ocrText,
      sourceImageUrl: ocrMeta?.sourceImageUrl || null,
      sourceMeta: ocrMeta,
    });
    resetAndClose();
  };

  const resetAndClose = () => {
    setOcrText('');
    setOcrMeta(null);
    setNoteTitle('');
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={resetAndClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <ScanLine size={18} style={{ color: 'var(--accent)' }} />
            Handwriting Scanner &amp; OCR Studio
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="segmented">
              <button className={`seg-btn ${tab === 'upload' ? 'active' : ''}`} onClick={() => setTab('upload')}>
                <ImageIcon size={13} />
                Upload Photo
              </button>
              <button className={`seg-btn ${tab === 'draw' ? 'active' : ''}`} onClick={() => setTab('draw')}>
                <PenTool size={13} />
                Draw Note
              </button>
            </div>
            <button className="btn-icon" onClick={resetAndClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className="scanner-grid">
            {/* Left side: Input image or canvas */}
            <div>
              {tab === 'upload' ? (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => loadImageFile(e.target.files?.[0])}
                  />
                  {!rawImageUrl ? (
                    <div
                      className={`dropzone ${dragOver ? 'drag-over' : ''}`}
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        loadImageFile(e.dataTransfer.files?.[0]);
                      }}
                    >
                      <Upload size={28} style={{ color: 'var(--accent)', marginBottom: 10 }} />
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>Drop handwritten note photo here</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        PNG, JPG, WebP, BMP &bull; Click to browse or press Ctrl+V to paste
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="preview-img-box">
                        <img src={processedUrl || rawImageUrl} alt="Preprocessed note preview" />
                      </div>
                      <div
                        style={{
                          marginTop: 12,
                          padding: 12,
                          background: 'var(--bg-subtle)',
                          borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: 12,
                            fontWeight: 600,
                            marginBottom: 6,
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <SlidersHorizontal size={13} style={{ color: 'var(--accent)' }} />
                            Image Preprocessing
                          </span>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              className="btn btn-sm btn-ghost"
                              onClick={() => fileInputRef.current?.click()}
                            >
                              Replace
                            </button>
                            <button
                              className="btn btn-sm btn-ghost"
                              onClick={() =>
                                setEnhanceOpts({ grayscale: true, contrast: 130, brightness: 108, threshold: 0 })
                              }
                            >
                              Reset
                            </button>
                          </div>
                        </div>

                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={enhanceOpts.grayscale}
                            onChange={(e) => setEnhanceOpts((o) => ({ ...o, grayscale: e.target.checked }))}
                          />
                          Grayscale mode (recommended for ink notes)
                        </label>

                        <div className="slider-row">
                          <span style={{ width: 72 }}>Contrast</span>
                          <input
                            type="range"
                            min="60"
                            max="240"
                            value={enhanceOpts.contrast}
                            onChange={(e) => setEnhanceOpts((o) => ({ ...o, contrast: Number(e.target.value) }))}
                          />
                          <span style={{ width: 38, textAlign: 'right' }}>{enhanceOpts.contrast}%</span>
                        </div>
                        <div className="slider-row">
                          <span style={{ width: 72 }}>Brightness</span>
                          <input
                            type="range"
                            min="60"
                            max="170"
                            value={enhanceOpts.brightness}
                            onChange={(e) => setEnhanceOpts((o) => ({ ...o, brightness: Number(e.target.value) }))}
                          />
                          <span style={{ width: 38, textAlign: 'right' }}>{enhanceOpts.brightness}%</span>
                        </div>
                        <div className="slider-row">
                          <span style={{ width: 72 }}>Threshold</span>
                          <input
                            type="range"
                            min="0"
                            max="220"
                            step="5"
                            value={enhanceOpts.threshold}
                            onChange={(e) => setEnhanceOpts((o) => ({ ...o, threshold: Number(e.target.value) }))}
                          />
                          <span style={{ width: 38, textAlign: 'right' }}>
                            {enhanceOpts.threshold === 0 ? 'Off' : enhanceOpts.threshold}
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="canvas-wrap">
                    <canvas
                      ref={canvasRef}
                      width={700}
                      height={340}
                      className="draw-canvas"
                      onMouseDown={startDraw}
                      onMouseMove={moveDraw}
                      onMouseUp={endDraw}
                      onMouseLeave={endDraw}
                      onTouchStart={startDraw}
                      onTouchMove={moveDraw}
                      onTouchEnd={endDraw}
                    />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginTop: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {['#111827', '#1D4ED8', '#4F46E5'].map((c) => (
                        <button
                          key={c}
                          onClick={() => {
                            setIsEraser(false);
                            setPenColor(c);
                          }}
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            background: c,
                            border: !isEraser && penColor === c ? '2px solid var(--accent)' : '2px solid transparent',
                            outline: !isEraser && penColor === c ? '2px solid var(--bg-surface)' : 'none',
                          }}
                          title="Pen color"
                        />
                      ))}
                      <button
                        className={`btn btn-sm ${isEraser ? 'btn-soft' : 'btn-secondary'}`}
                        onClick={() => setIsEraser((v) => !v)}
                        title="Eraser"
                      >
                        <Eraser size={13} />
                      </button>
                      <input
                        type="range"
                        min="2"
                        max="10"
                        value={penSize}
                        onChange={(e) => setPenSize(Number(e.target.value))}
                        style={{ width: 68, accentColor: 'var(--accent)' }}
                        title="Stroke width"
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-soft" onClick={drawSampleNote}>
                        <Sparkles size={12} />
                        Load Sample
                      </button>
                      <button className="btn btn-sm btn-secondary" onClick={clearCanvas}>
                        <RotateCcw size={12} />
                        Clear
                      </button>
                    </div>
                  </div>
                </>
              )}

              <button
                className="btn btn-primary"
                onClick={runOCR}
                disabled={scanning}
                style={{ width: '100%', marginTop: 14, padding: '10px 14px' }}
              >
                {scanning ? <Loader2 size={15} className="spin" /> : <ScanLine size={15} />}
                {scanning ? 'Recognizing Handwriting (first local run loads model)...' : 'Recognize Text with OCR'}
              </button>
            </div>

            {/* Right side: Recognized text editor */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>Recognized Text Preview</span>
                {ocrMeta && (
                  <span className="source-badge green">
                    <Check size={11} />
                    {ocrMeta.confidence}% &bull; {(ocrMeta.durationMs / 1000).toFixed(1)}s
                  </span>
                )}
              </div>

              <div className="field" style={{ marginBottom: 2 }}>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title (auto-detected from first line)"
                />
              </div>

              <textarea
                className="ocr-output-box"
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder="Extracted text will appear here. You can edit any words before saving to your library..."
                style={{ flex: 1 }}
              />

              {ocrMeta && (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Engine: <strong>{ocrMeta.engine}</strong> &bull; {ocrMeta.wordCount} words &bull; {ocrMeta.lineCount} lines
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={resetAndClose}>
            Cancel
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {hasActiveNote && (
              <button
                className="btn btn-secondary"
                disabled={!ocrText.trim()}
                onClick={handleInsertCurrent}
              >
                Insert into Current Note
              </button>
            )}
            <button
              className="btn btn-primary"
              disabled={!ocrText.trim()}
              onClick={handleSaveAsNew}
            >
              <FilePlus2 size={14} />
              Create New Note
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Droplet,
  Edit3,
  FileImage,
  FileOutput,
  FileStack,
  FileText,
  FileType2,
  Hash,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Lock,
  Minimize2,
  PenTool,
  RotateCw,
  ScanLine,
  Scissors,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { api, triggerDownload } from '../services/api.js';
import { dataUrlToBlob, loadPdfDocument, renderAllThumbnails, renderPdfPageToDataUrl } from '../utils/pdfClient.js';

const PDF_TOOLS = [
  { id: 'merge', category: 'Organize', title: 'Merge PDF', desc: 'Combine multiple PDFs into one ordered document.', icon: FileStack, color: '#ef4444', accept: '.pdf,application/pdf', multiple: true },
  { id: 'split', category: 'Organize', title: 'Split PDF', desc: 'Split every page or custom ranges into PDFs or ZIP.', icon: Scissors, color: '#f97316', accept: '.pdf,application/pdf' },
  { id: 'organize', category: 'Organize', title: 'Organize Pages', desc: 'Reorder, rotate, or drop pages visually using thumbnails.', icon: LayoutGrid, color: '#ea580c', accept: '.pdf,application/pdf' },
  { id: 'delete-pages', category: 'Organize', title: 'Delete Pages', desc: 'Remove unwanted pages from any PDF cleanly.', icon: Trash2, color: '#e11d48', accept: '.pdf,application/pdf' },
  { id: 'extract-pages', category: 'Organize', title: 'Extract Pages', desc: 'Pull selected page ranges into a fresh PDF.', icon: FileOutput, color: '#db2777', accept: '.pdf,application/pdf' },
  { id: 'rotate', category: 'Organize', title: 'Rotate Pages', desc: 'Rotate all or specific pages by 90°, 180°, or 270°.', icon: RotateCw, color: '#9333ea', accept: '.pdf,application/pdf' },
  { id: 'compress', category: 'Optimize', title: 'Compress PDF', desc: 'Rebuild object streams and shrink PDF bloat.', icon: Minimize2, color: '#10b981', accept: '.pdf,application/pdf' },
  { id: 'pdf-to-word', category: 'Convert', title: 'PDF to Word', desc: 'Convert PDF content into an editable .docx file.', icon: FileType2, color: '#2563eb', accept: '.pdf,application/pdf' },
  { id: 'word-to-pdf', category: 'Convert', title: 'Word to PDF', desc: 'Turn .docx documents into crisp, print-ready PDFs.', icon: FileText, color: '#1d4ed8', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  { id: 'pdf-to-jpg', category: 'Convert', title: 'PDF to JPG', desc: 'Render PDF pages into high-res JPG images (ZIP).', icon: FileImage, color: '#eab308', accept: '.pdf,application/pdf' },
  { id: 'images-to-pdf', category: 'Convert', title: 'JPG to PDF', desc: 'Combine JPG/PNG images into a sized PDF document.', icon: ImagePlus, color: '#ca8a04', accept: 'image/jpeg,image/png,.jpg,.jpeg,.png', multiple: true },
  { id: 'edit', category: 'Edit & Sign', title: 'Edit PDF', desc: 'Add text, highlights, rectangles & edit PDF metadata.', icon: Edit3, color: '#4f46e5', accept: '.pdf,application/pdf' },
  { id: 'sign', category: 'Edit & Sign', title: 'Sign PDF', desc: 'Draw or type a signature and stamp it on any page.', icon: PenTool, color: '#4338ca', accept: '.pdf,application/pdf' },
  { id: 'watermark', category: 'Edit & Sign', title: 'Watermark', desc: 'Stamp custom text watermarks across every page.', icon: Droplet, color: '#0ea5e9', accept: '.pdf,application/pdf' },
  { id: 'page-numbers', category: 'Edit & Sign', title: 'Page Numbers', desc: 'Insert customizable headers or footer page numbers.', icon: Hash, color: '#0284c7', accept: '.pdf,application/pdf' },
  { id: 'protect', category: 'Security', title: 'Protect PDF', desc: 'Encrypt PDFs with password & permission controls.', icon: Lock, color: '#0f172a', accept: '.pdf,application/pdf' },
  { id: 'unlock', category: 'Security', title: 'Unlock PDF', desc: 'Remove password protection using the current password.', icon: Unlock, color: '#334155', accept: '.pdf,application/pdf' },
  { id: 'ocr-pdf', category: 'AI & OCR', title: 'OCR PDF', desc: 'Extract text from scanned PDFs into searchable PDF/TXT.', icon: ScanLine, color: '#7c3aed', accept: '.pdf,application/pdf' },
];

const CATEGORIES = ['All', 'Organize', 'Convert', 'Optimize', 'Edit & Sign', 'Security', 'AI & OCR'];

export default function PdfStudioView({ settings, onToast, onActivityChanged }) {
  const [category, setCategory] = useState('All');
  const [activeTool, setActiveTool] = useState(null);
  const [files, setFiles] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [resultInfo, setResultInfo] = useState(null);

  // Organize / thumbs state
  const [thumbs, setThumbs] = useState([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);

  // Tool options
  const [splitMode, setSplitMode] = useState('every');
  const [splitEveryN, setSplitEveryN] = useState(1);
  const [pageRange, setPageRange] = useState('1');
  const [rotateAngle, setRotateAngle] = useState(90);
  const [compressLevel, setCompressLevel] = useState('balanced');
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmSize, setWmSize] = useState(48);
  const [wmColor, setWmColor] = useState('#4F46E5');
  const [pnPosition, setPnPosition] = useState('bottom-center');
  const [pnFormat, setPnFormat] = useState('page-of-total');
  const [password, setPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);
  const [imgPageSize, setImgPageSize] = useState('A4');
  const [imgOrientation, setImgOrientation] = useState('portrait');
  const [jpgScale, setJpgScale] = useState(1.5);
  const [ocrLang, setOcrLang] = useState('eng');
  const [ocrOutputText, setOcrOutputText] = useState('');

  // Sign & Edit stage
  const [previewPageUrl, setPreviewPageUrl] = useState(null);
  const [previewPageNum, setPreviewPageNum] = useState(1);
  const [previewTotal, setPreviewTotal] = useState(1);
  const [signerName, setSignerName] = useState('');
  const [signReason, setSignReason] = useState('Approved & Signed');
  const [signPos, setSignPos] = useState({ xRatio: 0.56, yRatio: 0.14 });
  const sigCanvasRef = useRef(null);
  const sigDrawingRef = useRef(false);

  const [editMeta, setEditMeta] = useState({ title: '', author: '', subject: '', keywords: '' });
  const [annotations, setAnnotations] = useState([]);
  const [newAnnText, setNewAnnText] = useState('Approved');
  const [newAnnType, setNewAnnType] = useState('text');
  const [newAnnColor, setNewAnnColor] = useState('#4F46E5');

  const inputRef = useRef(null);

  const selectTool = (tool) => {
    setActiveTool(tool);
    setFiles([]);
    setThumbs([]);
    setResultInfo(null);
    setPreviewPageUrl(null);
    setAnnotations([]);
    setOcrOutputText('');
    setPassword('');
    setPageRange('1');
  };

  useEffect(() => {
    if (activeTool?.id === 'sign' && sigCanvasRef.current) {
      const c = sigCanvasRef.current;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
    }
  }, [activeTool?.id]);

  const handleFilesSelected = async (selectedList) => {
    const arr = Array.from(selectedList || []);
    if (!arr.length || !activeTool) return;
    setResultInfo(null);

    if (activeTool.multiple) {
      setFiles((prev) => [...prev, ...arr]);
    } else {
      setFiles([arr[0]]);
      const file = arr[0];

      // Auto-load visual thumbnails / page previews
      if (['organize', 'delete-pages', 'extract-pages'].includes(activeTool.id)) {
        setLoadingThumbs(true);
        try {
          const { totalPages, thumbs: rendered } = await renderAllThumbnails(file, { maxPages: 24, scale: 0.35 });
          setThumbs(rendered);
          setPreviewTotal(totalPages);
        } catch (err) {
          onToast(`Could not render thumbnails: ${err.message}`, 'error');
        } finally {
          setLoadingThumbs(false);
        }
      } else if (activeTool.id === 'sign' || activeTool.id === 'edit') {
        try {
          const pdfDoc = await loadPdfDocument(file);
          setPreviewTotal(pdfDoc.numPages);
          setPreviewPageNum(1);
          const rendered = await renderPdfPageToDataUrl(pdfDoc, 1, { scale: 1.15, format: 'image/png' });
          setPreviewPageUrl(rendered.dataUrl);
          if (activeTool.id === 'edit') {
            const info = await api.inspectPdf(file).catch(() => null);
            if (info) {
              setEditMeta({
                title: info.title || '',
                author: info.author || '',
                subject: info.subject || '',
                keywords: Array.isArray(info.keywords) ? info.keywords.join(', ') : info.keywords || '',
              });
            }
          }
        } catch (err) {
          onToast(`Preview unavailable: ${err.message}`, 'error');
        }
      }
    }
  };

  const changePreviewPage = async (nextPage) => {
    if (!files[0] || nextPage < 1 || nextPage > previewTotal) return;
    setPreviewPageNum(nextPage);
    try {
      const pdfDoc = await loadPdfDocument(files[0]);
      const rendered = await renderPdfPageToDataUrl(pdfDoc, nextPage, { scale: 1.15, format: 'image/png' });
      setPreviewPageUrl(rendered.dataUrl);
    } catch {
      // ignore
    }
  };

  // Signature pad drawing
  const sigStart = (e) => {
    const c = sigCanvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d');
    ctx.beginPath();
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.moveTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
    sigDrawingRef.current = true;
  };
  const sigMove = (e) => {
    if (!sigDrawingRef.current || !sigCanvasRef.current) return;
    const c = sigCanvasRef.current;
    const rect = c.getBoundingClientRect();
    const ctx = c.getContext('2d');
    ctx.lineTo(((e.clientX - rect.left) / rect.width) * c.width, ((e.clientY - rect.top) / rect.height) * c.height);
    ctx.stroke();
  };
  const sigEnd = () => {
    sigDrawingRef.current = false;
  };
  const clearSignature = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
  };
  const generateTypedSignature = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#1e1b4b';
    ctx.font = 'italic 38px Georgia, serif';
    ctx.fillText(signerName.trim() || 'Authorized Signer', 18, 62);
  };

  const executeTool = async () => {
    if (!files.length) {
      onToast('Please upload file(s) first.', 'error');
      return;
    }
    setProcessing(true);
    setResultInfo(null);

    try {
      const id = activeTool.id;

      // Client-side PDF to JPG (high-res canvas rendering + JSZip)
      if (id === 'pdf-to-jpg') {
        const pdfDoc = await loadPdfDocument(files[0]);
        if (pdfDoc.numPages === 1) {
          const out = await renderPdfPageToDataUrl(pdfDoc, 1, { scale: jpgScale, format: 'image/jpeg', quality: 0.92 });
          triggerDownload(dataUrlToBlob(out.dataUrl), `${files[0].name.replace(/\.pdf$/i, '')}-page-1.jpg`);
          setResultInfo({ summary: 'Exported 1 high-resolution JPG image.' });
        } else {
          const zip = new JSZip();
          for (let i = 1; i <= pdfDoc.numPages; i++) {
            const out = await renderPdfPageToDataUrl(pdfDoc, i, { scale: jpgScale, format: 'image/jpeg', quality: 0.9 });
            zip.file(`page-${i}.jpg`, dataUrlToBlob(out.dataUrl));
          }
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          triggerDownload(zipBlob, `${files[0].name.replace(/\.pdf$/i, '')}-images.zip`);
          setResultInfo({ summary: `Converted ${pdfDoc.numPages} PDF pages into JPG images (ZIP).` });
        }
        onToast('PDF converted to JPG!', 'success');
        return;
      }

      // OCR PDF: Render pages via pdfjs-dist -> OCR API -> Searchable PDF
      if (id === 'ocr-pdf') {
        const pdfDoc = await loadPdfDocument(files[0]);
        const maxP = Math.min(pdfDoc.numPages, 8);
        const sections = [];
        for (let i = 1; i <= maxP; i++) {
          const rendered = await renderPdfPageToDataUrl(pdfDoc, i, { scale: 1.6, format: 'image/png' });
          const ocr = await api.recognizeHandwriting(
            { imageDataUrl: rendered.dataUrl, fileName: `${files[0].name}-p${i}.png`, lang: ocrLang, skipLog: i > 1 },
            settings
          );
          sections.push(`--- Page ${i} (${ocr.confidence}% confidence) ---\n${ocr.text}`);
        }
        const combined = sections.join('\n\n');
        setOcrOutputText(combined);
        const out = await api.buildOcrPdf(files[0].name.replace(/\.pdf$/i, ''), combined);
        setResultInfo({ summary: `OCR completed on ${maxP} page(s). Downloaded ${out.filename}.` });
        onToast('OCR PDF created & downloaded!', 'success');
        onActivityChanged?.();
        return;
      }

      const fd = new FormData();
      if (id === 'merge' || id === 'images-to-pdf') {
        files.forEach((f) => fd.append('files', f));
      } else {
        fd.append('file', files[0]);
      }

      if (id === 'split') {
        fd.append('mode', splitMode);
        fd.append('ranges', pageRange);
        fd.append('everyN', String(splitEveryN));
      } else if (id === 'compress') {
        fd.append('level', compressLevel);
      } else if (id === 'rotate') {
        fd.append('angle', String(rotateAngle));
        fd.append('pages', pageRange === '1' ? '' : pageRange);
      } else if (id === 'delete-pages' || id === 'extract-pages') {
        fd.append('pages', pageRange);
      } else if (id === 'organize') {
        fd.append('pageOrder', JSON.stringify(thumbs.map((t) => ({ index: t.index, rotation: t.rotation }))));
      } else if (id === 'watermark') {
        fd.append('text', wmText);
        fd.append('opacity', String(wmOpacity));
        fd.append('fontSize', String(wmSize));
        fd.append('colorHex', wmColor);
        fd.append('angle', '38');
      } else if (id === 'page-numbers') {
        fd.append('position', pnPosition);
        fd.append('format', pnFormat);
      } else if (id === 'protect') {
        fd.append('userPassword', password);
        fd.append('allowPrinting', String(allowPrinting));
        fd.append('allowCopying', String(allowCopying));
      } else if (id === 'unlock') {
        fd.append('password', password);
      } else if (id === 'images-to-pdf') {
        fd.append('pageSize', imgPageSize);
        fd.append('orientation', imgOrientation);
      } else if (id === 'sign') {
        const sigUrl = sigCanvasRef.current?.toDataURL('image/png');
        fd.append('signatureDataUrl', sigUrl);
        fd.append('signerName', signerName);
        fd.append('reason', signReason);
        fd.append('pageIndex', String(previewPageNum - 1));
        fd.append('xRatio', String(signPos.xRatio));
        fd.append('yRatio', String(signPos.yRatio));
      } else if (id === 'edit') {
        fd.append('annotations', JSON.stringify(annotations));
        fd.append('metadata', JSON.stringify(editMeta));
      }

      const out = await api.runPdfTool(id, fd);
      const extra = out.meta?.note || (out.meta?.savedPercent ? `Saved ${out.meta.savedPercent}%` : '');
      setResultInfo({
        filename: out.filename,
        sizeKb: (out.size / 1024).toFixed(1),
        summary: `Ready! Downloaded ${out.filename} (${(out.size / 1024).toFixed(1)} KB)${extra ? ` — ${extra}` : ''}.`,
      });
      onToast(`Downloaded ${out.filename}`, 'success');
      onActivityChanged?.();
    } catch (err) {
      onToast(err.message || 'Tool execution failed.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const visibleTools = category === 'All' ? PDF_TOOLS : PDF_TOOLS.filter((t) => t.category === category);

  // Active Tool Workspace
  if (activeTool) {
    const ToolIcon = activeTool.icon;
    return (
      <div className="module-container">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <button className="btn btn-secondary" onClick={() => setActiveTool(null)}>
            <ArrowLeft size={15} />
            All PDF Tools
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="pdf-tool-icon" style={{ background: activeTool.color, width: 36, height: 36 }}>
              <ToolIcon size={19} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 19 }}>{activeTool.title}</h2>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{activeTool.desc}</div>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 0.9fr', gap: 20, alignItems: 'start' }}>
          {/* File Drop & Preview Panel */}
          <div className="panel-card">
            <input
              ref={inputRef}
              type="file"
              hidden
              accept={activeTool.accept}
              multiple={Boolean(activeTool.multiple)}
              onChange={(e) => handleFilesSelected(e.target.files)}
            />

            <div
              className="dropzone"
              style={{ padding: files.length ? '20px' : '46px 24px' }}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilesSelected(e.dataTransfer.files);
              }}
            >
              <Upload size={26} style={{ color: 'var(--accent)', marginBottom: 8 }} />
              <div style={{ fontWeight: 600 }}>
                {files.length
                  ? activeTool.multiple
                    ? `${files.length} file(s) selected — click to add more`
                    : files[0].name
                  : `Drop ${activeTool.multiple ? 'files' : 'a file'} here or click to browse`}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                Accepted: {activeTool.accept.split(',')[0]}
              </div>
            </div>

            {files.length > 0 && (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {files.map((f, i) => (
                  <div
                    key={`${f.name}-${i}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {i + 1}. {f.name} ({(f.size / 1024).toFixed(1)} KB)
                    </span>
                    <button
                      className="btn-icon btn-danger-ghost"
                      style={{ padding: 3 }}
                      onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Thumbnail Organizer */}
            {loadingThumbs && (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                <Loader2 size={20} className="spin" /> Rendering PDF page thumbnails...
              </div>
            )}

            {thumbs.length > 0 && ['organize', 'delete-pages', 'extract-pages'].includes(activeTool.id) && (
              <div className="thumbs-grid">
                {thumbs.map((t, idx) => (
                  <div key={`${t.index}-${idx}`} className="thumb-tile">
                    <div className="thumb-img-frame">
                      <img src={t.url} alt={`Page ${t.pageNumber}`} style={{ transform: `rotate(${t.rotation}deg)` }} />
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 600 }}>Page {t.pageNumber}</div>
                    {activeTool.id === 'organize' && (
                      <div style={{ display: 'flex', gap: 3 }}>
                        <button
                          className="btn-icon"
                          style={{ padding: 3 }}
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...thumbs];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            setThumbs(next);
                          }}
                          title="Move left"
                        >
                          <ArrowLeft size={12} />
                        </button>
                        <button
                          className="btn-icon"
                          style={{ padding: 3 }}
                          onClick={() => {
                            const next = [...thumbs];
                            next[idx] = { ...next[idx], rotation: (next[idx].rotation + 90) % 360 };
                            setThumbs(next);
                          }}
                          title="Rotate 90°"
                        >
                          <RotateCw size={12} />
                        </button>
                        <button
                          className="btn-icon"
                          style={{ padding: 3 }}
                          disabled={idx === thumbs.length - 1}
                          onClick={() => {
                            const next = [...thumbs];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            setThumbs(next);
                          }}
                          title="Move right"
                        >
                          <ArrowRight size={12} />
                        </button>
                        <button
                          className="btn-icon btn-danger-ghost"
                          style={{ padding: 3 }}
                          onClick={() => setThumbs((prev) => prev.filter((_, i) => i !== idx))}
                          title="Remove page"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Visual Stage for Sign & Edit */}
            {previewPageUrl && (activeTool.id === 'sign' || activeTool.id === 'edit') && (
              <div style={{ marginTop: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 600 }}>
                    {activeTool.id === 'sign' ? 'Click anywhere on page to place signature' : 'Click on page to place annotation'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button className="btn btn-sm btn-secondary" disabled={previewPageNum <= 1} onClick={() => changePreviewPage(previewPageNum - 1)}>
                      Prev
                    </button>
                    <span style={{ fontSize: 12 }}>
                      {previewPageNum} / {previewTotal}
                    </span>
                    <button className="btn btn-sm btn-secondary" disabled={previewPageNum >= previewTotal} onClick={() => changePreviewPage(previewPageNum + 1)}>
                      Next
                    </button>
                  </div>
                </div>
                <div
                  className="pdf-stage"
                  style={{ cursor: 'crosshair' }}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const xRatio = Math.max(0.02, Math.min(0.88, (e.clientX - rect.left) / rect.width));
                    const yFromTop = Math.max(0.02, Math.min(0.92, (e.clientY - rect.top) / rect.height));
                    if (activeTool.id === 'sign') {
                      setSignPos({ xRatio, yRatio: Math.max(0.04, 1 - yFromTop - 0.08) });
                    } else {
                      setAnnotations((prev) => [
                        ...prev,
                        {
                          pageIndex: previewPageNum - 1,
                          type: newAnnType,
                          text: newAnnText,
                          xRatio,
                          yRatio: yFromTop,
                          wRatio: 0.28,
                          hRatio: 0.04,
                          color: newAnnColor,
                          fontSize: 14,
                        },
                      ]);
                    }
                  }}
                >
                  <img src={previewPageUrl} alt="PDF preview page" />
                  {activeTool.id === 'sign' && (
                    <div
                      style={{
                        position: 'absolute',
                        left: `${signPos.xRatio * 100}%`,
                        bottom: `${signPos.yRatio * 100}%`,
                        width: '28%',
                        padding: '4px 8px',
                        border: '2px dashed #4f46e5',
                        background: 'rgba(79,70,229,0.1)',
                        color: '#312e81',
                        fontSize: 10,
                        fontWeight: 700,
                        borderRadius: 4,
                        pointerEvents: 'none',
                        textAlign: 'center',
                      }}
                    >
                      Signature Placement
                    </div>
                  )}
                  {activeTool.id === 'edit' &&
                    annotations
                      .filter((a) => a.pageIndex === previewPageNum - 1)
                      .map((a, i) => (
                        <div
                          key={i}
                          style={{
                            position: 'absolute',
                            left: `${a.xRatio * 100}%`,
                            top: `${a.yRatio * 100}%`,
                            width: a.type !== 'text' ? `${a.wRatio * 100}%` : undefined,
                            height: a.type !== 'text' ? `${a.hRatio * 100}%` : undefined,
                            background: a.type === 'highlight' ? a.color : 'transparent',
                            opacity: a.type === 'highlight' ? 0.45 : 1,
                            border: a.type === 'rect' ? `2px solid ${a.color}` : 'none',
                            color: a.color,
                            fontWeight: 700,
                            fontSize: 12,
                            pointerEvents: 'none',
                          }}
                        >
                          {a.type === 'text' ? a.text : ''}
                        </div>
                      ))}
                </div>
              </div>
            )}

            {ocrOutputText && (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Extracted OCR Text</div>
                <textarea className="ocr-output-box" value={ocrOutputText} readOnly />
              </div>
            )}
          </div>

          {/* Right Configuration Panel */}
          <div className="panel-card">
            <h3 style={{ margin: '0 0 14px', fontSize: 15 }}>Tool Options</h3>

            {activeTool.id === 'split' && (
              <>
                <div className="field">
                  <label>Split Mode</label>
                  <select value={splitMode} onChange={(e) => setSplitMode(e.target.value)}>
                    <option value="every">Every N pages (ZIP archive)</option>
                    <option value="ranges">Custom ranges (separate with ;)</option>
                  </select>
                </div>
                {splitMode === 'every' ? (
                  <div className="field">
                    <label>Pages per split file</label>
                    <input type="number" min="1" value={splitEveryN} onChange={(e) => setSplitEveryN(Number(e.target.value))} />
                  </div>
                ) : (
                  <div className="field">
                    <label>Ranges (e.g. 1-2; 3-5)</label>
                    <input type="text" value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="1-2; 3-4" />
                  </div>
                )}
              </>
            )}

            {(activeTool.id === 'delete-pages' || activeTool.id === 'extract-pages') && (
              <div className="field">
                <label>{activeTool.id === 'delete-pages' ? 'Pages to Remove' : 'Pages to Extract'} (e.g. 1, 3-5)</label>
                <input type="text" value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="1, 3-4" />
              </div>
            )}

            {activeTool.id === 'rotate' && (
              <>
                <div className="field">
                  <label>Rotation Angle</label>
                  <select value={rotateAngle} onChange={(e) => setRotateAngle(Number(e.target.value))}>
                    <option value={90}>90° Clockwise</option>
                    <option value={180}>180° Upside Down</option>
                    <option value={270}>270° Counter-Clockwise</option>
                  </select>
                </div>
                <div className="field">
                  <label>Pages (leave blank for all)</label>
                  <input type="text" value={pageRange === '1' ? '' : pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="All pages" />
                </div>
              </>
            )}

            {activeTool.id === 'compress' && (
              <div className="field">
                <label>Compression Profile</label>
                <select value={compressLevel} onChange={(e) => setCompressLevel(e.target.value)}>
                  <option value="balanced">Balanced (object streams)</option>
                  <option value="high">High (strip extra metadata)</option>
                  <option value="extreme">Maximum structural cleanup</option>
                </select>
              </div>
            )}

            {activeTool.id === 'watermark' && (
              <>
                <div className="field">
                  <label>Watermark Text</label>
                  <input type="text" value={wmText} onChange={(e) => setWmText(e.target.value)} />
                </div>
                <div className="slider-row">
                  <span>Opacity</span>
                  <input type="range" min="0.1" max="0.8" step="0.05" value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} />
                  <span>{Math.round(wmOpacity * 100)}%</span>
                </div>
                <div className="slider-row">
                  <span>Size</span>
                  <input type="range" min="18" max="96" value={wmSize} onChange={(e) => setWmSize(Number(e.target.value))} />
                  <span>{wmSize}pt</span>
                </div>
                <div className="field" style={{ marginTop: 10 }}>
                  <label>Color</label>
                  <input type="color" value={wmColor} onChange={(e) => setWmColor(e.target.value)} style={{ height: 36, padding: 2 }} />
                </div>
              </>
            )}

            {activeTool.id === 'page-numbers' && (
              <>
                <div className="field">
                  <label>Position</label>
                  <select value={pnPosition} onChange={(e) => setPnPosition(e.target.value)}>
                    <option value="bottom-center">Bottom Center</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-center">Top Center</option>
                  </select>
                </div>
                <div className="field">
                  <label>Format</label>
                  <select value={pnFormat} onChange={(e) => setPnFormat(e.target.value)}>
                    <option value="page-of-total">Page 1 of N</option>
                    <option value="simple">1</option>
                    <option value="dashed">- 1 -</option>
                  </select>
                </div>
              </>
            )}

            {activeTool.id === 'protect' && (
              <>
                <div className="field">
                  <label>Set Password (min 3 chars)</label>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password..." />
                </div>
                <label style={{ display: 'flex', gap: 8, fontSize: 12.5, marginBottom: 8 }}>
                  <input type="checkbox" checked={allowPrinting} onChange={(e) => setAllowPrinting(e.target.checked)} />
                  Allow printing
                </label>
                <label style={{ display: 'flex', gap: 8, fontSize: 12.5, marginBottom: 12 }}>
                  <input type="checkbox" checked={allowCopying} onChange={(e) => setAllowCopying(e.target.checked)} />
                  Allow text copying
                </label>
              </>
            )}

            {activeTool.id === 'unlock' && (
              <div className="field">
                <label>Current PDF Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter current password..." />
              </div>
            )}

            {activeTool.id === 'images-to-pdf' && (
              <>
                <div className="field">
                  <label>Page Size</label>
                  <select value={imgPageSize} onChange={(e) => setImgPageSize(e.target.value)}>
                    <option value="A4">A4</option>
                    <option value="Letter">US Letter</option>
                    <option value="Fit">Fit Image Size</option>
                  </select>
                </div>
                <div className="field">
                  <label>Orientation</label>
                  <select value={imgOrientation} onChange={(e) => setImgOrientation(e.target.value)}>
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
              </>
            )}

            {activeTool.id === 'pdf-to-jpg' && (
              <div className="field">
                <label>Render Quality / Scale</label>
                <select value={jpgScale} onChange={(e) => setJpgScale(Number(e.target.value))}>
                  <option value={1}>Standard (1x)</option>
                  <option value={1.5}>High Resolution (1.5x)</option>
                  <option value={2}>Print Quality (2x)</option>
                </select>
              </div>
            )}

            {activeTool.id === 'ocr-pdf' && (
              <div className="field">
                <label>OCR Language</label>
                <select value={ocrLang} onChange={(e) => setOcrLang(e.target.value)}>
                  <option value="eng">English</option>
                  <option value="hin">Hindi (हिन्दी)</option>
                  <option value="eng+hin">English + Hindi</option>
                </select>
              </div>
            )}

            {activeTool.id === 'sign' && (
              <>
                <div className="field">
                  <label>Signer Name</label>
                  <input type="text" value={signerName} onChange={(e) => setSignerName(e.target.value)} placeholder="e.g. Alex Rivera" />
                </div>
                <div className="field">
                  <label>Reason</label>
                  <input type="text" value={signReason} onChange={(e) => setSignReason(e.target.value)} />
                </div>
                <div className="field">
                  <label>Draw Signature Below</label>
                  <canvas
                    ref={sigCanvasRef}
                    width={320}
                    height={100}
                    onMouseDown={sigStart}
                    onMouseMove={sigMove}
                    onMouseUp={sigEnd}
                    onMouseLeave={sigEnd}
                    style={{
                      width: '100%',
                      height: 100,
                      background: '#fff',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 8,
                      cursor: 'crosshair',
                    }}
                  />
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <button className="btn btn-sm btn-soft" onClick={generateTypedSignature}>Type Name</button>
                    <button className="btn btn-sm btn-ghost" onClick={clearSignature}>Clear</button>
                  </div>
                </div>
              </>
            )}

            {activeTool.id === 'edit' && (
              <>
                <div className="field">
                  <label>Annotation Tool (click PDF page to add)</label>
                  <select value={newAnnType} onChange={(e) => setNewAnnType(e.target.value)}>
                    <option value="text">Text Overlay</option>
                    <option value="highlight">Highlight Bar</option>
                    <option value="rect">Rectangle Outline</option>
                  </select>
                </div>
                {newAnnType === 'text' && (
                  <div className="field">
                    <label>Text Content</label>
                    <input type="text" value={newAnnText} onChange={(e) => setNewAnnText(e.target.value)} />
                  </div>
                )}
                <div className="field">
                  <label>Color</label>
                  <input type="color" value={newAnnColor} onChange={(e) => setNewAnnColor(e.target.value)} style={{ height: 34 }} />
                </div>
                {annotations.length > 0 && (
                  <div style={{ marginBottom: 12, fontSize: 12 }}>
                    {annotations.length} annotation(s) placed{' '}
                    <button className="btn btn-sm btn-ghost" onClick={() => setAnnotations([])}>Clear all</button>
                  </div>
                )}
                <div className="field">
                  <label>PDF Title Metadata</label>
                  <input type="text" value={editMeta.title} onChange={(e) => setEditMeta((m) => ({ ...m, title: e.target.value }))} />
                </div>
                <div className="field">
                  <label>Author Metadata</label>
                  <input type="text" value={editMeta.author} onChange={(e) => setEditMeta((m) => ({ ...m, author: e.target.value }))} />
                </div>
              </>
            )}

            {['merge', 'pdf-to-word', 'word-to-pdf', 'organize'].includes(activeTool.id) && (
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 0 }}>
                Upload your file(s) on the left and click Process to generate and download the real converted PDF or Word document.
              </p>
            )}

            <button
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px 16px', marginTop: 8 }}
              disabled={processing || !files.length}
              onClick={executeTool}
            >
              {processing ? <Loader2 size={15} className="spin" /> : <ToolIcon size={15} />}
              {processing ? 'Processing File...' : `Run ${activeTool.title}`}
            </button>

            {resultInfo && (
              <div
                style={{
                  marginTop: 14,
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--success-soft)',
                  color: 'var(--success)',
                  fontSize: 12.5,
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                }}
              >
                <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{resultInfo.summary}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Tool Directory View
  return (
    <div className="module-container">
      <div className="module-header">
        <div>
          <h1>
            <FileStack size={24} style={{ color: '#ef4444' }} />
            PDF Studio
          </h1>
          <p>18 real PDF processing tools powered by pdf-lib, pdf.js, mammoth, and docx — zero placeholders.</p>
        </div>
        <div className="filter-pills" style={{ padding: 0 }}>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              className={`filter-pill ${category === c ? 'active' : ''}`}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="pdf-tools-grid">
        {visibleTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button key={tool.id} className="pdf-tool-card" onClick={() => selectTool(tool)}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <div className="pdf-tool-icon" style={{ background: tool.color }}>
                  <Icon size={20} />
                </div>
                <span className="feature-chip" style={{ fontSize: 10 }}>{tool.category}</span>
              </div>
              <h4>{tool.title}</h4>
              <p>{tool.desc}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

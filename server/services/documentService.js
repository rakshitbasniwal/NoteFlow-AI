import mammoth from 'mammoth';
import PDFDocument from 'pdfkit';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  TextRun,
} from 'docx';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

function decodeHtmlEntities(str = '') {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function stripTags(html = '') {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ''));
}

export function htmlToPlainText(html = '') {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|pre|tr)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractFromPdf(buffer) {
  const bytes = new Uint8Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  let data;
  try {
    data = await pdfParse(bytes, { version: 'v1.10.100' });
  } catch {
    data = await pdfParse(bytes, { version: 'v1.9.426' });
  }
  const text = (data.text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return {
    text,
    pageCount: data.numpages || 1,
    info: data.info || {},
    isEmptyScanned: text.length < 15,
  };
}

export async function extractFromDocx(buffer) {
  const [htmlResult, textResult] = await Promise.all([
    mammoth.convertToHtml({ buffer }),
    mammoth.extractRawText({ buffer }),
  ]);
  return {
    html: htmlResult.value || '',
    text: (textResult.value || '').trim(),
    messages: htmlResult.messages || [],
  };
}

// Parse inline formatting tokens (**bold**, *italic*, <strong>, <em>, <u>, <code>)
function parseInlineRuns(htmlOrText = '') {
  const normalized = htmlOrText
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(b|strong)[^>]*>/gi, '\u0001B_ON\u0002')
    .replace(/<\/(b|strong)>/gi, '\u0001B_OFF\u0002')
    .replace(/<(i|em)[^>]*>/gi, '\u0001I_ON\u0002')
    .replace(/<\/(i|em)>/gi, '\u0001I_OFF\u0002')
    .replace(/<u[^>]*>/gi, '\u0001U_ON\u0002')
    .replace(/<\/u>/gi, '\u0001U_OFF\u0002')
    .replace(/<code[^>]*>/gi, '\u0001C_ON\u0002')
    .replace(/<\/code>/gi, '\u0001C_OFF\u0002')
    .replace(/<[^>]+>/g, '');

  const decoded = decodeHtmlEntities(normalized);
  const parts = decoded.split(/(\u0001[BIUC]_(?:ON|OFF)\u0002)/g);

  const runs = [];
  let bold = false;
  let italics = false;
  let underline = false;
  let code = false;

  for (const part of parts) {
    if (part === '\u0001B_ON\u0002') bold = true;
    else if (part === '\u0001B_OFF\u0002') bold = false;
    else if (part === '\u0001I_ON\u0002') italics = true;
    else if (part === '\u0001I_OFF\u0002') italics = false;
    else if (part === '\u0001U_ON\u0002') underline = true;
    else if (part === '\u0001U_OFF\u0002') underline = false;
    else if (part === '\u0001C_ON\u0002') code = true;
    else if (part === '\u0001C_OFF\u0002') code = false;
    else if (part.length > 0) {
      runs.push({ text: part, bold, italics, underline, code });
    }
  }
  return runs.length ? runs : [{ text: '', bold: false, italics: false, underline: false, code: false }];
}

export function parseContentBlocks(html = '', plainText = '') {
  const source = (html || '').trim();
  const blocks = [];

  if (source && /<[a-z][\s\S]*>/i.test(source)) {
    // Tokenize top-level HTML blocks cleanly
    const regex = /<(h1|h2|h3|h4|p|blockquote|pre|ul|ol|div)[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;
    let match;
    let lastIndex = 0;

    while ((match = regex.exec(source)) !== null) {
      const between = source.slice(lastIndex, match.index).trim();
      if (between && stripTags(between).trim()) {
        blocks.push({ type: 'p', runs: parseInlineRuns(between) });
      }
      lastIndex = regex.lastIndex;

      if (match[0].toLowerCase().startsWith('<hr')) {
        blocks.push({ type: 'hr' });
        continue;
      }

      const tag = match[1].toLowerCase();
      const inner = match[2] || '';

      if (tag === 'ul' || tag === 'ol') {
        const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
        let liMatch;
        let idx = 1;
        while ((liMatch = liRegex.exec(inner)) !== null) {
          blocks.push({
            type: tag === 'ul' ? 'bullet' : 'number',
            number: idx++,
            runs: parseInlineRuns(liMatch[1]),
          });
        }
      } else if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        const level = Number(tag[1]);
        const text = stripTags(inner).trim();
        if (text) blocks.push({ type: 'heading', level, runs: parseInlineRuns(inner) });
      } else if (tag === 'blockquote') {
        blocks.push({ type: 'quote', runs: parseInlineRuns(inner) });
      } else if (tag === 'pre') {
        blocks.push({ type: 'code', text: decodeHtmlEntities(stripTags(inner)) });
      } else {
        const cleaned = stripTags(inner).trim();
        if (cleaned) blocks.push({ type: 'p', runs: parseInlineRuns(inner) });
      }
    }

    const tail = source.slice(lastIndex).trim();
    if (tail && stripTags(tail).trim()) {
      blocks.push({ type: 'p', runs: parseInlineRuns(tail) });
    }
  }

  if (blocks.length === 0 && (plainText || source)) {
    const raw = (plainText || stripTags(source)).replace(/\r\n/g, '\n');
    const lines = raw.split('\n');
    let numIdx = 1;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        numIdx = 1;
        continue;
      }
      if (trimmed.startsWith('### ')) {
        blocks.push({ type: 'heading', level: 3, runs: [{ text: trimmed.slice(4), bold: true }] });
      } else if (trimmed.startsWith('## ')) {
        blocks.push({ type: 'heading', level: 2, runs: [{ text: trimmed.slice(3), bold: true }] });
      } else if (trimmed.startsWith('# ')) {
        blocks.push({ type: 'heading', level: 1, runs: [{ text: trimmed.slice(2), bold: true }] });
      } else if (/^[-*•]\s+/.test(trimmed)) {
        blocks.push({ type: 'bullet', runs: [{ text: trimmed.replace(/^[-*•]\s+/, '') }] });
      } else if (/^\d+[.)]\s+/.test(trimmed)) {
        blocks.push({ type: 'number', number: numIdx++, runs: [{ text: trimmed.replace(/^\d+[.)]\s+/, '') }] });
      } else if (trimmed.startsWith('> ')) {
        blocks.push({ type: 'quote', runs: [{ text: trimmed.slice(2), italics: true }] });
      } else {
        blocks.push({ type: 'p', runs: [{ text: trimmed }] });
      }
    }
  }

  return blocks;
}

export function exportToMarkdown({ title = 'Untitled Note', tags = [], html = '', content = '' }) {
  const blocks = parseContentBlocks(html, content);
  const lines = [];

  if (title) {
    lines.push(`# ${title}`);
    if (tags.length) lines.push(`*Tags: ${tags.join(', ')}*`);
    lines.push('');
  }

  for (const b of blocks) {
    const formatRuns = (runs) =>
      runs
        .map((r) => {
          let t = r.text;
          if (!t) return '';
          if (r.code) t = `\`${t}\``;
          if (r.bold && r.italics) t = `***${t}***`;
          else if (r.bold) t = `**${t}**`;
          else if (r.italics) t = `*${t}*`;
          return t;
        })
        .join('');

    if (b.type === 'heading') {
      lines.push(`${'#'.repeat(Math.min(b.level, 4))} ${formatRuns(b.runs)}\n`);
    } else if (b.type === 'bullet') {
      lines.push(`- ${formatRuns(b.runs)}`);
    } else if (b.type === 'number') {
      lines.push(`${b.number || 1}. ${formatRuns(b.runs)}`);
    } else if (b.type === 'quote') {
      lines.push(`> ${formatRuns(b.runs)}\n`);
    } else if (b.type === 'code') {
      lines.push(`\`\`\`\n${b.text}\n\`\`\`\n`);
    } else if (b.type === 'hr') {
      lines.push('---\n');
    } else {
      lines.push(`${formatRuns(b.runs)}\n`);
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export async function exportToPdfBuffer({ title = 'Untitled Note', tags = [], html = '', content = '' }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 56,
      bufferPages: true,
      info: {
        Title: title,
        Creator: 'NoteFlow AI',
        Author: 'NoteFlow AI',
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const accent = '#4F46E5';
    const ink = '#1C1917';
    const muted = '#78716C';
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Header badge & title
    doc.fontSize(8.5).fillColor(accent).font('Helvetica-Bold').text('NOTEFLOW AI  •  DIGITAL DOCUMENT', {
      characterSpacing: 1.1,
    });
    doc.moveDown(0.35);
    doc.fontSize(22).fillColor(ink).font('Helvetica-Bold').text(title, { width: pageWidth });

    const metaParts = [new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })];
    if (tags.length) metaParts.push(tags.join(', '));
    doc.moveDown(0.25);
    doc.fontSize(9.5).fillColor(muted).font('Helvetica').text(metaParts.join('   •   '));

    doc.moveDown(0.6);
    const ruleY = doc.y;
    doc.moveTo(doc.page.margins.left, ruleY).lineTo(doc.page.width - doc.page.margins.right, ruleY).strokeColor('#E5E7EB').lineWidth(1).stroke();
    doc.moveDown(0.9);

    const blocks = parseContentBlocks(html, content);

    const renderRuns = (runs, baseSize = 10.5, baseColor = ink, indent = 0) => {
      const startX = doc.page.margins.left + indent;
      doc.fontSize(baseSize).fillColor(baseColor);
      runs.forEach((run, i) => {
        const fontName = run.code
          ? 'Courier'
          : run.bold && run.italics
            ? 'Helvetica-BoldOblique'
            : run.bold
              ? 'Helvetica-Bold'
              : run.italics
                ? 'Helvetica-Oblique'
                : 'Helvetica';
        doc.font(fontName).text(run.text, i === 0 ? startX : undefined, undefined, {
          continued: i < runs.length - 1,
          underline: Boolean(run.underline),
          width: pageWidth - indent,
          lineGap: 3.5,
        });
      });
      if (runs.length) doc.text('');
    };

    for (const block of blocks) {
      if (doc.y > doc.page.height - 90) doc.addPage();

      if (block.type === 'heading') {
        const sizes = { 1: 16, 2: 13.5, 3: 11.5, 4: 10.5 };
        doc.moveDown(0.5);
        doc
          .font('Helvetica-Bold')
          .fontSize(sizes[block.level] || 12)
          .fillColor(ink)
          .text(block.runs.map((r) => r.text).join(''), doc.page.margins.left, undefined, {
            width: pageWidth,
            lineGap: 2,
          });
        doc.moveDown(0.3);
      } else if (block.type === 'bullet' || block.type === 'number') {
        const marker = block.type === 'bullet' ? '•  ' : `${block.number}.  `;
        const y = doc.y;
        doc.font('Helvetica-Bold').fontSize(10.5).fillColor(accent).text(marker, doc.page.margins.left + 8, y, {
          lineBreak: false,
        });
        doc.y = y;
        renderRuns(block.runs, 10.5, ink, 24);
        doc.moveDown(0.2);
      } else if (block.type === 'quote') {
        const startY = doc.y;
        renderRuns(block.runs, 10.5, '#44403C', 18);
        const endY = doc.y;
        doc
          .moveTo(doc.page.margins.left + 4, startY + 1)
          .lineTo(doc.page.margins.left + 4, Math.max(endY - 2, startY + 14))
          .strokeColor(accent)
          .lineWidth(2.5)
          .stroke();
        doc.moveDown(0.35);
      } else if (block.type === 'code') {
        doc.moveDown(0.2);
        const y = doc.y;
        const height = doc.heightOfString(block.text, { width: pageWidth - 20 }) + 14;
        doc.rect(doc.page.margins.left, y, pageWidth, height).fillColor('#F5F5F4').fill();
        doc.font('Courier').fontSize(9).fillColor('#1C1917').text(block.text, doc.page.margins.left + 10, y + 7, {
          width: pageWidth - 20,
        });
        doc.y = y + height + 8;
      } else if (block.type === 'hr') {
        doc.moveDown(0.4);
        const y = doc.y;
        doc.moveTo(doc.page.margins.left, y).lineTo(doc.page.width - doc.page.margins.right, y).strokeColor('#E5E7EB').lineWidth(0.8).stroke();
        doc.moveDown(0.6);
      } else {
        renderRuns(block.runs, 10.5, ink, 0);
        doc.moveDown(0.45);
      }
    }

    // Add page footers across all buffered pages without triggering auto page breaks
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 34;
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#A8A29E')
        .text('Generated by NoteFlow AI', doc.page.margins.left, footerY, { lineBreak: false })
        .text(`Page ${i + 1} of ${range.count}`, doc.page.margins.left, footerY, {
          width: pageWidth,
          align: 'right',
          lineBreak: false,
        });
      doc.page.margins.bottom = prevBottom;
    }

    doc.end();
  });
}

export async function exportToDocxBuffer({ title = 'Untitled Note', tags = [], html = '', content = '' }) {
  const blocks = parseContentBlocks(html, content);
  const children = [];

  // Title header block
  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: 'NOTEFLOW AI  •  DIGITAL DOCUMENT',
          size: 16,
          bold: true,
          color: '4F46E5',
          font: 'Calibri',
        }),
      ],
      spacing: { after: 80 },
    })
  );

  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 42,
          color: '1C1917',
          font: 'Calibri',
        }),
      ],
      spacing: { after: 80 },
    })
  );

  const metaLine = [
    new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    tags.length ? `Tags: ${tags.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join('   •   ');

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: metaLine,
          size: 19,
          color: '78716C',
          italics: true,
          font: 'Calibri',
        }),
      ],
      border: {
        bottom: {
          color: 'E5E7EB',
          size: 6,
          style: BorderStyle.SINGLE,
          space: 8,
        },
      },
      spacing: { after: 240 },
    })
  );

  const toTextRuns = (runs, size = 22, color = '1C1917') =>
    runs.map(
      (r) =>
        new TextRun({
          text: r.text,
          bold: Boolean(r.bold),
          italics: Boolean(r.italics),
          underline: r.underline ? {} : undefined,
          size: r.code ? size - 2 : size,
          color,
          font: r.code ? 'Consolas' : 'Calibri',
        })
    );

  const headingMap = {
    1: HeadingLevel.HEADING_1,
    2: HeadingLevel.HEADING_2,
    3: HeadingLevel.HEADING_3,
    4: HeadingLevel.HEADING_4,
  };

  for (const b of blocks) {
    if (b.type === 'heading') {
      children.push(
        new Paragraph({
          heading: headingMap[b.level] || HeadingLevel.HEADING_2,
          children: toTextRuns(
            b.runs.map((r) => ({ ...r, bold: true })),
            b.level === 1 ? 30 : b.level === 2 ? 26 : 23,
            '1C1917'
          ),
          spacing: { before: 220, after: 100 },
        })
      );
    } else if (b.type === 'bullet') {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          children: toTextRuns(b.runs),
          spacing: { after: 80, line: 280 },
        })
      );
    } else if (b.type === 'number') {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${b.number}. `, bold: true, color: '4F46E5', size: 22, font: 'Calibri' }),
            ...toTextRuns(b.runs),
          ],
          indent: { left: 360 },
          spacing: { after: 80, line: 280 },
        })
      );
    } else if (b.type === 'quote') {
      children.push(
        new Paragraph({
          children: toTextRuns(b.runs.map((r) => ({ ...r, italics: true })), 22, '44403C'),
          indent: { left: 420 },
          border: {
            left: {
              color: '4F46E5',
              size: 16,
              style: BorderStyle.SINGLE,
              space: 10,
            },
          },
          spacing: { before: 120, after: 140, line: 280 },
        })
      );
    } else if (b.type === 'code') {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: b.text, font: 'Consolas', size: 19, color: '1C1917' })],
          shading: { fill: 'F5F5F4' },
          spacing: { before: 100, after: 140 },
        })
      );
    } else if (b.type === 'hr') {
      children.push(
        new Paragraph({
          border: { bottom: { color: 'E5E7EB', size: 6, style: BorderStyle.SINGLE, space: 4 } },
          spacing: { before: 120, after: 120 },
        })
      );
    } else {
      children.push(
        new Paragraph({
          children: toTextRuns(b.runs),
          spacing: { after: 140, line: 300 },
        })
      );
    }
  }

  const doc = new Document({
    creator: 'NoteFlow AI',
    title,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: title, size: 16, color: 'A8A29E', font: 'Calibri' })],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'NoteFlow AI  •  Page ', size: 16, color: 'A8A29E', font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: 'A8A29E', font: 'Calibri' }),
                  new TextRun({ text: ' of ', size: 16, color: 'A8A29E', font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: 'A8A29E', font: 'Calibri' }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function wrapLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n/g, '\n').split('\n')) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length > maxChars) {
        if (current) out.push(current);
        current = word;
      } else {
        current = (current + ' ' + word).trim();
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export async function exportDocumentToPdf(title: string, subtitle: string, body: string, filenameBase: string) {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 48;
  const lineHeight = 14;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  page.drawText('COMMONLY', {
    x: margin,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.35, 0.35, 0.35),
  });
  y -= 24;

  for (const line of wrapLines(title, 58)) {
    page.drawText(line, { x: margin, y, size: 18, font: fontBold, color: rgb(0.04, 0.04, 0.04) });
    y -= 22;
  }

  for (const line of wrapLines(subtitle, 85)) {
    page.drawText(line, { x: margin, y, size: 9.5, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    y -= 13;
  }

  y -= 10;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 0.75,
    color: rgb(0.82, 0.82, 0.82),
  });
  y -= 18;

  // Strip non-WinAnsi chars cleanly so pdf-lib never throws on exotic glyphs
  const safeBody = body.replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '-');
  const lines = wrapLines(safeBody, 88);

  for (const line of lines) {
    if (y < margin + 20) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
    if (!line.trim()) {
      y -= 8;
      continue;
    }
    const isHeading = line.startsWith('#');
    const cleanLine = line.replace(/^#+\s*/, '');
    page.drawText(cleanLine, {
      x: margin,
      y,
      size: isHeading ? 12 : 10,
      font: isHeading ? fontBold : fontRegular,
      color: rgb(0.08, 0.08, 0.08),
    });
    y -= isHeading ? 17 : lineHeight;
  }

  const bytes = await pdfDoc.save();
  const safeName = filenameBase.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 60) || 'commonly-document';
  triggerDownload(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${safeName}.pdf`);
}

export async function exportDocumentToDocx(title: string, subtitle: string, body: string, filenameBase: string) {
  const paragraphs: Paragraph[] = [
    new Paragraph({
      children: [new TextRun({ text: 'COMMONLY', bold: true, size: 18, color: '555555' })],
      spacing: { after: 120 },
    }),
    new Paragraph({
      text: title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 100 },
    }),
    new Paragraph({
      children: [new TextRun({ text: subtitle, italics: true, size: 18, color: '666666' })],
      spacing: { after: 240 },
    }),
  ];

  for (const rawLine of body.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      paragraphs.push(new Paragraph({ text: '', spacing: { after: 80 } }));
      continue;
    }
    if (trimmed.startsWith('## ')) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.replace(/^##\s+/, ''),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 160, after: 80 },
        })
      );
    } else if (trimmed.startsWith('# ')) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.replace(/^#\s+/, ''),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 180, after: 90 },
        })
      );
    } else {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: trimmed, size: 22 })],
          spacing: { after: 80 },
        })
      );
    }
  }

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });
  const blob = await Packer.toBlob(doc);
  const safeName = filenameBase.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 60) || 'commonly-document';
  triggerDownload(blob, `${safeName}.docx`);
}

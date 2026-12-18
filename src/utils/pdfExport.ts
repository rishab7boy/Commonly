import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';

export class UnsupportedCharacterError extends Error {
  unsupportedChars: string[];

  constructor(chars: string[]) {
    super(
      `Some characters cannot be encoded in standard PDF fonts (${chars.join(' ')}). Please replace them with standard English/Latin characters or ASCII equivalents (for example, "Rs." instead of special symbols).`
    );
    this.name = 'UnsupportedCharacterError';
    this.unsupportedChars = chars;
  }
}

export function findUnsupportedWinAnsiChars(text: string, font: PDFFont): string[] {
  const unsupported = new Set<string>();
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    try {
      font.encodeText(ch);
    } catch {
      unsupported.add(ch);
    }
  }
  return Array.from(unsupported);
}

function wrapParagraph(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const normalized = text.replace(/\r\n/g, '\n');
  const rawLines = normalized.split('\n');
  const wrapped: string[] = [];

  for (const rawLine of rawLines) {
    const trimmedRight = rawLine.replace(/\s+$/g, '');
    if (!trimmedRight) {
      wrapped.push('');
      continue;
    }

    const words = trimmedRight.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          wrapped.push(currentLine);
          currentLine = '';
        }
        // Handle single very long word
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const char of word) {
            const next = chunk + char;
            if (font.widthOfTextAtSize(next, fontSize) <= maxWidth) {
              chunk = next;
            } else {
              if (chunk) wrapped.push(chunk);
              chunk = char;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }

    if (currentLine) {
      wrapped.push(currentLine);
    }
  }

  return wrapped;
}

export interface A4DocumentOptions {
  headerLabel?: string;
  title?: string;
  bodyText: string;
  footerNote?: string;
}

export async function generateA4TextPdf(options: A4DocumentOptions): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const combinedText = [options.headerLabel, options.title, options.bodyText, options.footerNote]
    .filter(Boolean)
    .join('\n');
  const badChars = findUnsupportedWinAnsiChars(combinedText, regularFont);
  if (badChars.length > 0) {
    throw new UnsupportedCharacterError(badChars);
  }

  // A4 size in points: 595.28 x 841.89
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 56;
  const marginTop = 60;
  const marginBottom = 56;
  const maxWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < marginBottom + 20) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  };

  if (options.headerLabel) {
    page.drawText(options.headerLabel, {
      x: marginX,
      y: cursorY,
      size: 9,
      font: regularFont,
      color: rgb(0.42, 0.42, 0.42),
    });
    cursorY -= 20;
  }

  if (options.title) {
    const titleLines = wrapParagraph(options.title, boldFont, 15, maxWidth);
    for (const line of titleLines) {
      ensureSpace(22);
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 15,
        font: boldFont,
        color: rgb(0.04, 0.04, 0.04),
      });
      cursorY -= 20;
    }
    page.drawLine({
      start: { x: marginX, y: cursorY + 6 },
      end: { x: pageWidth - marginX, y: cursorY + 6 },
      thickness: 0.75,
      color: rgb(0.85, 0.85, 0.85),
    });
    cursorY -= 14;
  }

  const bodyFontSize = 11;
  const lineHeight = 16.5;
  const bodyLines = wrapParagraph(options.bodyText, regularFont, bodyFontSize, maxWidth);

  for (const line of bodyLines) {
    if (line === '') {
      cursorY -= 9;
      continue;
    }
    ensureSpace(lineHeight);
    page.drawText(line, {
      x: marginX,
      y: cursorY,
      size: bodyFontSize,
      font: regularFont,
      color: rgb(0.08, 0.08, 0.08),
    });
    cursorY -= lineHeight;
  }

  const pages = pdfDoc.getPages();
  pages.forEach((p, index) => {
    const footerLeft = options.footerNote ?? '';
    if (footerLeft) {
      p.drawText(footerLeft, {
        x: marginX,
        y: 28,
        size: 8.5,
        font: regularFont,
        color: rgb(0.45, 0.45, 0.45),
      });
    }
    const pageLabel = `Page ${index + 1} of ${pages.length}`;
    const labelWidth = regularFont.widthOfTextAtSize(pageLabel, 8.5);
    p.drawText(pageLabel, {
      x: pageWidth - marginX - labelWidth,
      y: 28,
      size: 8.5,
      font: regularFont,
      color: rgb(0.45, 0.45, 0.45),
    });
  });

  return pdfDoc.save();
}

export interface ResumeSectionEntry {
  heading: string;
  subheading: string;
  period: string;
  details: string;
}

export interface ResumeExportPayload {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  education: ResumeSectionEntry[];
  experience: ResumeSectionEntry[];
  skills: string;
}

export async function generateResumeA4Pdf(data: ResumeExportPayload): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const allText = [
    data.fullName,
    data.headline,
    data.email,
    data.phone,
    data.location,
    data.summary,
    data.skills,
    ...data.education.flatMap((e) => [e.heading, e.subheading, e.period, e.details]),
    ...data.experience.flatMap((e) => [e.heading, e.subheading, e.period, e.details]),
  ].join('\n');

  const badChars = findUnsupportedWinAnsiChars(allText, regular);
  if (badChars.length > 0) {
    throw new UnsupportedCharacterError(badChars);
  }

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 50;
  const marginTop = 52;
  const marginBottom = 46;
  const maxWidth = pageWidth - marginX * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  const ensureSpace = (heightNeeded: number) => {
    if (cursorY - heightNeeded < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  };

  // Header
  page.drawText(data.fullName || 'Resume', {
    x: marginX,
    y: cursorY,
    size: 20,
    font: bold,
    color: rgb(0.04, 0.04, 0.04),
  });
  cursorY -= 18;

  if (data.headline) {
    page.drawText(data.headline, {
      x: marginX,
      y: cursorY,
      size: 11,
      font: regular,
      color: rgb(0.25, 0.25, 0.25),
    });
    cursorY -= 15;
  }

  const contactLine = [data.email, data.phone, data.location].filter(Boolean).join('  |  ');
  if (contactLine) {
    const contactLines = wrapParagraph(contactLine, regular, 9.5, maxWidth);
    for (const line of contactLines) {
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 9.5,
        font: regular,
        color: rgb(0.35, 0.35, 0.35),
      });
      cursorY -= 13;
    }
  }

  cursorY -= 4;
  page.drawLine({
    start: { x: marginX, y: cursorY },
    end: { x: pageWidth - marginX, y: cursorY },
    thickness: 1,
    color: rgb(0.1, 0.1, 0.1),
  });
  cursorY -= 18;

  const drawSectionHeader = (title: string) => {
    ensureSpace(28);
    page.drawText(title.toUpperCase(), {
      x: marginX,
      y: cursorY,
      size: 9.5,
      font: bold,
      color: rgb(0.04, 0.04, 0.04),
    });
    cursorY -= 6;
    page.drawLine({
      start: { x: marginX, y: cursorY },
      end: { x: pageWidth - marginX, y: cursorY },
      thickness: 0.5,
      color: rgb(0.82, 0.82, 0.82),
    });
    cursorY -= 14;
  };

  if (data.summary.trim()) {
    drawSectionHeader('Profile');
    for (const line of wrapParagraph(data.summary.trim(), regular, 10.5, maxWidth)) {
      if (!line) {
        cursorY -= 6;
        continue;
      }
      ensureSpace(15);
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 10.5,
        font: regular,
        color: rgb(0.1, 0.1, 0.1),
      });
      cursorY -= 15;
    }
    cursorY -= 8;
  }

  const drawEntries = (sectionTitle: string, entries: ResumeSectionEntry[]) => {
    const valid = entries.filter((e) => e.heading.trim() || e.subheading.trim() || e.details.trim());
    if (valid.length === 0) return;

    drawSectionHeader(sectionTitle);
    for (const entry of valid) {
      ensureSpace(34);
      if (entry.heading.trim()) {
        page.drawText(entry.heading.trim(), {
          x: marginX,
          y: cursorY,
          size: 11,
          font: bold,
          color: rgb(0.04, 0.04, 0.04),
        });
      }
      if (entry.period.trim()) {
        const periodWidth = regular.widthOfTextAtSize(entry.period.trim(), 9.5);
        page.drawText(entry.period.trim(), {
          x: pageWidth - marginX - periodWidth,
          y: cursorY,
          size: 9.5,
          font: regular,
          color: rgb(0.35, 0.35, 0.35),
        });
      }
      cursorY -= 14;

      if (entry.subheading.trim()) {
        page.drawText(entry.subheading.trim(), {
          x: marginX,
          y: cursorY,
          size: 10,
          font: regular,
          color: rgb(0.28, 0.28, 0.28),
        });
        cursorY -= 14;
      }

      if (entry.details.trim()) {
        for (const line of wrapParagraph(entry.details.trim(), regular, 10, maxWidth)) {
          if (!line) {
            cursorY -= 5;
            continue;
          }
          ensureSpace(14);
          page.drawText(line, {
            x: marginX,
            y: cursorY,
            size: 10,
            font: regular,
            color: rgb(0.12, 0.12, 0.12),
          });
          cursorY -= 14;
        }
      }
      cursorY -= 8;
    }
  };

  drawEntries('Experience & Projects', data.experience);
  drawEntries('Education', data.education);

  if (data.skills.trim()) {
    drawSectionHeader('Skills');
    for (const line of wrapParagraph(data.skills.trim(), regular, 10, maxWidth)) {
      if (!line) continue;
      ensureSpace(14);
      page.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 10,
        font: regular,
        color: rgb(0.1, 0.1, 0.1),
      });
      cursorY -= 14;
    }
  }

  return pdfDoc.save();
}

export function downloadBytes(bytes: Uint8Array, filename: string, mimeType = 'application/pdf') {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

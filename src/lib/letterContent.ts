import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';

export const BRAND_NAME = 'COMMONLY';
export const BRAND_TAGLINE = 'Finding risks is easy. Fixing them is the hard part.';
export const BRAND_EMAIL = 'connectcommonly@gmail.com';
export const SITE_URL = 'commonly.site';
export const SUBJECT_LINE = 'Introducing Commonly — Company Overview & Platform Capabilities';

export const DEFAULT_FOUNDER = 'Rishab Raj Srivastav';
export const DEFAULT_RECIPIENT = 'Prospective Clients, Engineering Leaders & Partners';
export const DEFAULT_OPENING = 'Dear Partners,';

export const INTRO_PARAGRAPHS = [
  'Most software organizations do not struggle because they lack another detection tool. They struggle because critical findings scatter across repositories, spreadsheets, and message threads without a single owner, a firm deadline, or a reliable path to closure. Left unresolved, those gaps slow delivery, complicate customer security reviews, and gradually erode trust.',
  'Commonly (commonly.site) was founded to bring security visibility and operational accountability together inside one calm, disciplined workspace. Designed for founders, engineering teams, and growing organizations, Commonly replaces fragmented alert backlogs with clear ownership, structured remediation, and practical compliance readiness—without enterprise bloat.',
];

export const CAPABILITIES = [
  {
    numeral: '01',
    title: 'Automated Repository Security Scanning',
    body: 'Connects directly with GitHub repositories to identify known dependency vulnerabilities (via OSV.dev), exposed secrets, and configuration weaknesses—surfacing practical findings that engineering teams can evaluate and resolve without digging through disconnected scanners.',
  },
  {
    numeral: '02',
    title: 'Risk Prioritization & Accountable Ownership',
    body: 'Organizes findings by severity and exposure, assigns a named owner and firm remediation due date, monitors overdue commitments, sends structured reminders and escalations, and preserves a complete audit trail from discovery to verified closure.',
  },
  {
    numeral: '03',
    title: 'Role-Aware Workspace Assistant (Commonly AI)',
    body: 'Operates inside the platform with strict role-based permission checks to trigger live scans, check workspace health, update finding statuses, prepare executive and technical reports, and translate technical risk into clear, plain-language guidance.',
  },
  {
    numeral: '04',
    title: 'Compliance Readiness & Security Questionnaires',
    body: 'Supports SOC 2 and ISO 27001 readiness checklists, structured security questionnaire matching, and a public Trust Center so growing organizations can present their security posture clearly during customer and partner reviews.',
  },
  {
    numeral: '05',
    title: 'Notifications, Alerts & Executive Reporting',
    body: 'Delivers timely email and Slack alerts, sign-in confirmations, and organized workspace notifications alongside concise executive summaries and technical remediation reports tailored for leadership and engineering teams alike.',
  },
  {
    numeral: '06',
    title: 'Operational Clarity & Essential Workflows',
    body: 'Brings essential business documents, governance tasks, and cross-team follow-through together with security operations—reducing context switching and keeping day-to-day execution disciplined inside one unified workspace.',
  },
];

export const CLOSING_LINE =
  'We welcome the opportunity to collaborate with organizations, founders, engineering leaders, and partners who value focused, dependable software. Visit commonly.site to explore the platform, or write directly to connectcommonly@gmail.com to connect with us.';

export interface LetterOptions {
  founderName?: string;
  recipient?: string;
  salutation?: string;
  logoBytes?: Uint8Array | Buffer;
}

function normalizeText(raw: string | undefined, fallback: string, maxLen = 120): string {
  const cleaned = String(raw ?? '').replace(/[\r\n\t]+/g, ' ').trim();
  return (cleaned || fallback).slice(0, maxLen);
}

/** Replace non-WinAnsi glyphs so pdf-lib standard fonts never throw encoding errors. */
function toWinAnsi(value: string): string {
  return value
    .replace(/[\u2014\u2013]/g, ' - ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, '·')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const words = toWinAnsi(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildPlainTextLetter(opts: LetterOptions = {}): string {
  const founderName = normalizeText(opts.founderName, DEFAULT_FOUNDER);
  const recipient = normalizeText(opts.recipient, DEFAULT_RECIPIENT);
  const salutation = normalizeText(opts.salutation, DEFAULT_OPENING, 80);

  return [
    BRAND_NAME,
    BRAND_TAGLINE,
    `${SITE_URL} · ${BRAND_EMAIL}`,
    '',
    '',
    '────────────────────────────────────────────────────',
    '',
    `From     ${founderName}, Founder — Commonly`,
    `To       ${recipient}`,
    `Contact  ${SITE_URL} · ${BRAND_EMAIL}`,
    '',
    'SUBJECT',
    SUBJECT_LINE,
    '',
    salutation,
    '',
    ...INTRO_PARAGRAPHS.flatMap((p) => [p, '']),
    'CORE PLATFORM CAPABILITIES',
    ...CAPABILITIES.map((c) => `${c.numeral}  ${c.title}\n    ${c.body}`),
    '',
    CLOSING_LINE,
    '',
    'With respect and best regards,',
    '',
    founderName,
    'Founder, Commonly',
    `${SITE_URL} · ${BRAND_EMAIL}`,
  ].join('\n');
}

export async function generateLetterPdfBytes(opts: LetterOptions = {}): Promise<Uint8Array> {
  const founderName = normalizeText(opts.founderName, DEFAULT_FOUNDER);
  const recipient = normalizeText(opts.recipient, DEFAULT_RECIPIENT);
  const salutation = normalizeText(opts.salutation, DEFAULT_OPENING, 80);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${BRAND_NAME} - Official Letter`);
  pdfDoc.setAuthor(founderName);
  pdfDoc.setSubject(toWinAnsi(SUBJECT_LINE));

  // Single A4 page matching the exact screenshot layout: 595.28 x 841.89 pt
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 52;
  const contentWidth = pageWidth - marginX * 2;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const black = rgb(0.05, 0.05, 0.05);
  const bodyInk = rgb(0.18, 0.18, 0.18);
  const mutedInk = rgb(0.42, 0.42, 0.42);
  const ruleDark = rgb(0.1, 0.1, 0.1);
  const ruleLight = rgb(0.84, 0.84, 0.84);

  const drawTrackedText = (
    text: string,
    x: number,
    yPos: number,
    size: number,
    font: PDFFont,
    color: ReturnType<typeof rgb>,
    tracking: number
  ) => {
    let cursorX = x;
    for (const char of text) {
      page.drawText(char, { x: cursorX, y: yPos, size, font, color });
      cursorX += font.widthOfTextAtSize(char, size) + tracking;
    }
  };

  let y = pageHeight - 58;
  let textStartX = marginX;

  // Exact Commonly logo mark beside COMMONLY + upright tagline
  if (opts.logoBytes && opts.logoBytes.length > 0) {
    const logoImage = await pdfDoc.embedPng(opts.logoBytes);
    const logoSize = 34;
    page.drawImage(logoImage, {
      x: marginX,
      y: y - 19,
      width: logoSize,
      height: logoSize,
    });
    textStartX = marginX + logoSize + 13;
  }

  drawTrackedText(BRAND_NAME, textStartX, y, 17, fontBold, black, 2.3);

  const siteText = toWinAnsi(SITE_URL);
  const siteWidth = fontBold.widthOfTextAtSize(siteText, 8.6);
  page.drawText(siteText, {
    x: pageWidth - marginX - siteWidth,
    y: y + 3,
    size: 8.6,
    font: fontBold,
    color: black,
  });

  y -= 13.5;
  page.drawText(toWinAnsi(BRAND_TAGLINE), {
    x: textStartX,
    y,
    size: 8.2,
    font: fontRegular,
    color: mutedInk,
  });

  const emailText = toWinAnsi(BRAND_EMAIL);
  const emailWidth = fontRegular.widthOfTextAtSize(emailText, 8.2);
  page.drawText(emailText, {
    x: pageWidth - marginX - emailWidth,
    y: y + 0.5,
    size: 8.2,
    font: fontRegular,
    color: mutedInk,
  });

  // Generous vacant space between COMMONLY header and the divider line
  y -= 42;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.9,
    color: ruleDark,
  });

  // Aligned From / To / Contact rows (exact screenshot style)
  y -= 28;
  const metaRows: Array<[string, string, ReturnType<typeof rgb>]> = [
    ['From', `${founderName}, Founder - Commonly`, bodyInk],
    ['To', recipient, bodyInk],
    ['Contact', `${SITE_URL}  ·  ${BRAND_EMAIL}`, mutedInk],
  ];

  for (const [label, value, color] of metaRows) {
    page.drawText(label, {
      x: marginX,
      y,
      size: 8.9,
      font: fontBold,
      color: black,
    });
    page.drawText(toWinAnsi(value), {
      x: marginX + 60,
      y,
      size: 8.9,
      font: fontRegular,
      color,
    });
    y -= 14.5;
  }

  // Subject row with clean thin top & bottom rules
  y -= 6;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.45,
    color: ruleLight,
  });

  y -= 14.5;
  drawTrackedText('SUBJECT', marginX, y, 7.2, fontBold, mutedInk, 1.0);
  y -= 13.5;
  page.drawText(toWinAnsi(SUBJECT_LINE), {
    x: marginX,
    y,
    size: 10.6,
    font: fontBold,
    color: black,
  });

  y -= 11;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.45,
    color: ruleLight,
  });

  // Salutation + exact intro paragraphs
  y -= 25;
  page.drawText(toWinAnsi(salutation), {
    x: marginX,
    y,
    size: 9.2,
    font: fontBold,
    color: black,
  });
  y -= 16;

  // Paragraph 1
  const p1Lines = wrapText(INTRO_PARAGRAPHS[0], fontRegular, 8.7, contentWidth);
  for (const line of p1Lines) {
    page.drawText(line, { x: marginX, y, size: 8.7, font: fontRegular, color: bodyInk });
    y -= 12.6;
  }

  y -= 8;
  // Paragraph 2 with bold "Commonly (commonly.site)" lead-in matching screenshot
  const p2Lines = wrapText(INTRO_PARAGRAPHS[1], fontRegular, 8.7, contentWidth);
  const boldLead = `Commonly (${SITE_URL})`;
  const boldLeadW = fontBold.widthOfTextAtSize(boldLead, 8.7);
  p2Lines.forEach((line, idx) => {
    if (idx === 0 && line.startsWith(boldLead)) {
      page.drawText(boldLead, { x: marginX, y, size: 8.7, font: fontBold, color: black });
      page.drawText(line.slice(boldLead.length), {
        x: marginX + boldLeadW,
        y,
        size: 8.7,
        font: fontRegular,
        color: bodyInk,
      });
    } else {
      page.drawText(line, { x: marginX, y, size: 8.7, font: fontRegular, color: bodyInk });
    }
    y -= 12.6;
  });

  // CORE PLATFORM CAPABILITIES (exact 01-06 hairline list)
  y -= 10;
  drawTrackedText('CORE PLATFORM CAPABILITIES', marginX, y, 7.6, fontBold, black, 1.15);
  y -= 6;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.9,
    color: ruleDark,
  });

  const capBodyW = contentWidth - 28;
  CAPABILITIES.forEach((item, idx) => {
    y -= 12.5;
    page.drawText(item.numeral, {
      x: marginX,
      y,
      size: 8.2,
      font: fontBold,
      color: mutedInk,
    });
    page.drawText(toWinAnsi(item.title), {
      x: marginX + 28,
      y,
      size: 8.6,
      font: fontBold,
      color: black,
    });
    y -= 10.6;

    const lines = wrapText(item.body, fontRegular, 7.9, capBodyW);
    for (const line of lines) {
      page.drawText(line, {
        x: marginX + 28,
        y,
        size: 7.9,
        font: fontRegular,
        color: bodyInk,
      });
      y -= 10.2;
    }

    y -= 2.5;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: idx < CAPABILITIES.length - 1 ? 0.35 : 0.5,
      color: ruleLight,
    });
  });

  // Closing line
  y -= 15;
  const closingLines = wrapText(CLOSING_LINE, fontRegular, 8.2, contentWidth);
  for (const line of closingLines) {
    page.drawText(line, { x: marginX, y, size: 8.2, font: fontRegular, color: bodyInk });
    y -= 11.4;
  }

  // Signature block (aligned cleanly with site contact on right)
  y -= 14;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.75,
    color: ruleDark,
  });

  y -= 15;
  page.drawText('With respect and best regards,', {
    x: marginX,
    y,
    size: 8.4,
    font: fontRegular,
    color: bodyInk,
  });

  const sigSiteWidth = fontBold.widthOfTextAtSize(siteText, 8.2);
  const sigEmailWidth = fontRegular.widthOfTextAtSize(emailText, 8.0);

  y -= 24;
  page.drawText(toWinAnsi(founderName), {
    x: marginX,
    y,
    size: 11,
    font: fontBold,
    color: black,
  });
  page.drawText(siteText, {
    x: pageWidth - marginX - sigSiteWidth,
    y: y + 2,
    size: 8.2,
    font: fontBold,
    color: black,
  });

  y -= 12.5;
  page.drawText('Founder, Commonly', {
    x: marginX,
    y,
    size: 8.3,
    font: fontRegular,
    color: mutedInk,
  });
  page.drawText(emailText, {
    x: pageWidth - marginX - sigEmailWidth,
    y: y + 1,
    size: 8.0,
    font: fontRegular,
    color: mutedInk,
  });

  // Subtle centered footer
  page.drawLine({
    start: { x: marginX, y: 34 },
    end: { x: pageWidth - marginX, y: 34 },
    thickness: 0.35,
    color: ruleLight,
  });
  const footerText = toWinAnsi(`${BRAND_NAME}   ·   ${SITE_URL}   ·   ${BRAND_EMAIL}`);
  const footerWidth = fontRegular.widthOfTextAtSize(footerText, 7.0);
  page.drawText(footerText, {
    x: (pageWidth - footerWidth) / 2,
    y: 23,
    size: 7.0,
    font: fontRegular,
    color: mutedInk,
  });

  return pdfDoc.save();
}

export async function generateLetterDocxBuffer(opts: LetterOptions = {}): Promise<Buffer> {
  const founderName = normalizeText(opts.founderName, DEFAULT_FOUNDER);
  const recipient = normalizeText(opts.recipient, DEFAULT_RECIPIENT);
  const salutation = normalizeText(opts.salutation, DEFAULT_OPENING, 80);

  const noBorder = {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };

  const brandBlock = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 62, type: WidthType.PERCENTAGE },
            borders: noBorder,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                spacing: { after: 25 },
                children: [
                  ...(opts.logoBytes && opts.logoBytes.length > 0
                    ? [
                        new ImageRun({
                          data: opts.logoBytes,
                          type: 'png',
                          transformation: { width: 32, height: 32 },
                        }),
                        new TextRun({ text: '   ', size: 20, font: 'Inter' }),
                      ]
                    : []),
                  new TextRun({
                    text: BRAND_NAME,
                    bold: true,
                    size: 34,
                    font: 'Inter',
                    color: '0A0A0A',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: BRAND_TAGLINE,
                    size: 16,
                    font: 'Inter',
                    color: '666666',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 38, type: WidthType.PERCENTAGE },
            borders: noBorder,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 20 },
                children: [
                  new TextRun({
                    text: SITE_URL,
                    bold: true,
                    size: 17,
                    font: 'Inter',
                    color: '0A0A0A',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: BRAND_EMAIL,
                    size: 16,
                    font: 'Inter',
                    color: '666666',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 760, right: 860, bottom: 680, left: 860 },
          },
        },
        children: [
          brandBlock,
          // Generous vacant space between COMMONLY header and the divider line
          new Paragraph({ spacing: { after: 400 }, children: [] }),
          new Paragraph({
            spacing: { after: 220 },
            border: {
              top: { color: '171717', space: 1, style: BorderStyle.SINGLE, size: 8 },
            },
            children: [],
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: 'From\t\t', bold: true, size: 17, font: 'Inter', color: '0A0A0A' }),
              new TextRun({ text: `${founderName}, Founder — Commonly`, size: 17, font: 'Inter', color: '262626' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: 'To\t\t', bold: true, size: 17, font: 'Inter', color: '0A0A0A' }),
              new TextRun({ text: recipient, size: 17, font: 'Inter', color: '262626' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 140 },
            children: [
              new TextRun({ text: 'Contact\t\t', bold: true, size: 17, font: 'Inter', color: '0A0A0A' }),
              new TextRun({ text: `${SITE_URL}  ·  ${BRAND_EMAIL}`, size: 17, font: 'Inter', color: '666666' }),
            ],
          }),
          new Paragraph({
            spacing: { before: 60, after: 20 },
            border: {
              top: { color: 'D4D4D4', space: 8, style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new TextRun({ text: 'SUBJECT', bold: true, size: 14, font: 'Inter', color: '666666' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 200 },
            border: {
              bottom: { color: 'D4D4D4', space: 8, style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new TextRun({ text: SUBJECT_LINE, bold: true, size: 20, font: 'Inter', color: '0A0A0A' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 130 },
            children: [
              new TextRun({ text: salutation, bold: true, size: 18, font: 'Inter', color: '0A0A0A' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 100, line: 260 },
            children: [
              new TextRun({ text: INTRO_PARAGRAPHS[0], size: 17, font: 'Inter', color: '262626' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 150, line: 260 },
            children: [
              new TextRun({ text: `Commonly (${SITE_URL})`, bold: true, size: 17, font: 'Inter', color: '0A0A0A' }),
              new TextRun({
                text: INTRO_PARAGRAPHS[1].slice(`Commonly (${SITE_URL})`.length),
                size: 17,
                font: 'Inter',
                color: '262626',
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 80, after: 60 },
            border: {
              bottom: { color: '171717', space: 4, style: BorderStyle.SINGLE, size: 6 },
            },
            children: [
              new TextRun({ text: 'CORE PLATFORM CAPABILITIES', bold: true, size: 15, font: 'Inter', color: '0A0A0A' }),
            ],
          }),
          ...CAPABILITIES.map(
            (c, idx) =>
              new Paragraph({
                spacing: { before: 55, after: 55, line: 220 },
                border:
                  idx < CAPABILITIES.length - 1
                    ? { bottom: { color: 'E5E5E5', space: 4, style: BorderStyle.SINGLE, size: 3 } }
                    : { bottom: { color: 'D4D4D4', space: 6, style: BorderStyle.SINGLE, size: 4 } },
                children: [
                  new TextRun({ text: `${c.numeral}    `, bold: true, size: 16, font: 'Inter', color: '666666' }),
                  new TextRun({ text: `${c.title}\n`, bold: true, size: 16, font: 'Inter', color: '0A0A0A' }),
                  new TextRun({ text: `       ${c.body}`, size: 15, font: 'Inter', color: '333333' }),
                ],
              })
          ),
          new Paragraph({
            spacing: { before: 120, after: 140, line: 240 },
            children: [new TextRun({ text: CLOSING_LINE, size: 16, font: 'Inter', color: '262626' })],
          }),
          new Paragraph({
            spacing: { after: 200 },
            border: {
              top: { color: '171717', space: 8, style: BorderStyle.SINGLE, size: 6 },
            },
            children: [
              new TextRun({ text: 'With respect and best regards,', size: 16, font: 'Inter', color: '262626' }),
            ],
          }),
          new Paragraph({
            spacing: { after: 20 },
            children: [new TextRun({ text: founderName, bold: true, size: 20, font: 'Inter', color: '0A0A0A' })],
          }),
          new Paragraph({
            spacing: { after: 20 },
            children: [new TextRun({ text: 'Founder, Commonly', size: 16, font: 'Inter', color: '666666' })],
          }),
          new Paragraph({
            spacing: { after: 120 },
            children: [new TextRun({ text: `${SITE_URL}  ·  ${BRAND_EMAIL}`, size: 15, font: 'Inter', color: '666666' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            border: {
              top: { color: 'D4D4D4', space: 6, style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new TextRun({ text: `${BRAND_NAME}   ·   ${SITE_URL}   ·   ${BRAND_EMAIL}`, size: 13, font: 'Inter', color: '737373' }),
            ],
          }),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}

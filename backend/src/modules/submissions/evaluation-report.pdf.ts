import PDFDocument from 'pdfkit';
import { PerformanceLevel } from '@prisma/client';

export interface EvaluationReportData {
  courseName: string;
  homeworkName: string;
  teacherName: string;
  students: { fullName: string; code: string | null }[];
  videoCode: number | null;
  publishedAt: Date;
  indicators: {
    name: string;
    description: string | null;
    level: PerformanceLevel;
    /** Descripción del nivel obtenido según la rúbrica. */
    levelDescriptor: string | null;
    teacherComment: string;
  }[];
}

const LEVELS: Record<PerformanceLevel, { label: string; color: string; bg: string }> = {
  AD: { label: 'Logro destacado', color: '#2b8a3e', bg: '#ebfbee' },
  A: { label: 'Logro esperado', color: '#1971c2', bg: '#e7f5ff' },
  B: { label: 'En proceso', color: '#e67700', bg: '#fff9db' },
  C: { label: 'En inicio', color: '#c92a2a', bg: '#fff5f5' },
};
const LEVEL_ORDER: PerformanceLevel[] = ['AD', 'A', 'B', 'C'];

const INK = '#212529';
const MUTED = '#868e96';
const BORDER = '#dee2e6';
const SOFT = '#f8f9fa';
const BRAND = '#364fc7';

const REGULAR = 'Helvetica';
const BOLD = 'Helvetica-Bold';

function formatDate(date: Date) {
  return date.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Lima',
  });
}

/** Informe de resultados por indicador, pensado para entregarse al estudiante. */
export function renderEvaluationReport(data: EvaluationReportData): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 50, bottom: 60, left: 50, right: 50 },
    bufferPages: true,
    info: { Title: `Informe de evaluación - ${data.homeworkName}`, Author: data.teacherName },
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;

  /** Salta de página si lo que sigue no entra; devuelve la y donde dibujar. */
  const ensureSpace = (y: number, needed: number) => {
    if (y + needed <= bottom()) return y;
    doc.addPage();
    return doc.page.margins.top;
  };

  const textHeight = (text: string, font: string, size: number, w: number) =>
    doc.font(font).fontSize(size).heightOfString(text, { width: w, lineGap: 2 });

  /** Título de sección; `keepWith` = alto de lo que debe ir en la misma página. */
  const sectionTitle = (title: string, y: number, keepWith = 30) => {
    y = ensureSpace(y, 30 + keepWith);
    doc.font(BOLD).fontSize(12).fillColor(INK).text(title, left, y);
    const lineY = y + 18;
    doc.moveTo(left, lineY).lineTo(left + width, lineY).lineWidth(1).strokeColor(BRAND).stroke();
    return lineY + 12;
  };

  /** Etiqueta con el nivel: "AD · Logro destacado". Devuelve el ancho usado. */
  const levelPill = (level: PerformanceLevel, x: number, y: number, withLabel = true) => {
    const { label, color, bg } = LEVELS[level];
    const text = withLabel ? `${level}  ·  ${label}` : level;
    doc.font(BOLD).fontSize(9);
    const w = doc.widthOfString(text) + 16;
    doc.roundedRect(x, y, w, 18, 9).fill(bg);
    doc.roundedRect(x, y, w, 18, 9).lineWidth(0.8).strokeColor(color).stroke();
    doc.fillColor(color).text(text, x, y + 5, { width: w, align: 'center', lineBreak: false });
    return w;
  };

  // ── Encabezado ────────────────────────────────────────────────────────────
  doc.rect(0, 0, doc.page.width, 100).fill(BRAND);
  doc.font(BOLD).fontSize(9).fillColor('#dbe4ff').text('INFORME DE EVALUACIÓN', left, 28, {
    characterSpacing: 1.5,
  });
  doc.font(BOLD).fontSize(18).fillColor('#ffffff').text(data.homeworkName, left, 44, {
    width,
    height: 26,
    ellipsis: true,
  });
  doc.font(REGULAR).fontSize(10).fillColor('#dbe4ff').text(data.courseName, left, 70, {
    width,
    lineBreak: false,
    ellipsis: true,
  });

  // ── Datos de la entrega ───────────────────────────────────────────────────
  let y = 122;
  const isGroup = data.students.length > 1;
  const studentsText = data.students
    .map((s) => (s.code ? `${s.fullName} (${s.code})` : s.fullName))
    .join('\n');
  const fields: [string, string][] = [
    [isGroup ? 'Estudiantes (trabajo grupal)' : 'Estudiante', studentsText || '—'],
    ['Docente', data.teacherName],
    ['Código de video', data.videoCode == null ? '—' : String(data.videoCode)],
    ['Fecha de publicación', formatDate(data.publishedAt)],
  ];

  const colW = (width - 30) / 2;
  const pad = 14;
  const rowHeights = [0, 2].map((i) =>
    Math.max(
      ...[fields[i], fields[i + 1]].map(([, v]) => 14 + textHeight(v, BOLD, 10.5, colW - pad)),
    ),
  );
  const boxH = pad * 2 + rowHeights[0] + 10 + rowHeights[1];
  doc.roundedRect(left, y, width, boxH, 6).fill(SOFT);

  let rowY = y + pad;
  [0, 2].forEach((start, r) => {
    [fields[start], fields[start + 1]].forEach(([label, value], c) => {
      const x = left + pad + c * (colW + 30);
      doc.font(REGULAR).fontSize(8.5).fillColor(MUTED).text(label.toUpperCase(), x, rowY, {
        characterSpacing: 0.5,
      });
      doc.font(BOLD).fontSize(10.5).fillColor(INK).text(value, x, rowY + 13, {
        width: colW - pad,
        lineGap: 2,
      });
    });
    rowY += rowHeights[r] + 10;
  });
  y += boxH + 26;

  // ── Resumen ───────────────────────────────────────────────────────────────
  y = sectionTitle('Resumen de resultados', y);

  const numW = 28;
  const pillColW = 150;
  const nameW = width - numW - pillColW - 20;

  doc.font(BOLD).fontSize(8.5).fillColor(MUTED);
  doc.text('N.°', left + 8, y);
  doc.text('INDICADOR', left + numW + 8, y);
  doc.text('NIVEL ALCANZADO', left + width - pillColW, y);
  y += 16;

  data.indicators.forEach((ind, i) => {
    const h = Math.max(30, textHeight(ind.name, REGULAR, 10, nameW) + 14);
    y = ensureSpace(y, h);
    if (i % 2 === 0) doc.rect(left, y, width, h).fill(SOFT);
    doc.font(BOLD).fontSize(10).fillColor(MUTED).text(String(i + 1), left + 8, y + 9);
    doc.font(REGULAR).fontSize(10).fillColor(INK).text(ind.name, left + numW + 8, y + 8, {
      width: nameW,
      lineGap: 2,
    });
    levelPill(ind.level, left + width - pillColW, y + (h - 18) / 2);
    y += h;
  });
  doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.5).strokeColor(BORDER).stroke();
  y += 18;

  // ── Escala ────────────────────────────────────────────────────────────────
  y = ensureSpace(y, 70);
  doc.font(BOLD).fontSize(9).fillColor(MUTED).text('ESCALA DE LOGRO', left, y, {
    characterSpacing: 0.5,
  });
  y += 14;
  const gap = 8;
  const chipW = (width - gap * 3) / 4;
  LEVEL_ORDER.forEach((lvl, i) => {
    const { label, color, bg } = LEVELS[lvl];
    const x = left + i * (chipW + gap);
    doc.roundedRect(x, y, chipW, 36, 5).fill(bg);
    doc.font(BOLD).fontSize(14).fillColor(color).text(lvl, x + 10, y + 11, { lineBreak: false });
    doc.font(REGULAR).fontSize(8.5).fillColor(INK).text(label, x + 40, y + 14, {
      width: chipW - 46,
      lineBreak: false,
    });
  });
  y += 36 + 30;

  // ── Detalle por indicador ─────────────────────────────────────────────────
  const cardPad = 14;
  const innerX = left + cardPad + 4;
  const innerW = width - cardPad * 2 - 4;

  const cards = data.indicators.map((ind) => {
    const comment = ind.teacherComment.trim() || 'Sin comentario.';
    const meaning = ind.levelDescriptor?.trim() || LEVELS[ind.level].label;
    const hTitle = textHeight(ind.name, BOLD, 12, innerW);
    const hDesc = ind.description ? textHeight(ind.description, REGULAR, 9, innerW) + 2 : 0;
    const hMeaning = textHeight(meaning, REGULAR, 9.5, innerW);
    const hComment = textHeight(comment, REGULAR, 10, innerW);
    const height =
      cardPad + 12 + hTitle + hDesc + 8 + 18 + 14 + 13 + hMeaning + 12 + 13 + hComment + cardPad - 4;
    return { ind, comment, meaning, height };
  });

  y = sectionTitle('Detalle por indicador', y, cards[0]?.height ?? 0);

  cards.forEach(({ ind, comment, meaning, height: cardH }, i) => {
    const { color } = LEVELS[ind.level];

    // Si la tarjeta cabe en una página, no se parte entre dos
    const fitsInPage = cardH <= bottom() - doc.page.margins.top;
    if (fitsInPage) y = ensureSpace(y, cardH);

    if (fitsInPage) {
      doc.roundedRect(left, y, width, cardH, 6).lineWidth(0.8).strokeColor(BORDER).stroke();
      doc.rect(left, y, 4, cardH).fill(color);
    }

    let cy = y + cardPad;
    doc.font(BOLD).fontSize(8.5).fillColor(MUTED).text(`INDICADOR ${i + 1}`, innerX, cy, {
      characterSpacing: 0.5,
    });
    cy += 12;
    doc.font(BOLD).fontSize(12).fillColor(INK).text(ind.name, innerX, cy, { width: innerW, lineGap: 2 });
    cy = doc.y;
    if (ind.description) {
      doc.font(REGULAR).fontSize(9).fillColor(MUTED).text(ind.description, innerX, cy + 2, {
        width: innerW,
        lineGap: 2,
      });
      cy = doc.y;
    }
    cy += 8;
    levelPill(ind.level, innerX, cy);
    cy += 18 + 14;

    doc.font(BOLD).fontSize(9).fillColor(INK).text('¿Qué significa este nivel?', innerX, cy);
    doc.font(REGULAR).fontSize(9.5).fillColor('#495057').text(meaning, innerX, cy + 13, {
      width: innerW,
      lineGap: 2,
    });
    cy = doc.y + 12;

    doc.font(BOLD).fontSize(9).fillColor(INK).text('Comentario del docente', innerX, cy);
    doc.font(REGULAR).fontSize(10).fillColor(INK).text(comment, innerX, cy + 13, {
      width: innerW,
      lineGap: 2,
    });

    y = (fitsInPage ? y + cardH : doc.y + cardPad) + 14;
  });

  // ── Pie de página ─────────────────────────────────────────────────────────
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const savedBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // escribir en el margen sin crear otra página
    const fy = doc.page.height - 38;
    doc.moveTo(left, fy - 8).lineTo(left + width, fy - 8).lineWidth(0.5).strokeColor(BORDER).stroke();
    doc.font(REGULAR).fontSize(8).fillColor(MUTED);
    doc.text(`${data.homeworkName} · ${data.courseName}`, left, fy, {
      width: width - 80,
      lineBreak: false,
      ellipsis: true,
    });
    doc.text(`Página ${i - range.start + 1} de ${range.count}`, left + width - 80, fy, {
      width: 80,
      align: 'right',
      lineBreak: false,
    });
    doc.page.margins.bottom = savedBottom;
  }

  doc.end();
  return done;
}

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

/* ─── Helpers ───────────────────────────────────────────────────────────── */

function sanitizeWinAnsi(text: string): string {
  // Standard PDF Helvetica/Times fonts use WinAnsi encoding; replace unsupported glyphs cleanly
  return (text || "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, "*")
    .replace(/\u00B7/g, " - ")
    .replace(/\u09F3/g, "BDT ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ");
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizeWinAnsi(text).trim();
  if (!safe) return [];
  const paragraphs = safe.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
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
  }
  return lines;
}

function triggerBlobDownload(bytes: Uint8Array, filename: string, mime = "application/pdf") {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ─── 1. Cover Page Direct Vector A4 PDF ────────────────────────────────── */

export interface CoverPageExportData {
  taskType: string;
  taskTitle: string;
  courseCode: string;
  courseTitle: string;
  facultyInitial: string;
  facultyName: string;
  program: string;
  department: string;
  semester: string;
  submissionDate: string;
  studentName: string;
  studentCode: string;
}

export type CoverTemplateKey = "classic" | "modern" | "minimal" | "lab";

function drawVectorCrest(page: PDFPage, cx: number, cy: number, radius: number, fontBold: PDFFont) {
  const navy = rgb(30 / 255, 58 / 255, 95 / 255);
  const gold = rgb(217 / 255, 119 / 255, 6 / 255);
  page.drawCircle({
    x: cx,
    y: cy,
    size: radius,
    borderColor: navy,
    borderWidth: 2.5,
    color: rgb(248 / 255, 250 / 255, 252 / 255),
  });
  page.drawCircle({
    x: cx,
    y: cy,
    size: radius - 5,
    borderColor: gold,
    borderWidth: 1,
  });
  const label = "SEU";
  const w = fontBold.widthOfTextAtSize(label, 14);
  page.drawText(label, { x: cx - w / 2, y: cy - 5, size: 14, font: fontBold, color: navy });
}

export async function downloadCoverPagePdf(
  data: CoverPageExportData,
  template: CoverTemplateKey,
  customLogoDataUrl?: string | null
): Promise<void> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const isSerif = template === "classic" || template === "minimal";
  const fontRegular = await pdf.embedFont(
    isSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica
  );
  const fontBold = await pdf.embedFont(
    isSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
  );
  const fontMono = await pdf.embedFont(StandardFonts.CourierBold);

  const navy = rgb(30 / 255, 58 / 255, 95 / 255);
  const amber = rgb(217 / 255, 119 / 255, 6 / 255);
  const slate900 = rgb(15 / 255, 23 / 255, 42 / 255);
  const slate600 = rgb(71 / 255, 85 / 255, 105 / 255);
  const slate200 = rgb(226 / 255, 232 / 255, 240 / 255);
  const slate50 = rgb(248 / 255, 250 / 255, 252 / 255);

  let embeddedLogo: Awaited<ReturnType<typeof pdf.embedPng>> | null = null;
  if (customLogoDataUrl) {
    try {
      if (customLogoDataUrl.startsWith("data:image/png")) {
        embeddedLogo = await pdf.embedPng(customLogoDataUrl);
      } else if (
        customLogoDataUrl.startsWith("data:image/jpeg") ||
        customLogoDataUrl.startsWith("data:image/jpg")
      ) {
        embeddedLogo = await pdf.embedJpg(customLogoDataUrl);
      }
    } catch {
      embeddedLogo = null;
    }
  }

  const marginX = 56;
  const contentW = width - marginX * 2;

  if (template === "classic" || template === "minimal") {
    if (template === "classic") {
      // Decorative double frame
      page.drawRectangle({
        x: 28,
        y: 28,
        width: width - 56,
        height: height - 56,
        borderColor: navy,
        borderWidth: 1.5,
      });
      page.drawRectangle({
        x: 33,
        y: 33,
        width: width - 66,
        height: height - 66,
        borderColor: slate200,
        borderWidth: 0.75,
      });
    }

    let y = height - 86;
    const uni = "SOUTHEAST UNIVERSITY";
    const uniW = fontBold.widthOfTextAtSize(uni, 18);
    page.drawText(uni, { x: (width - uniW) / 2, y, size: 18, font: fontBold, color: navy });
    y -= 18;

    const sub = sanitizeWinAnsi("Permanent Campus · Tejgaon, Dhaka, Bangladesh");
    const subW = fontRegular.widthOfTextAtSize(sub, 10);
    page.drawText(sub, { x: (width - subW) / 2, y, size: 10, font: fontRegular, color: slate600 });
    y -= 28;

    // Crest or Custom Logo
    if (embeddedLogo) {
      const scaled = embeddedLogo.scaleToFit(72, 72);
      page.drawImage(embeddedLogo, {
        x: (width - scaled.width) / 2,
        y: y - scaled.height,
        width: scaled.width,
        height: scaled.height,
      });
      y -= scaled.height + 24;
    } else {
      drawVectorCrest(page, width / 2, y - 34, 34, fontBold);
      y -= 92;
    }

    // Type pill
    const docType = sanitizeWinAnsi(data.taskType.toUpperCase());
    const typeW = fontBold.widthOfTextAtSize(docType, 11);
    page.drawText(docType, { x: (width - typeW) / 2, y, size: 11, font: fontBold, color: amber });
    y -= 26;

    // Task title wrapped & centered
    const titleLines = wrapText(data.taskTitle || `${data.taskType} Title`, fontBold, 20, contentW - 20);
    for (const line of titleLines) {
      const lw = fontBold.widthOfTextAtSize(line, 20);
      page.drawText(line, { x: (width - lw) / 2, y, size: 20, font: fontBold, color: slate900 });
      y -= 26;
    }

    y -= 6;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: width - marginX, y },
      thickness: 1.5,
      color: navy,
    });
    y -= 32;

    // Key-value metadata table
    const rows: Array<[string, string]> = [
      ["Course Code & Section", data.courseCode || "-"],
      ["Course Title", data.courseTitle || "-"],
      ["Submitted To", data.facultyName || "-"],
      ["Faculty Initials", data.facultyInitial || "-"],
      ["Program", data.program || "-"],
      ["Department", data.department || "-"],
      ["Semester", data.semester || "-"],
      ["Submission Date", data.submissionDate || "-"],
    ];

    for (const [label, val] of rows) {
      page.drawText(sanitizeWinAnsi(label), {
        x: marginX + 12,
        y,
        size: 11.5,
        font: fontBold,
        color: slate900,
      });
      page.drawText(":", { x: marginX + 185, y, size: 11.5, font: fontRegular, color: slate600 });
      const valLines = wrapText(val, fontRegular, 11.5, contentW - 210);
      for (const vl of valLines.length ? valLines : ["-"]) {
        page.drawText(vl, { x: marginX + 202, y, size: 11.5, font: fontRegular, color: slate900 });
        y -= 17;
      }
      y -= 8;
    }

    // Submitted By Box near bottom
    const boxY = 92;
    const boxH = 112;
    page.drawRectangle({
      x: marginX,
      y: boxY,
      width: contentW,
      height: boxH,
      color: slate50,
      borderColor: navy,
      borderWidth: 1,
    });
    const sbTitle = "SUBMITTED BY";
    const sbW = fontBold.widthOfTextAtSize(sbTitle, 11);
    page.drawText(sbTitle, {
      x: (width - sbW) / 2,
      y: boxY + boxH - 24,
      size: 11,
      font: fontBold,
      color: navy,
    });
    page.drawText("Student Name", { x: marginX + 20, y: boxY + 56, size: 11, font: fontBold, color: slate600 });
    page.drawText(`:  ${sanitizeWinAnsi(data.studentName || "-")}`, {
      x: marginX + 125,
      y: boxY + 56,
      size: 12,
      font: fontBold,
      color: slate900,
    });
    page.drawText("Student ID", { x: marginX + 20, y: boxY + 28, size: 11, font: fontBold, color: slate600 });
    page.drawText(`:  ${sanitizeWinAnsi(data.studentCode || "0000000000000")}`, {
      x: marginX + 125,
      y: boxY + 28,
      size: 12.5,
      font: fontMono,
      color: navy,
    });
  } else {
    // Modern & Lab Report templates
    const accentColor = template === "lab" ? rgb(14 / 255, 116 / 255, 144 / 255) : navy;
    // Top banner bar
    page.drawRectangle({
      x: 0,
      y: height - 118,
      width,
      height: 118,
      color: accentColor,
    });
    page.drawRectangle({
      x: 0,
      y: height - 123,
      width,
      height: 5,
      color: amber,
    });

    if (embeddedLogo) {
      const scaled = embeddedLogo.scaleToFit(56, 56);
      page.drawImage(embeddedLogo, {
        x: marginX,
        y: height - 86,
        width: scaled.width,
        height: scaled.height,
      });
    } else {
      page.drawCircle({
        x: marginX + 26,
        y: height - 60,
        size: 24,
        borderColor: amber,
        borderWidth: 2,
        color: rgb(1, 1, 1),
      });
      page.drawText("SEU", { x: marginX + 13, y: height - 65, size: 12, font: fontBold, color: accentColor });
    }

    page.drawText("SOUTHEAST UNIVERSITY", {
      x: marginX + 70,
      y: height - 54,
      size: 17,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(sanitizeWinAnsi(`Department of ${data.department || "Computer Science & Engineering"}`), {
      x: marginX + 70,
      y: height - 74,
      size: 10.5,
      font: fontRegular,
      color: rgb(226 / 255, 232 / 255, 240 / 255),
    });
    page.drawText(sanitizeWinAnsi(data.taskType.toUpperCase()), {
      x: marginX + 70,
      y: height - 92,
      size: 9.5,
      font: fontBold,
      color: rgb(251 / 255, 191 / 255, 36 / 255),
    });

    let y = height - 178;
    const titleLines = wrapText(data.taskTitle || `${data.taskType} Title`, fontBold, 22, contentW);
    for (const line of titleLines) {
      page.drawText(line, { x: marginX, y, size: 22, font: fontBold, color: slate900 });
      y -= 28;
    }
    page.drawText(
      sanitizeWinAnsi(`${data.semester || "Current Term"}  |  Submission Date: ${data.submissionDate || "-"}`),
      { x: marginX, y: y - 4, size: 10.5, font: fontRegular, color: slate600 }
    );
    y -= 44;

    // Two-column info card
    const cardH = template === "lab" ? 195 : 165;
    page.drawRectangle({
      x: marginX,
      y: y - cardH,
      width: contentW,
      height: cardH,
      color: slate50,
      borderColor: slate200,
      borderWidth: 1,
    });

    const col1 = marginX + 20;
    const col2 = marginX + contentW / 2 + 12;
    const drawField = (x: number, fy: number, label: string, main: string, sub?: string) => {
      page.drawText(label.toUpperCase(), { x, y: fy, size: 8.5, font: fontBold, color: slate600 });
      page.drawText(sanitizeWinAnsi(main || "-").slice(0, 38), {
        x,
        y: fy - 16,
        size: 12,
        font: fontBold,
        color: slate900,
      });
      if (sub) {
        page.drawText(sanitizeWinAnsi(sub).slice(0, 44), {
          x,
          y: fy - 31,
          size: 10,
          font: fontRegular,
          color: slate600,
        });
      }
    };

    drawField(col1, y - 28, "Course", data.courseCode, data.courseTitle);
    drawField(
      col2,
      y - 28,
      "Submitted To",
      data.facultyName,
      data.facultyInitial ? `Faculty Initials: ${data.facultyInitial}` : "Course Instructor"
    );
    drawField(col1, y - 102, "Program", data.program);
    drawField(col2, y - 102, "Department", data.department);
    if (template === "lab") {
      page.drawText("LAB EVALUATION & REMARKS", {
        x: col1,
        y: y - 162,
        size: 8.5,
        font: fontBold,
        color: accentColor,
      });
      page.drawText("Marks Obtained: _________ / _________    Instructor Signature: ______________________", {
        x: col1,
        y: y - 180,
        size: 9.5,
        font: fontRegular,
        color: slate600,
      });
    }

    // Submitted By Box
    const sbY = 104;
    const sbH = 104;
    page.drawRectangle({
      x: marginX,
      y: sbY,
      width: contentW,
      height: sbH,
      color: rgb(241 / 255, 245 / 255, 249 / 255),
      borderColor: accentColor,
      borderWidth: 1.5,
    });
    page.drawText("SUBMITTED BY", {
      x: marginX + 20,
      y: sbY + sbH - 24,
      size: 9.5,
      font: fontBold,
      color: accentColor,
    });
    drawField(col1, sbY + 56, "Student Name", data.studentName || "-");
    page.drawText("STUDENT ID", { x: col2, y: sbY + 56, size: 8.5, font: fontBold, color: slate600 });
    page.drawText(sanitizeWinAnsi(data.studentCode || "0000000000000"), {
      x: col2,
      y: sbY + 38,
      size: 14,
      font: fontMono,
      color: accentColor,
    });

    const footer = "Southeast University · Permanent Campus · 251/A & 252, Tejgaon Industrial Area, Dhaka-1208";
    const fw = fontRegular.widthOfTextAtSize(footer, 8.5);
    page.drawText(sanitizeWinAnsi(footer), {
      x: (width - fw) / 2,
      y: 44,
      size: 8.5,
      font: fontRegular,
      color: slate600,
    });
  }

  const bytes = await pdf.save();
  const safeCode = (data.courseCode || data.taskType || "SEU")
    .replace(/[^A-Za-z0-9._-]/g, "_")
    .slice(0, 40);
  triggerBlobDownload(bytes, `SEU_CoverPage_${safeCode}.pdf`);
}

/* ─── 2. ATS Resume Selectable Vector A4 PDF ────────────────────────────── */

export interface ResumeExportData {
  name: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  technicalSkills: string;
  softSkills: string;
  languages: string;
  links: Array<{ platform: string; url: string }>;
  education: Array<{ institute: string; degree: string; year: string }>;
  projects: Array<{ name: string; tools: string; description: string; link: string }>;
  experience: Array<{ org: string; role: string; duration: string; details: string }>;
  achievements: string[];
  certifications: string[];
}

export type ResumeTemplateKey = "classic" | "modern" | "compact";

export async function downloadAtsResumePdf(
  data: ResumeExportData,
  template: ResumeTemplateKey = "classic"
): Promise<void> {
  const pdf = await PDFDocument.create();
  const isClassic = template === "classic";
  const isModern = template === "modern";
  const isCompact = template === "compact";

  const fontRegular = await pdf.embedFont(
    isClassic ? StandardFonts.TimesRoman : StandardFonts.Helvetica
  );
  const fontBold = await pdf.embedFont(
    isClassic ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
  );

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = isCompact ? 38 : 46;
  const marginTop = isCompact ? 36 : 46;
  const marginBottom = isCompact ? 34 : 44;
  const contentW = pageWidth - marginX * 2;
  const bodySize = isCompact ? 9 : 10;
  const lineGap = isCompact ? 3 : 4;

  const navy = rgb(30 / 255, 58 / 255, 95 / 255);
  const ink = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(71 / 255, 85 / 255, 105 / 255);
  const rule = isModern ? navy : rgb(148 / 255, 163 / 255, 184 / 255);
  const headingColor = isModern ? navy : ink;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  const ensureSpace = (needed: number) => {
    if (y - needed < marginBottom) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - marginTop;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(30);
    y -= isCompact ? 7 : 10;
    page.drawText(title.toUpperCase(), {
      x: marginX,
      y,
      size: isCompact ? 9.5 : 10.5,
      font: fontBold,
      color: headingColor,
    });
    y -= 4.5;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: isModern ? 1.1 : 0.85,
      color: rule,
    });
    y -= isCompact ? 11 : 14;
  };

  const drawWrapped = (text: string, font: PDFFont, size: number, color = ink, indent = 0) => {
    const lines = wrapText(text, font, size, contentW - indent);
    for (const line of lines) {
      ensureSpace(size + lineGap + 1);
      page.drawText(line, { x: marginX + indent, y, size, font, color });
      y -= size + lineGap;
    }
  };

  // Name + Headline + Contacts
  page.drawText(sanitizeWinAnsi(data.name || "Your Full Name"), {
    x: marginX,
    y,
    size: isCompact ? 18 : 21,
    font: fontBold,
    color: headingColor,
  });
  y -= isCompact ? 17 : 21;

  if (data.title.trim()) {
    drawWrapped(data.title, fontRegular, isCompact ? 10 : 11, muted);
  }

  const contactParts = [
    data.email.trim(),
    data.phone.trim(),
    data.location.trim(),
    ...data.links
      .filter((l) => l.url.trim())
      .map((l) => (l.platform.trim() ? `${l.platform.trim()}: ${l.url.trim()}` : l.url.trim())),
  ].filter(Boolean);

  if (contactParts.length > 0) {
    drawWrapped(contactParts.join("  |  "), fontRegular, isCompact ? 8.5 : 9.5, muted);
  }

  y -= 3;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: isModern ? 1.8 : 1.4,
    color: headingColor,
  });
  y -= isCompact ? 5 : 8;

  if (data.summary.trim()) {
    drawSectionHeading("Summary");
    drawWrapped(data.summary, fontRegular, bodySize, ink);
  }

  if (data.technicalSkills.trim() || data.softSkills.trim() || data.languages.trim()) {
    drawSectionHeading("Skills");
    if (data.technicalSkills.trim()) {
      drawWrapped(`Technical: ${data.technicalSkills}`, fontRegular, bodySize, ink);
    }
    if (data.softSkills.trim()) {
      drawWrapped(`Soft Skills: ${data.softSkills}`, fontRegular, bodySize, ink);
    }
    if (data.languages.trim()) {
      drawWrapped(`Languages: ${data.languages}`, fontRegular, bodySize, ink);
    }
  }

  if (data.education.length > 0) {
    drawSectionHeading("Education");
    for (const ed of data.education) {
      ensureSpace(32);
      const inst = sanitizeWinAnsi(ed.institute || "Southeast University");
      const yr = sanitizeWinAnsi(ed.year || "");
      page.drawText(inst, { x: marginX, y, size: 10.5, font: fontBold, color: ink });
      if (yr) {
        const yw = fontRegular.widthOfTextAtSize(yr, 9.5);
        page.drawText(yr, { x: pageWidth - marginX - yw, y, size: 9.5, font: fontRegular, color: muted });
      }
      y -= 14;
      if (ed.degree.trim()) {
        drawWrapped(ed.degree, fontRegular, 9.5, muted);
      }
      y -= 4;
    }
  }

  if (data.projects.length > 0) {
    drawSectionHeading("Projects");
    for (const pr of data.projects) {
      ensureSpace(36);
      const name = sanitizeWinAnsi(pr.name || "Project");
      const tools = sanitizeWinAnsi(pr.tools || "");
      page.drawText(name, { x: marginX, y, size: 10.5, font: fontBold, color: ink });
      if (tools) {
        const tw = fontRegular.widthOfTextAtSize(tools, 9);
        if (tw < contentW * 0.55) {
          page.drawText(tools, {
            x: pageWidth - marginX - tw,
            y,
            size: 9,
            font: fontRegular,
            color: muted,
          });
        }
      }
      y -= 13;
      if (pr.link.trim()) {
        drawWrapped(`Link: ${pr.link}`, fontRegular, 9, muted);
      }
      if (pr.description.trim()) {
        drawWrapped(pr.description, fontRegular, 9.5, ink);
      }
      y -= 4;
    }
  }

  if (data.experience.length > 0) {
    drawSectionHeading("Experience");
    for (const ex of data.experience) {
      ensureSpace(36);
      const heading = sanitizeWinAnsi([ex.role, ex.org].filter(Boolean).join(" - ") || "Experience");
      const dur = sanitizeWinAnsi(ex.duration || "");
      page.drawText(heading, { x: marginX, y, size: 10.5, font: fontBold, color: ink });
      if (dur) {
        const dw = fontRegular.widthOfTextAtSize(dur, 9.5);
        page.drawText(dur, { x: pageWidth - marginX - dw, y, size: 9.5, font: fontRegular, color: muted });
      }
      y -= 13;
      if (ex.details.trim()) {
        drawWrapped(ex.details, fontRegular, 9.5, ink);
      }
      y -= 4;
    }
  }

  const cleanAch = data.achievements.map((a) => a.trim()).filter(Boolean);
  if (cleanAch.length > 0) {
    drawSectionHeading("Achievements");
    for (const a of cleanAch) {
      drawWrapped(`- ${a}`, fontRegular, 9.5, ink, 6);
    }
  }

  const cleanCerts = data.certifications.map((c) => c.trim()).filter(Boolean);
  if (cleanCerts.length > 0) {
    drawSectionHeading("Certifications");
    for (const c of cleanCerts) {
      drawWrapped(`- ${c}`, fontRegular, 9.5, ink, 6);
    }
  }

  const bytes = await pdf.save();
  const safeName = (data.name || "SEU_Student").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 40);
  triggerBlobDownload(bytes, `${safeName}_ATS_Resume.pdf`);
}

/* ─── 3. Exam Routine Direct 2x PNG Poster & A4 PDF ─────────────────────── */

export interface ExamRoutineExportItem {
  courseCode: string;
  courseTitle: string;
  examType?: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  seatNumber?: string;
  faculty: string;
}

export function downloadExamRoutinePng(
  exams: ExamRoutineExportItem[],
  title = "SEU Exam Routine"
): void {
  if (exams.length === 0 || typeof document === "undefined") return;

  const sorted = [...exams].sort((a, b) =>
    `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
  );

  const width = 1080;
  const pad = 44;
  const headerH = 92;
  const rowH = 82;
  const footerH = 44;
  const height = pad + headerH + sorted.length * (rowH + 12) + footerH + pad;
  const scale = 2;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(scale, scale);

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#0b1220");
  grad.addColorStop(1, "#132238");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Title
  ctx.fillStyle = "#f59e0b";
  ctx.font = "800 28px Inter, system-ui, sans-serif";
  ctx.fillText(title, pad, pad + 28);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 14px Inter, system-ui, sans-serif";
  ctx.fillText(
    `Southeast University · ${sorted.length} Scheduled Exam${sorted.length === 1 ? "" : "s"}`,
    pad,
    pad + 56
  );

  let y = pad + headerH;
  for (const ex of sorted) {
    // Card background
    ctx.fillStyle = "rgba(26, 35, 50, 0.92)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pad, y, width - pad * 2, rowH, 12);
    ctx.fill();
    ctx.stroke();

    // Accent left strip
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(pad, y + 10, 5, rowH - 20);

    // Date column
    const d = new Date(`${ex.date}T00:00:00`);
    const dateText = Number.isNaN(d.getTime())
      ? ex.date
      : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", weekday: "short" });
    ctx.fillStyle = "#fbbf24";
    ctx.font = "700 14px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText(dateText, pad + 22, y + 32);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 12px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText(`${ex.startTime} - ${ex.endTime}`, pad + 22, y + 56);

    // Course details
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 16px Inter, system-ui, sans-serif";
    const typePrefix = ex.examType ? `[${ex.examType.toUpperCase()}] ` : "";
    ctx.fillText(`${typePrefix}${ex.courseCode}  —  ${ex.courseTitle.slice(0, 40)}`, pad + 210, y + 32);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 13px Inter, system-ui, sans-serif";
    const meta = [
      `Room: ${ex.room || "TBA"}`,
      ex.seatNumber ? `Seat: ${ex.seatNumber}` : "",
      ex.faculty && ex.faculty !== "TBA" ? `Faculty: ${ex.faculty}` : "",
    ]
      .filter(Boolean)
      .join("   ·   ");
    ctx.fillText(meta, pad + 210, y + 56);

    y += rowH + 12;
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "500 12px Inter, system-ui, sans-serif";
  ctx.fillText("Generated free with SEU Companion (seu-companion.vercel.app)", pad, height - pad + 4);

  const link = document.createElement("a");
  link.download = "SEU_Exam_Routine.png";
  link.href = canvas.toDataURL("image/png");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadExamRoutinePdf(
  exams: ExamRoutineExportItem[],
  title = "SEU Exam Routine"
): Promise<void> {
  if (exams.length === 0) return;
  const sorted = [...exams].sort((a, b) =>
    `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
  );

  const pdf = await PDFDocument.create();
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(30 / 255, 58 / 255, 95 / 255);
  const ink = rgb(15 / 255, 23 / 255, 42 / 255);
  const muted = rgb(71 / 255, 85 / 255, 105 / 255);
  const border = rgb(203 / 255, 213 / 255, 225 / 255);

  let page = pdf.addPage([595.28, 841.89]);
  let y = 786;

  page.drawText(sanitizeWinAnsi(title), { x: 46, y, size: 18, font: fontBold, color: navy });
  y -= 18;
  page.drawText(
    sanitizeWinAnsi(`Southeast University · ${sorted.length} Scheduled Exam(s)`),
    { x: 46, y, size: 10, font: fontRegular, color: muted }
  );
  y -= 24;

  // Table header
  page.drawRectangle({ x: 46, y: y - 6, width: 503, height: 24, color: navy });
  page.drawText("DATE", { x: 54, y: y + 2, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("TIME", { x: 138, y: y + 2, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("COURSE", { x: 226, y: y + 2, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("ROOM / FACULTY", { x: 422, y: y + 2, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  y -= 28;

  for (const ex of sorted) {
    if (y < 70) {
      page = pdf.addPage([595.28, 841.89]);
      y = 786;
    }
    page.drawText(sanitizeWinAnsi(ex.date), { x: 54, y, size: 9.5, font: fontBold, color: ink });
    page.drawText(sanitizeWinAnsi(`${ex.startTime}-${ex.endTime}`), {
      x: 138,
      y,
      size: 9,
      font: fontRegular,
      color: muted,
    });
    page.drawText(
      sanitizeWinAnsi(`${ex.examType ? `[${ex.examType}] ` : ""}${ex.courseCode} ${ex.courseTitle}`).slice(0, 34),
      {
        x: 226,
        y,
        size: 9.5,
        font: fontBold,
        color: ink,
      }
    );
    const roomSeat = [
      ex.room || "TBA",
      ex.seatNumber ? `Seat ${ex.seatNumber}` : "",
      ex.faculty && ex.faculty !== "TBA" ? `(${ex.faculty})` : "",
    ]
      .filter(Boolean)
      .join(" ");
    page.drawText(sanitizeWinAnsi(roomSeat).slice(0, 24), {
      x: 422,
      y,
      size: 9,
      font: fontRegular,
      color: muted,
    });
    y -= 10;
    page.drawLine({ start: { x: 46, y }, end: { x: 549, y }, thickness: 0.6, color: border });
    y -= 16;
  }

  const bytes = await pdf.save();
  triggerBlobDownload(bytes, "SEU_Exam_Routine.pdf");
}

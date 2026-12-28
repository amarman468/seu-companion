import { ParsedSection } from "@/lib/routine-parser";
import { computeMetrics, minutesToClock, WEEK_DAYS } from "@/lib/routine-ranking";

export const MATRIX_PALETTE = [
  { bg: "#1e3a8a", border: "#3b82f6", text: "#93c5fd" },
  { bg: "#064e3b", border: "#10b981", text: "#6ee7b7" },
  { bg: "#4c1d95", border: "#8b5cf6", text: "#c4b5fd" },
  { bg: "#7f1d1d", border: "#ef4444", text: "#fca5a5" },
  { bg: "#78350f", border: "#f59e0b", text: "#fcd34d" },
  { bg: "#083344", border: "#06b6d4", text: "#67e8f9" },
] as const;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Renders the chosen advising routine (weekly grid + course summary cards) onto
 * an offscreen HTML5 canvas and triggers a PNG download in the browser.
 */
export function exportRoutinePng(
  sections: ParsedSection[],
  courseOrder: string[] = [],
  label = "SEU Weekly Class Routine"
): void {
  if (sections.length === 0 || typeof document === "undefined") return;

  const metrics = computeMetrics(sections);
  const hasFriday = sections.some((s) => s.slots.some((sl) => sl.day === "FRI"));
  const days: readonly string[] = hasFriday
    ? WEEK_DAYS
    : (["SUN", "MON", "TUE", "WED", "THU", "SAT"] as const);

  const validStartHours = sections.flatMap((section) =>
    section.slots
      .map((slot) => (Number.isFinite(slot.startMin) ? Math.floor(slot.startMin / 60) : 8))
      .filter((h) => h >= 0 && h <= 23)
  );
  const validEndHours = sections.flatMap((section) =>
    section.slots
      .map((slot) => (Number.isFinite(slot.endMin) ? Math.ceil(slot.endMin / 60) : 20))
      .filter((h) => h >= 1 && h <= 24)
  );
  const GRID_START = Math.min(8, ...(validStartHours.length ? validStartHours : [8]));
  const GRID_END = Math.max(20, GRID_START + 1, ...(validEndHours.length ? validEndHours : [20]));
  const TOTAL_HOURS = GRID_END - GRID_START;

  const width = 1440;
  const pad = 40;
  const headerH = 82;
  const gridHeaderH = 38;
  const rowH = 84;
  const gridH = gridHeaderH + days.length * rowH;

  const cardCols = 2;
  const cardGap = 14;
  const cardH = 68;
  const cardRows = Math.ceil(sections.length / cardCols);
  const cardsSectionH = 44 + cardRows * (cardH + cardGap);
  const footerH = 34;

  const height = pad + headerH + gridH + 28 + cardsSectionH + footerH + pad;
  const maxIosScale = Math.sqrt(15_500_000 / Math.max(1, width * height));
  const scale = Math.max(1, Math.min(2, window.devicePixelRatio || 1, maxIosScale));

  const colorIdxFor = (code: string) => {
    const idx = order.indexOf(code);
    if (idx >= 0) return idx;
    let hash = 0;
    for (let i = 0; i < code.length; i++) hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
    return hash;
  };

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = "#0a0f1c";
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = "#f59e0b";
  ctx.font = "700 24px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.fillText(label, pad, pad + 26);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  const subtitle = `${sections.length} Courses  ·  ${metrics.totalCredits} Credits  ·  ${metrics.activeDays.length} Campus Days  ·  Window ${minutesToClock(metrics.earliestStart)}–${minutesToClock(metrics.latestEnd)}  ·  Max Gap ${metrics.maxGapMinutes}m`;
  ctx.fillText(subtitle, pad, pad + 54);

  // Grid frame
  const gridX = pad;
  const gridY = pad + headerH;
  const gridW = width - pad * 2;
  const dayColW = 92;
  const timelineW = gridW - dayColW;

  drawRoundedRect(ctx, gridX, gridY, gridW, gridH, 8);
  ctx.fillStyle = "#0d1323";
  ctx.fill();
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Grid header row
  ctx.fillStyle = "#111827";
  ctx.fillRect(gridX + 1, gridY + 1, gridW - 2, gridHeaderH - 1);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DAY", gridX + dayColW / 2, gridY + gridHeaderH / 2);

  const hourW = timelineW / TOTAL_HOURS;
  for (let i = 0; i < TOTAL_HOURS; i++) {
    const x = gridX + dayColW + i * hourW;
    ctx.strokeStyle = "rgba(51, 65, 85, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, gridY);
    ctx.lineTo(x, gridY + gridH);
    ctx.stroke();

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.fillText(
      `${String(GRID_START + i).padStart(2, "0")}:00`,
      x + hourW / 2,
      gridY + gridHeaderH / 2
    );
  }

  // Color assignment consistent with matrix
  const order =
    courseOrder.length > 0
      ? courseOrder
      : Array.from(new Set(sections.map((s) => s.courseCode)));

  // Day rows + class blocks
  days.forEach((day, rowIdx) => {
    const y = gridY + gridHeaderH + rowIdx * rowH;

    // Horizontal divider
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gridX, y);
    ctx.lineTo(gridX + gridW, y);
    ctx.stroke();

    // Day label column
    ctx.fillStyle = "#0d1323";
    ctx.fillRect(gridX + 1, y + 1, dayColW - 1, rowH - 2);

    const daySlots = sections.flatMap((section) =>
      section.slots
        .filter((sl) => sl.day.toUpperCase() === day)
        .map((slot) => ({ slot, section }))
    );

    ctx.textAlign = "center";
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.fillText(day, gridX + dayColW / 2, y + rowH / 2 - 8);

    ctx.fillStyle = "#64748b";
    ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.fillText(
      `${daySlots.length} ${daySlots.length === 1 ? "Class" : "Classes"}`,
      gridX + dayColW / 2,
      y + rowH / 2 + 10
    );

    if (daySlots.length === 0) {
      ctx.fillStyle = "rgba(100, 116, 139, 0.35)";
      ctx.font = "italic 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillText("No Classes Scheduled", gridX + dayColW + timelineW / 2, y + rowH / 2);
      return;
    }

    daySlots.forEach(({ slot, section }) => {
      if (!Number.isFinite(slot.startMin) || !Number.isFinite(slot.endMin)) return;
      const startFromGrid = Math.max(0, slot.startMin - GRID_START * 60);
      const endFromGrid = Math.min(TOTAL_HOURS * 60, slot.endMin - GRID_START * 60);
      if (endFromGrid <= startFromGrid) return;
      const bx = gridX + dayColW + (startFromGrid / (TOTAL_HOURS * 60)) * timelineW + 2;
      const maxAvailableW = Math.max(20, gridX + gridW - bx - 2);
      const bw = Math.min(
        maxAvailableW,
        Math.max(46, ((endFromGrid - startFromGrid) / (TOTAL_HOURS * 60)) * timelineW - 4)
      );
      const by = y + 8;
      const bh = rowH - 16;

      const cIdx = colorIdxFor(section.courseCode);
      const scheme = MATRIX_PALETTE[cIdx % MATRIX_PALETTE.length];

      drawRoundedRect(ctx, bx, by, bw, bh, 5);
      ctx.fillStyle = `${scheme.bg}dd`;
      ctx.fill();
      ctx.strokeStyle = scheme.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(bx + 6, by + 4, bw - 12, bh - 8);
      ctx.clip();

      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = scheme.text;
      ctx.font = "700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillText(`${section.courseCode}.${section.section}`, bx + 8, by + 8);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillText(`@${slot.room} · ${section.facultyInitials}`, bx + 8, by + 27);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillText(`${slot.startTime}–${slot.endTime}`, bx + 8, by + 45);
      ctx.restore();
    });
  });

  // Course summary cards
  const cardsY = gridY + gridH + 28;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#f59e0b";
  ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.fillText("SELECTED COURSE SECTIONS", pad, cardsY);

  const cardW = (gridW - cardGap) / cardCols;
  sections.forEach((sec, idx) => {
    const col = idx % cardCols;
    const row = Math.floor(idx / cardCols);
    const cx = pad + col * (cardW + cardGap);
    const cy = cardsY + 26 + row * (cardH + cardGap);

    const cIdx = colorIdxFor(sec.courseCode);
    const scheme = MATRIX_PALETTE[cIdx % MATRIX_PALETTE.length];

    drawRoundedRect(ctx, cx, cy, cardW, cardH, 6);
    ctx.fillStyle = "#0d1323";
    ctx.fill();
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Accent strip
    ctx.fillStyle = scheme.border;
    ctx.fillRect(cx, cy + 6, 4, cardH - 12);

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx + 12, cy + 4, cardW - 20, cardH - 8);
    ctx.clip();

    ctx.fillStyle = scheme.text;
    ctx.font = "700 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const titlePart = sec.title ? ` — ${sec.title.slice(0, 38)}` : "";
    ctx.fillText(`${sec.courseCode}.${sec.section}${titlePart}`, cx + 16, cy + 12, cardW - 28);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const facLine = `[${sec.facultyInitials}] ${sec.facultyName.slice(0, 28)}`;
    const slotsLine = sec.slots
      .map((sl) => `${sl.day} ${sl.startTime}-${sl.endTime} @${sl.room}`)
      .join(" | ");
    ctx.fillText(`${facLine}  ·  ${slotsLine.slice(0, 56)}`, cx + 16, cy + 38, cardW - 28);
    ctx.restore();
  });

  // Footer stamp
  ctx.fillStyle = "#475569";
  ctx.font = "500 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.fillText("Generated by SEU Companion — Advising Planner", pad, height - pad - 14);

  const safeName = sections
    .map((s) => s.id.replace(/[^A-Za-z0-9._-]/g, ""))
    .join("_")
    .slice(0, 80);
  const fileName = `seu-routine-${safeName || "schedule"}.png`;
  if (typeof canvas.toBlob === "function") {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = fileName;
      link.href = url;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, "image/png");
    return;
  }
  const link = document.createElement("a");
  link.download = fileName;
  link.href = canvas.toDataURL("image/png");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

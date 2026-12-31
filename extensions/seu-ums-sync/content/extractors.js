"use strict";

/**
 * Pure, zero-password, on-demand DOM extractors for https://ums.seu.edu.bd.
 * Runs ONLY when the student clicks "Capture Current UMS Page" in the popup.
 * Refuses immediately on login forms (any visible <input type="password">) and
 * never inspects passwords or cookies.
 */
(function (root) {
  const VALID_GRADES = new Set([
    "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "D", "F", "I", "W", "S", "U", "P", "CR",
  ]);

  const DAY_MAP = {
    SUN: 0, SUNDAY: 0,
    MON: 1, MONDAY: 1,
    TUE: 2, TUES: 2, TUESDAY: 2,
    WED: 3, WEDNESDAY: 3,
    THU: 4, THUR: 4, THURS: 4, THURSDAY: 4,
    FRI: 5, FRIDAY: 5,
    SAT: 6, SATURDAY: 6,
  };

  const MONTH_MAP = {
    JAN: "01", JANUARY: "01",
    FEB: "02", FEBRUARY: "02",
    MAR: "03", MARCH: "03",
    APR: "04", APRIL: "04",
    MAY: "05",
    JUN: "06", JUNE: "06",
    JUL: "07", JULY: "07",
    AUG: "08", AUGUST: "08",
    SEP: "09", SEPT: "09", SEPTEMBER: "09",
    OCT: "10", OCTOBER: "10",
    NOV: "11", NOVEMBER: "11",
    DEC: "12", DECEMBER: "12",
  };

  function cleanText(raw) {
    return String(raw || "").replace(/\s+/g, " ").trim();
  }

  function isVisiblePasswordInput(doc) {
    const inputs = doc.querySelectorAll('input[type="password"]');
    for (const el of inputs) {
      if (el.hidden) continue;
      if (typeof root.getComputedStyle === "function" && el.ownerDocument === doc) {
        try {
          const style = root.getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden") continue;
        } catch {
          // Ignore in JSDOM/synthetic DOM
        }
      }
      return true;
    }
    return false;
  }

  function parseClockTo24h(rawTime, inheritedPeriod) {
    const m = cleanText(rawTime)
      .toUpperCase()
      .match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
    if (!m) return null;
    let h = Number.parseInt(m[1], 10);
    const min = Number.parseInt(m[2], 10);
    const period = m[3] || inheritedPeriod || null;
    if (Number.isNaN(h) || Number.isNaN(min) || min > 59) return null;
    if (period) {
      if (h < 1 || h > 12) return null;
      if (period === "PM" && h !== 12) h += 12;
      if (period === "AM" && h === 12) h = 0;
    } else if (h >= 1 && h <= 7) {
      h += 12;
    } else if (h > 23) {
      return null;
    }
    return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  }

  function parseTimeRange(rawRange) {
    const m = cleanText(rawRange)
      .toUpperCase()
      .match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:~|-|–|TO)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
    if (!m) return null;
    const endPeriodMatch = m[2].match(/\b(AM|PM)\b/i);
    const startHasPeriod = /\b(AM|PM)\b/i.test(m[1]);
    let startInherited = null;
    if (!startHasPeriod && endPeriodMatch) {
      const endPeriod = endPeriodMatch[1].toUpperCase();
      const sh = Number.parseInt(m[1].split(":")[0], 10);
      const eh = Number.parseInt(m[2].split(":")[0], 10);
      if (endPeriod === "PM" && sh >= 7 && sh <= 11 && (eh === 12 || eh < sh)) {
        startInherited = "AM";
      } else {
        startInherited = endPeriod;
      }
    }
    const startTime = parseClockTo24h(m[1], startInherited);
    const endTime = parseClockTo24h(m[2], null);
    if (!startTime || !endTime || endTime <= startTime) return null;
    return { startTime, endTime };
  }

  function parseFlexibleDate(raw) {
    const text = cleanText(raw);
    const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

    const dmy = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
    if (dmy) {
      const dd = dmy[1].padStart(2, "0");
      const mm = dmy[2].padStart(2, "0");
      return `${dmy[3]}-${mm}-${dd}`;
    }

    const dMonY = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(20\d{2})\b/);
    if (dMonY) {
      const mm = MONTH_MAP[dMonY[2].toUpperCase()];
      if (mm) return `${dMonY[3]}-${mm}-${dMonY[1].padStart(2, "0")}`;
    }

    const monDY = text.match(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})\b/);
    if (monDY) {
      const mm = MONTH_MAP[monDY[1].toUpperCase()];
      if (mm) return `${monDY[3]}-${mm}-${monDY[2].padStart(2, "0")}`;
    }

    return null;
  }

  function parseBdtNumber(raw) {
    const cleaned = String(raw || "")
      .replace(/(?:BDT|TK\.?|৳)/gi, "")
      .replace(/,/g, "")
      .trim();
    const m = cleaned.match(/-?\d+(?:\.\d+)?/);
    if (!m) return null;
    const n = Number.parseFloat(m[0]);
    return Number.isFinite(n) ? n : null;
  }

  function readTableRows(table) {
    const headers = [];
    const headerCells = table.querySelectorAll("thead th, thead td");
    if (headerCells.length > 0) {
      headerCells.forEach((cell) => headers.push(cleanText(cell.textContent).toLowerCase()));
    } else {
      const firstRow = table.querySelector("tr");
      if (firstRow) {
        firstRow
          .querySelectorAll("th, td")
          .forEach((cell) => headers.push(cleanText(cell.textContent).toLowerCase()));
      }
    }

    const rows = [];
    const bodyRows = table.querySelectorAll("tbody tr");
    const trList = bodyRows.length > 0 ? bodyRows : table.querySelectorAll("tr");
    trList.forEach((tr, idx) => {
      if (bodyRows.length === 0 && idx === 0 && headers.length > 0) return;
      const cells = [];
      tr.querySelectorAll("td, th").forEach((td) => cells.push(cleanText(td.textContent)));
      if (cells.some((c) => c.length > 0)) {
        rows.push(cells);
      }
    });

    return { headers, rows };
  }

  function findColIndex(headers, patterns) {
    for (let i = 0; i < headers.length; i++) {
      for (const re of patterns) {
        if (re.test(headers[i])) return i;
      }
    }
    return -1;
  }

  function extractProfileFromDoc(doc) {
    const profile = {};
    const bodyText = cleanText(doc.body ? doc.body.innerText || doc.body.textContent : "");

    // Scan key-value table rows or definition lists
    const rows = doc.querySelectorAll("tr, dl > div, [data-ums-field]");
    rows.forEach((row) => {
      const cells = row.querySelectorAll("th, td, dt, dd");
      if (cells.length >= 2) {
        const label = cleanText(cells[0].textContent).toLowerCase();
        const val = cleanText(cells[1].textContent);
        if (!val) return;
        if (!profile.studentId && /(student\s*id|student\s*code|id\s*no)/i.test(label)) {
          const idMatch = val.match(/\b(20\d{7,14})\b/);
          if (idMatch) profile.studentId = idMatch[1];
        } else if (!profile.name && /(student\s*name|full\s*name|^name$)/i.test(label)) {
          if (val.length >= 2 && val.length <= 120 && !/\d{6,}/.test(val)) {
            profile.name = val;
          }
        } else if (!profile.department && /(department|program|discipline)/i.test(label)) {
          profile.department = val.slice(0, 100);
        } else if (!profile.batch && /(batch)/i.test(label)) {
          const batchMatch = val.match(/\b(\d{1,3}(?:st|nd|rd|th)?)\b/i);
          profile.batch = batchMatch ? batchMatch[1] : val.slice(0, 24);
        }
      }
    });

    // Text fallbacks
    if (!profile.studentId) {
      const m = bodyText.match(/(?:Student\s*(?:ID|Code)|ID\s*:)\s*[:#-]?\s*(20\d{7,14})\b/i);
      if (m) profile.studentId = m[1];
    }
    if (!profile.studentId) {
      const emailM = bodyText.match(/\b(20\d{7,14})@seu\.edu\.bd\b/i);
      if (emailM) profile.studentId = emailM[1];
    }
    if (!profile.batch) {
      const bm = bodyText.match(/\bBatch\s*[:#-]?\s*(\d{1,3})\b/i);
      if (bm) profile.batch = bm[1];
    }

    return Object.keys(profile).length > 0 ? profile : null;
  }

  function extractRoutineFromDoc(doc) {
    const items = [];
    const seen = new Set();

    function pushSlot(slot) {
      const key = `${slot.courseCode.toUpperCase()}|${slot.dayOfWeek}|${slot.startTime}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(slot);
    }

    const tables = doc.querySelectorAll("table");
    tables.forEach((table) => {
      const { headers, rows } = readTableRows(table);
      if (headers.length < 2) return;

      const courseCol = findColIndex(headers, [/^course(\s*code)?$/, /^code$/, /course/]);
      const titleCol = findColIndex(headers, [/title/, /course\s*name/]);
      const dayCol = findColIndex(headers, [/^day/, /schedule/, /time/]);
      const timeCol = findColIndex(headers, [/^time/, /slot/]);
      const roomCol = findColIndex(headers, [/room/, /venue/]);
      const facultyCol = findColIndex(headers, [/faculty/, /teacher/, /instructor/]);

      // Skip exam tables or transcript tables
      if (findColIndex(headers, [/grade/, /gpa/, /seat/, /exam\s*date/]) !== -1) return;
      if (courseCol === -1 || (dayCol === -1 && timeCol === -1)) return;

      rows.forEach((cells) => {
        const rawCourse = cells[courseCol] || "";
        const codeM = rawCourse.match(/\b([A-Z]{2,6}\s*-?\s*\d{3,4}[A-Z]?)(?:\.\d+)?\b/i);
        if (!codeM) return;
        const courseCode = codeM[1].replace(/[\s-]+/g, "").toUpperCase();
        const courseName =
          (titleCol !== -1 && cells[titleCol]) ||
          rawCourse.replace(codeM[0], "").replace(/^[:\-\s]+/, "").trim() ||
          courseCode;

        const facultyRaw = facultyCol !== -1 ? cells[facultyCol] || "" : "";
        let facultyInitials = null;
        let teacher = facultyRaw || null;
        const bracketM = facultyRaw.match(/^\[([^\]]+)\]\s*(.*)$/);
        if (bracketM) {
          facultyInitials = bracketM[1].trim().toUpperCase().slice(0, 12);
          teacher = bracketM[2].trim() || null;
        }

        const combinedSchedule = [
          dayCol !== -1 ? cells[dayCol] || "" : "",
          timeCol !== -1 && timeCol !== dayCol ? cells[timeCol] || "" : "",
          roomCol !== -1 ? cells[roomCol] || "" : "",
        ]
          .filter(Boolean)
          .join(" ");

        // Match multiple inline slots like "SUN # 10:00 ~ 11:20 @ SEU611"
        const inlineRe =
          /\b(SUN(?:DAY)?|MON(?:DAY)?|TUE(?:S|SDAY)?|WED(?:NESDAY)?|THU(?:R|RS|RSDAY)?|FRI(?:DAY)?|SAT(?:URDAY)?)\b\s*#?\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?\s*(?:~|-|–|TO)\s*\d{1,2}:\d{2}(?:\s*[AP]M)?)(?:\s*[@#]\s*([A-Z0-9\-\/]+))?/gi;

        let matchedInline = false;
        let m;
        while ((m = inlineRe.exec(combinedSchedule)) !== null) {
          const dayOfWeek = DAY_MAP[m[1].toUpperCase()];
          const range = parseTimeRange(m[2]);
          if (dayOfWeek === undefined || !range) continue;
          matchedInline = true;
          const room =
            (m[3] && m[3].trim()) || (roomCol !== -1 && cells[roomCol] ? cells[roomCol] : null);
          pushSlot({
            courseCode,
            courseName: courseName.slice(0, 120),
            teacher: teacher ? teacher.slice(0, 100) : null,
            facultyInitials,
            room: room ? room.slice(0, 50) : null,
            dayOfWeek,
            startTime: range.startTime,
            endTime: range.endTime,
          });
        }

        if (!matchedInline && dayCol !== -1 && timeCol !== -1) {
          const dayToken = cleanText(cells[dayCol]).toUpperCase().split(/[\s,\/]+/);
          const range = parseTimeRange(cells[timeCol]);
          if (range) {
            dayToken.forEach((tok) => {
              const dayOfWeek = DAY_MAP[tok];
              if (dayOfWeek === undefined) return;
              pushSlot({
                courseCode,
                courseName: courseName.slice(0, 120),
                teacher: teacher ? teacher.slice(0, 100) : null,
                facultyInitials,
                room: roomCol !== -1 && cells[roomCol] ? cells[roomCol].slice(0, 50) : null,
                dayOfWeek,
                startTime: range.startTime,
                endTime: range.endTime,
              });
            });
          }
        }
      });
    });

    return items.slice(0, 100);
  }

  function extractTranscriptFromDoc(doc) {
    const semestersMap = new Map();

    function addCourse(semName, course) {
      const key = semName.toLowerCase();
      if (!semestersMap.has(key)) {
        semestersMap.set(key, { name: semName.slice(0, 60), courses: [] });
      }
      const bucket = semestersMap.get(key);
      if (bucket.courses.length < 30) {
        bucket.courses.push(course);
      }
    }

    const tables = doc.querySelectorAll("table");
    let tableCounter = 0;

    tables.forEach((table) => {
      const { headers, rows } = readTableRows(table);
      if (headers.length < 3) return;

      const gradeCol = findColIndex(headers, [/^grade$/, /letter\s*grade/, /grade\s*earned/]);
      const creditCol = findColIndex(headers, [/credit/, /^cr\.?$/]);
      const courseCol = findColIndex(headers, [/course\s*code/, /^code$/, /course/]);
      const titleCol = findColIndex(headers, [/course\s*(title|name)/, /^title$/]);
      const semCol = findColIndex(headers, [/semester/, /term/]);

      if (gradeCol === -1 || creditCol === -1 || courseCol === -1) return;

      tableCounter++;
      let defaultSemName = `Semester ${tableCounter}`;
      // Look at preceding heading or caption for semester name (e.g. "Spring 2025")
      const caption = table.querySelector("caption");
      const prevEl = table.previousElementSibling;
      const nearbyText = cleanText(
        (caption && caption.textContent) || (prevEl && prevEl.textContent) || ""
      );
      const semMatch = nearbyText.match(/\b((?:Spring|Summer|Fall)\s*20\d{2}|Semester\s*\d+)\b/i);
      if (semMatch) {
        defaultSemName = semMatch[1];
      }

      rows.forEach((cells) => {
        const gradeRaw = cleanText(cells[gradeCol]).toUpperCase();
        if (!VALID_GRADES.has(gradeRaw)) return;

        const credits = Number.parseFloat(cleanText(cells[creditCol]));
        if (!Number.isFinite(credits) || credits < 0 || credits > 12) return;

        const codePart = cleanText(cells[courseCol]);
        const titlePart = titleCol !== -1 && titleCol !== courseCol ? cleanText(cells[titleCol]) : "";
        const courseName = [codePart, titlePart].filter(Boolean).join(" — ").slice(0, 100);
        if (!courseName) return;

        const semName = semCol !== -1 && cells[semCol] ? cleanText(cells[semCol]) : defaultSemName;
        addCourse(semName || defaultSemName, {
          courseName,
          credits,
          grade: gradeRaw,
        });
      });
    });

    return Array.from(semestersMap.values())
      .filter((s) => s.courses.length > 0)
      .slice(0, 30);
  }

  function extractExamsFromDoc(doc) {
    const exams = [];
    const seen = new Set();

    const tables = doc.querySelectorAll("table");
    tables.forEach((table) => {
      const { headers, rows } = readTableRows(table);
      if (headers.length < 3) return;

      const dateCol = findColIndex(headers, [/exam\s*date/, /^date$/]);
      const courseCol = findColIndex(headers, [/course\s*code/, /^code$/, /course/]);
      if (dateCol === -1 || courseCol === -1) return;

      const titleCol = findColIndex(headers, [/title/, /course\s*name/]);
      const timeCol = findColIndex(headers, [/time/, /slot/]);
      const roomCol = findColIndex(headers, [/room/, /hall/, /venue/]);
      const seatCol = findColIndex(headers, [/seat/]);
      const typeCol = findColIndex(headers, [/type/, /exam$/]);
      const facultyCol = findColIndex(headers, [/faculty/, /teacher/, /invigilator/]);

      rows.forEach((cells) => {
        const date = parseFlexibleDate(cells[dateCol]);
        if (!date) return;

        const rawCourse = cells[courseCol] || "";
        const codeM = rawCourse.match(/\b([A-Z]{2,6}\s*-?\s*\d{3,4}[A-Z]?)(?:\.\d+)?\b/i);
        const courseCode = codeM
          ? codeM[1].replace(/[\s-]+/g, "").toUpperCase()
          : rawCourse.slice(0, 40);
        if (!courseCode) return;

        const range = timeCol !== -1 ? parseTimeRange(cells[timeCol]) : null;
        const startTime = range ? range.startTime : "09:00";
        const endTime = range ? range.endTime : "11:00";

        const rawType = (typeCol !== -1 ? cells[typeCol] : "").toLowerCase();
        const examType = rawType.includes("mid")
          ? "Midterm"
          : rawType.includes("lab")
            ? "Lab Exam"
            : rawType.includes("quiz")
              ? "Quiz"
              : "Final";

        const key = `${courseCode}|${examType}|${date}|${startTime}`;
        if (seen.has(key)) return;
        seen.add(key);

        exams.push({
          courseCode,
          courseTitle: titleCol !== -1 ? (cells[titleCol] || "").slice(0, 140) : "",
          examType,
          date,
          startTime,
          endTime,
          room: (roomCol !== -1 && cells[roomCol] ? cells[roomCol] : "TBA").slice(0, 60),
          seatNumber: seatCol !== -1 ? (cells[seatCol] || "").slice(0, 40) : "",
          faculty: (facultyCol !== -1 && cells[facultyCol] ? cells[facultyCol] : "TBA").slice(0, 100),
        });
      });
    });

    return exams.slice(0, 100);
  }

  function extractTuitionFromDoc(doc) {
    let totalPayableBdt = null;
    let totalPaidBdt = null;
    let totalDueBdt = null;
    let waiverPercent = null;
    let semesterLabel = null;
    const installments = [];

    const bodyText = cleanText(doc.body ? doc.body.innerText || doc.body.textContent : "");
    const semM = bodyText.match(/\b((?:Spring|Summer|Fall)\s*20\d{2})\b/i);
    if (semM) semesterLabel = semM[1];

    // Scan summary key-value rows
    const rows = doc.querySelectorAll("tr");
    rows.forEach((tr) => {
      const cells = [];
      tr.querySelectorAll("th, td").forEach((c) => cells.push(cleanText(c.textContent)));
      if (cells.length < 2) return;
      const label = cells[0].toLowerCase();
      const val = parseBdtNumber(cells[cells.length - 1]);
      if (val === null) return;

      if (totalPayableBdt === null && /(total\s*(payable|bill|charge)|net\s*payable)/i.test(label)) {
        totalPayableBdt = Math.max(0, val);
      } else if (totalPaidBdt === null && /(total\s*(paid|received|payment))/i.test(label)) {
        totalPaidBdt = Math.max(0, val);
      } else if (totalDueBdt === null && /(total\s*due|current\s*(due|balance)|net\s*due|outstanding)/i.test(label)) {
        totalDueBdt = val;
      } else if (waiverPercent === null && /waiver|scholarship/i.test(label) && val >= 0 && val <= 100) {
        waiverPercent = val;
      }
    });

    // Scan installment tables
    const tables = doc.querySelectorAll("table");
    tables.forEach((table) => {
      const { headers, rows: tRows } = readTableRows(table);
      const instCol = findColIndex(headers, [/installment/, /particular/, /description/]);
      const amtCol = findColIndex(headers, [/amount/, /payable/, /bdt/]);
      if (instCol === -1 || amtCol === -1) return;

      const dueCol = findColIndex(headers, [/due\s*date/, /deadline/, /^date$/]);
      const statusCol = findColIndex(headers, [/status/]);

      tRows.forEach((cells) => {
        const label = cells[instCol];
        if (!label || !/installment|registration|midterm|final/i.test(label)) return;
        const amountBdt = parseBdtNumber(cells[amtCol]);
        if (amountBdt === null || amountBdt < 0) return;

        const rawStatus = statusCol !== -1 ? cells[statusCol].toUpperCase() : "";
        const status = rawStatus.includes("PAID")
          ? "PAID"
          : rawStatus.includes("PARTIAL")
            ? "PARTIAL"
            : rawStatus.includes("DUE") || rawStatus.includes("OVERDUE")
              ? "DUE"
              : "UPCOMING";

        if (installments.length < 12) {
          installments.push({
            label: label.slice(0, 60),
            dueDate: dueCol !== -1 && cells[dueCol] ? cells[dueCol].slice(0, 30) : null,
            amountBdt,
            status,
          });
        }
      });
    });

    if (totalPayableBdt === null && totalPaidBdt === null && totalDueBdt === null) {
      return null;
    }

    const payable = totalPayableBdt ?? Math.max(0, (totalPaidBdt ?? 0) + Math.max(0, totalDueBdt ?? 0));
    const paid = totalPaidBdt ?? Math.max(0, payable - Math.max(0, totalDueBdt ?? 0));
    const due = totalDueBdt ?? payable - paid;

    return {
      semesterLabel,
      totalPayableBdt: payable,
      totalPaidBdt: paid,
      totalDueBdt: due,
      waiverPercent,
      installments,
    };
  }

  function extractAllFromDocument(doc) {
    if (isVisiblePasswordInput(doc)) {
      return {
        ok: false,
        onLoginPage: true,
        error:
          "Sign into ums.seu.edu.bd first. For your security, this extension never reads login or password pages.",
      };
    }

    const profile = extractProfileFromDoc(doc);
    const routine = extractRoutineFromDoc(doc);
    const cgpa = extractTranscriptFromDoc(doc);
    const exams = extractExamsFromDoc(doc);
    const tuition = extractTuitionFromDoc(doc);

    const detectedSections = [];
    if (profile) detectedSections.push("profile");
    if (routine.length > 0) detectedSections.push("routine");
    if (cgpa.length > 0) detectedSections.push("cgpa");
    if (exams.length > 0) detectedSections.push("exams");
    if (tuition) detectedSections.push("tuition");

    return {
      ok: true,
      onLoginPage: false,
      pageUrl: doc.location ? String(doc.location.href || "") : "",
      detectedSections,
      data: {
        ...(profile ? { profile } : {}),
        ...(routine.length > 0 ? { routine } : {}),
        ...(cgpa.length > 0 ? { cgpa } : {}),
        ...(exams.length > 0 ? { exams } : {}),
        ...(tuition ? { tuition } : {}),
      },
    };
  }

  const api = {
    extractAllFromDocument,
    extractProfileFromDoc,
    extractRoutineFromDoc,
    extractTranscriptFromDoc,
    extractExamsFromDoc,
    extractTuitionFromDoc,
    isVisiblePasswordInput,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.__SEU_UMS_EXTRACTORS__ = api;
    return extractAllFromDocument(root.document);
  }
})(typeof globalThis !== "undefined" ? globalThis : window);

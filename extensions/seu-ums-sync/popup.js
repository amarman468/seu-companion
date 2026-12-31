"use strict";

const statusPill = document.getElementById("statusPill");
const pairSection = document.getElementById("pairSection");
const tokenInput = document.getElementById("tokenInput");
const saveTokenBtn = document.getElementById("saveTokenBtn");
const captureBtn = document.getElementById("captureBtn");
const clearStagedBtn = document.getElementById("clearStagedBtn");
const syncBtn = document.getElementById("syncBtn");
const jsonPreview = document.getElementById("jsonPreview");
const feedbackEl = document.getElementById("feedback");

let currentState = {
  syncToken: null,
  tokenExpiresAt: null,
  studentId: null,
  staged: {},
};

function showFeedback(text, isError) {
  feedbackEl.textContent = text;
  feedbackEl.className = `feedback ${isError ? "err" : "ok"}`;
}

function clearFeedback() {
  feedbackEl.className = "feedback hidden";
  feedbackEl.textContent = "";
}

function sendBg(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (res) => resolve(res || { ok: false, error: "No response" }));
  });
}

function buildSelectedPayload() {
  const staged = currentState.staged || {};
  const payload = {
    source: "extension",
    mode: { routine: "replace", cgpa: "replace", exams: "replace" },
  };

  const checked = new Set();
  document.querySelectorAll('#checklist input[type="checkbox"]').forEach((cb) => {
    if (cb.checked && !cb.disabled) checked.add(cb.dataset.section);
  });

  // Always include profile.studentId if captured so backend can verify account ownership
  if (staged.profile) {
    if (checked.has("profile")) {
      payload.profile = staged.profile;
    } else if (staged.profile.studentId) {
      payload.profile = { studentId: staged.profile.studentId };
    }
  }
  if (checked.has("routine") && Array.isArray(staged.routine) && staged.routine.length > 0) {
    payload.routine = staged.routine;
  }
  if (checked.has("cgpa") && Array.isArray(staged.cgpa) && staged.cgpa.length > 0) {
    payload.cgpa = staged.cgpa;
  }
  if (checked.has("exams") && Array.isArray(staged.exams) && staged.exams.length > 0) {
    payload.exams = staged.exams;
  }
  if (checked.has("tuition") && staged.tuition) {
    payload.tuition = staged.tuition;
  }

  return { payload, selectedCount: checked.size };
}

function renderState() {
  const hasToken = Boolean(currentState.syncToken);
  if (hasToken) {
    statusPill.textContent = currentState.studentId
      ? `Paired · ${currentState.studentId}`
      : "Paired ✓";
    statusPill.className = "pill pill-ok";
    pairSection.style.display = "none";
  } else {
    statusPill.textContent = "Not Paired";
    statusPill.className = "pill pill-muted";
    pairSection.style.display = "flex";
  }

  const staged = currentState.staged || {};

  const updateRow = (section, available, label) => {
    const cb = document.querySelector(`#checklist input[data-section="${section}"]`);
    const countEl = document.querySelector(`[data-count="${section}"]`);
    if (!cb || !countEl) return;
    countEl.textContent = label;
    if (available) {
      if (cb.disabled) cb.checked = true;
      cb.disabled = false;
    } else {
      cb.checked = false;
      cb.disabled = true;
    }
  };

  updateRow(
    "profile",
    Boolean(staged.profile),
    staged.profile ? staged.profile.studentId || staged.profile.name || "Captured" : "Not captured"
  );
  updateRow(
    "routine",
    Array.isArray(staged.routine) && staged.routine.length > 0,
    `${Array.isArray(staged.routine) ? staged.routine.length : 0} slots`
  );
  const semCount = Array.isArray(staged.cgpa) ? staged.cgpa.length : 0;
  const courseCount = semCount
    ? staged.cgpa.reduce((acc, s) => acc + (Array.isArray(s.courses) ? s.courses.length : 0), 0)
    : 0;
  updateRow("cgpa", semCount > 0, semCount > 0 ? `${semCount} sem (${courseCount})` : "0 sem");
  updateRow(
    "exams",
    Array.isArray(staged.exams) && staged.exams.length > 0,
    `${Array.isArray(staged.exams) ? staged.exams.length : 0} exams`
  );
  updateRow(
    "tuition",
    Boolean(staged.tuition),
    staged.tuition
      ? `Due ৳${Math.round(Number(staged.tuition.totalDueBdt || 0)).toLocaleString()}`
      : "Not captured"
  );

  const { payload, selectedCount } = buildSelectedPayload();
  jsonPreview.textContent = JSON.stringify(payload, null, 2);
  syncBtn.disabled = !hasToken || selectedCount === 0;
}

document.querySelectorAll('#checklist input[type="checkbox"]').forEach((cb) => {
  cb.addEventListener("change", () => {
    const { payload, selectedCount } = buildSelectedPayload();
    jsonPreview.textContent = JSON.stringify(payload, null, 2);
    syncBtn.disabled = !currentState.syncToken || selectedCount === 0;
  });
});

saveTokenBtn.addEventListener("click", async () => {
  clearFeedback();
  const token = tokenInput.value.trim();
  if (!token.startsWith("seu_sync_")) {
    showFeedback("Paste a valid seu_sync_... code from /dashboard/ums-sync.", true);
    return;
  }
  saveTokenBtn.disabled = true;
  const pairRes = await sendBg({ type: "SEU_PAIR_TOKEN", token });
  if (!pairRes.ok) {
    showFeedback(pairRes.error || "Could not pair code.", true);
    saveTokenBtn.disabled = false;
    return;
  }
  const checkRes = await sendBg({ type: "SEU_CHECK_CONNECTION" });
  const stateRes = await sendBg({ type: "SEU_GET_STATE" });
  if (stateRes.ok) currentState = stateRes.state;
  renderState();
  if (checkRes.ok) {
    showFeedback(`Connected to SEU Companion (${checkRes.data.studentId || "verified"})!`, false);
    tokenInput.value = "";
  } else {
    showFeedback(checkRes.error || "Token rejected or expired.", true);
  }
  saveTokenBtn.disabled = false;
});

captureBtn.addEventListener("click", async () => {
  clearFeedback();
  captureBtn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url || !tab.url.startsWith("https://ums.seu.edu.bd/")) {
      showFeedback(
        "Open https://ums.seu.edu.bd/ in your active tab, sign in, and visit a data page first.",
        true
      );
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content/extractors.js"],
    });
    const extracted = results && results[0] ? results[0].result : null;
    if (!extracted || !extracted.ok) {
      showFeedback(
        (extracted && extracted.error) || "Could not read academic tables from this UMS page.",
        true
      );
      return;
    }

    if (!extracted.detectedSections || extracted.detectedSections.length === 0) {
      showFeedback(
        "No UMS Profile, Routine, Grade Sheet, Exam, or Ledger table found on this page. Navigate to one of those UMS pages and click Capture again.",
        true
      );
      return;
    }

    // Merge newly captured sections into existing staged bundle
    const merged = { ...(currentState.staged || {}) };
    if (extracted.data.profile) {
      merged.profile = { ...(merged.profile || {}), ...extracted.data.profile };
    }
    if (extracted.data.routine) merged.routine = extracted.data.routine;
    if (extracted.data.cgpa) merged.cgpa = extracted.data.cgpa;
    if (extracted.data.exams) merged.exams = extracted.data.exams;
    if (extracted.data.tuition) merged.tuition = extracted.data.tuition;

    currentState.staged = merged;
    await sendBg({ type: "SEU_SAVE_STAGED", staged: merged });
    renderState();
    showFeedback(
      `Captured: ${extracted.detectedSections.join(", ")}. You can capture more UMS tabs or click Sync now.`,
      false
    );
  } catch (err) {
    showFeedback(err instanceof Error ? err.message : "Capture failed.", true);
  } finally {
    captureBtn.disabled = false;
  }
});

clearStagedBtn.addEventListener("click", async () => {
  clearFeedback();
  currentState.staged = {};
  await sendBg({ type: "SEU_CLEAR_STAGED" });
  renderState();
});

syncBtn.addEventListener("click", async () => {
  clearFeedback();
  const { payload, selectedCount } = buildSelectedPayload();
  if (selectedCount === 0) {
    showFeedback("Select at least one captured section to sync.", true);
    return;
  }
  if (!payload.profile || !payload.profile.studentId) {
    if (currentState.studentId) {
      payload.profile = { ...(payload.profile || {}), studentId: currentState.studentId };
    } else {
      showFeedback(
        "Capture your UMS Profile (or a page showing your SEU Student ID) first so we can verify account ownership.",
        true
      );
      return;
    }
  }

  syncBtn.disabled = true;
  syncBtn.textContent = "Syncing...";
  const res = await sendBg({ type: "SEU_PUSH_SYNC", payload });
  syncBtn.textContent = "Sync Selected to SEU Companion";

  if (!res.ok) {
    showFeedback(res.error || "Sync failed.", true);
    const stateRes = await sendBg({ type: "SEU_GET_STATE" });
    if (stateRes.ok) currentState = stateRes.state;
    renderState();
    return;
  }

  const stateRes = await sendBg({ type: "SEU_GET_STATE" });
  if (stateRes.ok) currentState = stateRes.state;
  renderState();
  showFeedback(
    `Synced ${(res.data.syncedSections || []).join(", ")} successfully! Your SEU Companion dashboard is updated.`,
    false
  );
});

(async function init() {
  const stateRes = await sendBg({ type: "SEU_GET_STATE" });
  if (stateRes.ok) {
    currentState = stateRes.state;
  }
  if (currentState.syncToken) {
    const checkRes = await sendBg({ type: "SEU_CHECK_CONNECTION" });
    if (checkRes.ok && checkRes.data && checkRes.data.studentId) {
      currentState.studentId = checkRes.data.studentId;
    } else if (!checkRes.ok) {
      const refreshed = await sendBg({ type: "SEU_GET_STATE" });
      if (refreshed.ok) currentState = refreshed.state;
    }
  }
  renderState();
})();

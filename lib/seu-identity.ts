/**
 * Pure Southeast University (SEU) student email & identity helpers.
 *
 * SEU issues institutional student Google Workspace emails strictly in the format:
 *   <numeric_student_id>@seu.edu.bd  (e.g. 2021110000123@seu.edu.bd)
 *
 * Security & anti-abuse guarantees:
 *   1. Supplemental format guard: requires pure ASCII digits (9–16 digits) starting with
 *      a valid SEU admission year prefix (2002 through next calendar year) before
 *      `@seu.edu.bd` — rejecting fake/short IDs like `123456@seu.edu.bd`, `+alias`,
 *      dot tricks, and non-SEU domains.
 *   2. Cryptographic ownership check: students must authenticate via SEU Google Workspace
 *      OAuth (`email_verified === true` and Hosted Domain `hd === "seu.edu.bd"`), proving
 *      they own a real mailbox issued by SEU IT.
 *   3. ADMIN and DRIVER accounts remain exempt via `canRoleUseEmail()` and
 *      `canRoleUsePasswordAuth()`.
 */

export const SEU_STUDENT_EMAIL_DOMAIN = "seu.edu.bd";
export const SEU_FOUNDING_YEAR = 2002;
export const SEU_STUDENT_ID_MIN_DIGITS = 9;
export const SEU_STUDENT_ID_MAX_DIGITS = 16;

export const SEU_STUDENT_EMAIL_REGEX = /^(\d{9,16})@seu\.edu\.bd$/;

export const SEU_STUDENT_EMAIL_ERROR =
  "Students can only sign in with their official SEU student email (e.g. 2021110000123@seu.edu.bd).";

export const SEU_GOOGLE_SIGNIN_REQUIRED_ERROR =
  "Students must sign in with their verified SEU Google account (id@seu.edu.bd). Email & password sign-in is reserved for Admin and Driver accounts.";

export const SEU_WORKSPACE_REQUIRED_ERROR =
  "Please sign in with your official SEU Google Workspace account (id@seu.edu.bd), not a personal Gmail account.";

export function normalizeSeuEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Validates that a numeric SEU Student ID starts with a plausible SEU admission year
 * (SEU was founded in 2002; allows up to `referenceYear + 1` for early spring admits).
 */
export function isPlausibleSeuStudentId(
  studentId: string,
  referenceYear: number = new Date().getUTCFullYear()
): boolean {
  if (!/^\d{9,16}$/.test(studentId)) return false;
  const admissionYear = Number.parseInt(studentId.slice(0, 4), 10);
  const maxYear = Math.max(SEU_FOUNDING_YEAR + 1, referenceYear + 1);
  return admissionYear >= SEU_FOUNDING_YEAR && admissionYear <= maxYear;
}

/**
 * Extracts the numeric SEU Student ID from a valid `id@seu.edu.bd` email,
 * or returns `null` if the address does not satisfy SEU student email format rules.
 */
export function extractSeuStudentId(
  rawEmail: string | null | undefined,
  referenceYear?: number
): string | null {
  if (typeof rawEmail !== "string") return null;
  const normalized = normalizeSeuEmail(rawEmail);
  const match = SEU_STUDENT_EMAIL_REGEX.exec(normalized);
  if (!match) return null;
  const id = match[1];
  return isPlausibleSeuStudentId(id, referenceYear) ? id : null;
}

export function isSeuStudentEmail(
  rawEmail: string | null | undefined,
  referenceYear?: number
): boolean {
  return extractSeuStudentId(rawEmail, referenceYear) !== null;
}

/**
 * Verifies that an OAuth Google profile genuinely belongs to a verified
 * SEU Google Workspace mailbox (`email_verified === true` AND `hd === "seu.edu.bd"`).
 */
export function isGoogleProfileVerifiedForSeu(
  profile: { email_verified?: unknown; hd?: unknown } | null | undefined
): boolean {
  if (!profile || profile.email_verified !== true) {
    return false;
  }
  return (
    typeof profile.hd === "string" &&
    profile.hd.trim().toLowerCase() === SEU_STUDENT_EMAIL_DOMAIN
  );
}

/**
 * Role-aware email policy:
 * - ADMIN and DRIVER accounts may use any valid email address.
 * - STUDENT (and default/unassigned) accounts must use `id@seu.edu.bd`.
 */
export function canRoleUseEmail(
  role: string | null | undefined,
  rawEmail: string | null | undefined
): boolean {
  if (role === "ADMIN" || role === "DRIVER") {
    return true;
  }
  return isSeuStudentEmail(rawEmail);
}

/**
 * Password-based Credentials sign-in policy:
 * - Reserved exclusively for ADMIN and DRIVER accounts.
 * - STUDENT accounts must authenticate through verified SEU Google Workspace OAuth.
 */
export function canRoleUsePasswordAuth(role: string | null | undefined): boolean {
  return role === "ADMIN" || role === "DRIVER";
}

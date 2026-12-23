/**
 * Pure Southeast University (SEU) student email & identity helpers.
 *
 * SEU issues institutional student Google Workspace emails strictly in the format:
 *   <numeric_student_id>@seu.edu.bd  (e.g. 2021110000123@seu.edu.bd)
 *
 * Allowing ONLY pure ASCII digits before `@seu.edu.bd` (no `+alias`, no dots, no non-SEU
 * domains) ensures:
 *   1. Only real SEU student IDs can sign up or sign in as STUDENT accounts.
 *   2. Students cannot abuse Gmail `+alias` or dot tricks to claim multiple free 1st semesters.
 *   3. ADMIN and DRIVER accounts remain exempt via `canRoleUseEmail()`.
 */

export const SEU_STUDENT_EMAIL_DOMAIN = "seu.edu.bd";
export const SEU_STUDENT_ID_MIN_DIGITS = 6;
export const SEU_STUDENT_ID_MAX_DIGITS = 16;

export const SEU_STUDENT_EMAIL_REGEX = /^(\d{6,16})@seu\.edu\.bd$/;

export const SEU_STUDENT_EMAIL_ERROR =
  "Students can only sign in with their official SEU student email (e.g. 2021110000123@seu.edu.bd).";

export function normalizeSeuEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Extracts the numeric SEU Student ID from a valid `id@seu.edu.bd` email,
 * or returns `null` if the address is not a valid SEU student email.
 */
export function extractSeuStudentId(rawEmail: string | null | undefined): string | null {
  if (typeof rawEmail !== "string") return null;
  const normalized = normalizeSeuEmail(rawEmail);
  const match = SEU_STUDENT_EMAIL_REGEX.exec(normalized);
  return match ? match[1] : null;
}

export function isSeuStudentEmail(rawEmail: string | null | undefined): boolean {
  return extractSeuStudentId(rawEmail) !== null;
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

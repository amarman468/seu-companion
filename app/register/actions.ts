"use server";

import { headers } from "next/headers";
import prisma from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import { SEU_PROGRAMS, SEU_DEPARTMENTS } from "@/lib/constants";
import { isGoogleOAuthConfigured } from "@/auth";
import { getLiveAppSettings, getLiveMembershipConfig } from "@/lib/site-config";
import { computeFreeFirstSemesterExpiry } from "@/lib/membership";
import {
  extractSeuStudentId,
  isSeuStudentEmail,
  SEU_STUDENT_EMAIL_ERROR,
} from "@/lib/seu-identity";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100, "Name is too long"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Invalid email address")
    .max(254)
    .refine((val) => isSeuStudentEmail(val), SEU_STUDENT_EMAIL_ERROR),
  studentId: z.string().trim().max(40, "Student ID is too long").optional().default(""),
  department: z.string().trim().min(1, "Program / Department is required"),
  batch: z.string().trim().min(1, "Batch is required").max(20, "Batch is too long"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long"),
});

export async function getAuthProviders() {
  return { google: isGoogleOAuthConfigured };
}

export async function registerUser(formData: FormData) {
  try {
    const appSettings = await getLiveAppSettings();
    if (!appSettings.features.registrations) {
      return {
        error: "New student registrations are temporarily paused by the administrator.",
      };
    }

    const reqHeaders = await headers();
    const clientIp = resolveClientIp(reqHeaders) || "unknown";

    const rateLimit = await checkPersistentRateLimit(`register:${clientIp}`, {
      maxRequests: 5,
      windowSeconds: 300,
    });
    if (!rateLimit.success) {
      return { error: `Too many registration attempts. Try again in ${rateLimit.resetInSeconds}s.` };
    }

    const rawData = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      studentId: String(formData.get("studentId") ?? ""),
      department: String(formData.get("department") ?? ""),
      batch: String(formData.get("batch") ?? ""),
      password: String(formData.get("password") ?? ""),
    };

    const parsed = registerSchema.safeParse(rawData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message };
    }

    const { name, email, studentId: submittedStudentId, department, batch, password } = parsed.data;

    const extractedStudentId = extractSeuStudentId(email);
    if (!extractedStudentId) {
      return { error: SEU_STUDENT_EMAIL_ERROR };
    }
    if (submittedStudentId && submittedStudentId !== extractedStudentId) {
      return {
        error: `Student ID must match your SEU email ID (${extractedStudentId}).`,
      };
    }
    const studentId = extractedStudentId;

    // Resolve program ID or department code to departmentCode
    const matchedProgram = SEU_PROGRAMS.find((p) => p.id === department);
    const resolvedDeptCode =
      matchedProgram?.departmentCode ||
      SEU_DEPARTMENTS.find((d) => d.code === department)?.code;

    if (!resolvedDeptCode) {
      return { error: "Please select a valid SEU program" };
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          { studentId },
        ],
      },
    });

    if (existingUser) {
      return { error: "User with this email or Student ID already exists" };
    }

    const [dept, membershipConfig] = await Promise.all([
      prisma.department.findUnique({
        where: { code: resolvedDeptCode },
      }),
      getLiveMembershipConfig().catch(() => ({
        freeFirstSemesterEnabled: true,
        semesterDurationDays: 120,
      })),
    ]);

    const freeFirstSemesterGranted = Boolean(membershipConfig.freeFirstSemesterEnabled);
    const membershipExpiresAt = freeFirstSemesterGranted
      ? computeFreeFirstSemesterExpiry(membershipConfig.semesterDurationDays)
      : null;

    const hashedPassword = await bcrypt.hash(password, 12);

    await prisma.user.create({
      data: {
        name,
        email,
        studentId,
        passwordHash: hashedPassword,
        batch,
        departmentId: dept?.id ?? null,
        membershipStatus: freeFirstSemesterGranted ? "ACTIVE" : "UNPAID",
        membershipExpiresAt,
      },
    });

    return { success: true, freeFirstSemesterGranted };
  } catch (error: unknown) {
    console.error("Registration error:", error);
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return { error: "User with this email or Student ID already exists" };
    }
    return { error: "Something went wrong" };
  }
}

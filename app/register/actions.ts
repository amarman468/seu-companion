"use server";

import prisma from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { z } from "zod"

// Server-side validation schema using Zod
const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100, "Name is too long"),
  email: z.string().email("Invalid email address"),
  studentId: z.string().min(1, "Student ID is required"),
  department: z.string().min(1, "Department is required"),
  batch: z.string().min(1, "Batch is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long"),
})

export async function registerUser(formData: FormData) {
  try {
    const rawData = {
      name: formData.get("name") as string,
      email: formData.get("email") as string,
      studentId: formData.get("studentId") as string,
      department: formData.get("department") as string,
      batch: formData.get("batch") as string,
      password: formData.get("password") as string,
    }

    // Validate with Zod
    const parsed = registerSchema.safeParse(rawData)
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]
      return { error: firstError.message }
    }

    const { name, email, studentId, department, batch, password } = parsed.data

    // Check if user exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { studentId }]
      }
    })

    if (existingUser) {
      return { error: "User with this email or Student ID already exists" }
    }

    // Find or create the department
    const dept = await prisma.department.findUnique({
      where: { code: department }
    })

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12)

    // Create user with all fields including department and batch
    await prisma.user.create({
      data: {
        name,
        email,
        studentId,
        passwordHash: hashedPassword,
        batch: batch || null,
        departmentId: dept?.id ?? null,
      }
    })

    return { success: true }
  } catch (error: unknown) {
    console.error("Registration error:", error)
    return { error: "Something went wrong" }
  }
}

import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireStudentOrAdmin } from "@/lib/auth-guards";
import { ACTIVATE_PATH, DRIVER_PORTAL_PATH } from "@/lib/role-access";
import { formatDhakaDate } from "@/lib/timezone";
import { ServerMaintenanceView } from "@/components/ServerMaintenanceView";
import { ProfileClient } from "./ProfileClient";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const guard = await requireStudentOrAdmin();
  if (!guard.ok) {
    if (guard.status === 503) {
      return <ServerMaintenanceView message={guard.error} />;
    }
    if (guard.status === 402) {
      redirect(ACTIVATE_PATH);
    }
    if (guard.status === 403) {
      if (guard.error.includes("Driver")) {
        redirect(DRIVER_PORTAL_PATH);
      }
      redirect("/login?error=AccountSuspended");
    }
    redirect("/login?callbackUrl=%2Fdashboard%2Fprofile");
  }

  // Fetch safe user profile fields from DB (never serialize passwordHash or raw storage keys to client)
  const user = await prisma.user.findUnique({
    where: { id: guard.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      studentId: true,
      batch: true,
      image: true,
      role: true,
      membershipExpiresAt: true,
      updatedAt: true,
      department: {
        select: {
          name: true,
          code: true,
        },
      },
    },
  });

  if (!user) {
    redirect("/login?callbackUrl=%2Fdashboard%2Fprofile");
  }

  return (
    <ProfileClient
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        studentId: user.studentId,
        batch: user.batch,
        hasImage: Boolean(user.image),
        avatarVersion: user.updatedAt.getTime(),
        department: user.department,
        role: user.role,
        membershipExpiresLabel: user.membershipExpiresAt
          ? formatDhakaDate(user.membershipExpiresAt)
          : null,
      }}
    />
  );
}

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { ACTIVATE_PATH, DRIVER_PORTAL_PATH } from "@/lib/role-access";
import { hasActiveMembership } from "@/lib/membership";
import { formatDhakaDate } from "@/lib/timezone";
import { ProfileClient } from "./ProfileClient";

export default async function ProfilePage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login?callbackUrl=%2Fdashboard%2Fprofile");
  }

  // Fetch safe user profile fields from DB (never serialize passwordHash to client)
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      studentId: true,
      batch: true,
      image: true,
      role: true,
      isBanned: true,
      membershipStatus: true,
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

  if (user.isBanned) {
    redirect("/login?error=AccountSuspended");
  }

  if (user.role === "DRIVER") {
    redirect(DRIVER_PORTAL_PATH);
  }

  if (!hasActiveMembership(user.role, user.membershipStatus, user.membershipExpiresAt)) {
    redirect(ACTIVATE_PATH);
  }

  return (
    <ProfileClient
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        studentId: user.studentId,
        batch: user.batch,
        image: user.image,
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

import prisma from "@/lib/prisma";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { PublicBusClient, type PublicBusMarker } from "./PublicBusClient";

export const metadata = buildToolMetadata("bus");
export const revalidate = 30;

async function getPublicLiveBuses(): Promise<PublicBusMarker[]> {
  try {
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    const routeNameById = new Map(SEU_BUS_SCHEDULES.map((r) => [r.id, r.name]));

    const activeSessions = await prisma.busSession.findMany({
      where: {
        isActive: true,
        locations: {
          some: { timestamp: { gte: fifteenMinsAgo } },
        },
      },
      include: {
        locations: {
          orderBy: { timestamp: "desc" },
          take: 1,
        },
      },
      take: 20,
    });

    return activeSessions
      .filter((s) => s.locations.length > 0)
      .map((s) => {
        const loc = s.locations[0];
        return {
          id: s.id,
          routeId: s.routeId,
          routeName: routeNameById.get(s.routeId) || `Route ${s.routeId}`,
          latitude: loc.latitude,
          longitude: loc.longitude,
          speed: loc.speed,
        };
      });
  } catch {
    return [];
  }
}

export default async function PublicBusPage() {
  const liveBuses = await getPublicLiveBuses();

  return (
    <>
      <ToolStructuredData slug="bus" />
      <PublicBusClient initialLiveBuses={liveBuses} />
    </>
  );
}

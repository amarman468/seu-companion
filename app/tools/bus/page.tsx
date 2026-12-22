import prisma from "@/lib/prisma";
import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getLiveBusRoutes } from "@/lib/site-config";
import { PublicBusClient } from "./PublicBusClient";

export const metadata = buildToolMetadata("bus");
export const revalidate = 30;

async function getPublicActiveBusCount(): Promise<number> {
  try {
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    return await prisma.busSession.count({
      where: {
        isActive: true,
        locations: {
          some: { timestamp: { gte: fifteenMinsAgo } },
        },
      },
    });
  } catch {
    return 0;
  }
}

export default async function PublicBusPage() {
  const [activeBusCount, routes] = await Promise.all([
    getPublicActiveBusCount(),
    getLiveBusRoutes(),
  ]);

  return (
    <>
      <ToolStructuredData slug="bus" />
      <PublicBusClient activeBusCount={activeBusCount} routes={routes} />
    </>
  );
}

import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { getOfficialSeuCalendar, getOfficialSeuNotices } from "@/lib/seu-live-sync";
import { getLiveCampusGuide } from "@/lib/site-config";
import { getDhakaIsoDate } from "@/lib/timezone";
import { SeuHubClient } from "./SeuHubClient";

export const metadata = buildToolMetadata("seu-hub");
export const revalidate = 3600;

export default async function SeuHubPage() {
  const [noticesData, calendarData, campusGuide] = await Promise.all([
    getOfficialSeuNotices(),
    getOfficialSeuCalendar(),
    getLiveCampusGuide(),
  ]);
  const initialTodayIso = getDhakaIsoDate();

  return (
    <>
      <ToolStructuredData slug="seu-hub" />
      <SeuHubClient
        noticesData={noticesData}
        calendarData={calendarData}
        campusGuide={campusGuide}
        initialTodayIso={initialTodayIso}
      />
    </>
  );
}

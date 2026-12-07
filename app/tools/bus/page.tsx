import { buildToolMetadata } from "@/lib/seo";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { PublicBusClient } from "./PublicBusClient";

export const metadata = buildToolMetadata("bus");

export default function PublicBusPage() {
  return (
    <>
      <ToolStructuredData slug="bus" />
      <PublicBusClient />
    </>
  );
}

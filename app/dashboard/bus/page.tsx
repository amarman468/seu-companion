import { getLiveAppSettings, getLiveBusRoutes } from "@/lib/site-config";
import BusTrackerClient from "./BusTrackerClient";

export default async function BusPage() {
  const [routes, settings] = await Promise.all([
    getLiveBusRoutes(),
    getLiveAppSettings(),
  ]);

  return (
    <BusTrackerClient
      routes={routes}
      liveTrackingEnabled={settings.features.busLiveTracking}
    />
  );
}

"use client";
import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function createBusDivIcon(label: string) {
  const safeLabel = label.replace(/[^a-zA-Z0-9 -]/g, "").slice(0, 8) || "BUS";
  return L.divIcon({
    className: "seu-bus-marker",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#f59e0b;color:#0f1724;font-weight:800;font-size:11px;border:3px solid #0f1724;box-shadow:0 4px 12px rgba(0,0,0,0.45);">${safeLabel}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

export interface MapProps {
  locations: {
    id?: string;
    routeId: string;
    latitude: number;
    longitude: number;
    routeName?: string;
    speed?: number | null;
  }[];
}

function MapAutoCenter({ locations }: { locations: MapProps["locations"] }) {
  const map = useMap();
  const routeSet = locations
    .map((location) => location.routeId)
    .sort()
    .join(",");

  useEffect(() => {
    if (locations.length === 1) {
      map.flyTo([locations[0].latitude, locations[0].longitude], 14, { animate: true });
    } else if (locations.length > 1) {
      const bounds = L.latLngBounds(
        locations.map((l) => [l.latitude, l.longitude] as [number, number])
      );
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
    // Recenter when the set of active routes changes, not on every GPS coordinate refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSet, map]);
  return null;
}

export default function Map({ locations }: MapProps) {
  // Default center: SEU Permanent Campus (Tejgaon, Dhaka)
  const defaultCenter: [number, number] = [23.7697, 90.4044];

  const validLocations = useMemo(
    () =>
      locations.filter(
        (loc) =>
          Number.isFinite(loc.latitude) &&
          Number.isFinite(loc.longitude) &&
          loc.latitude >= -90 &&
          loc.latitude <= 90 &&
          loc.longitude >= -180 &&
          loc.longitude <= 180
      ),
    [locations]
  );

  // Key icon cache by unique route IDs so polling new GPS coordinates never recreates DivIcons
  const routeKey = useMemo(
    () => Array.from(new Set(validLocations.map((l) => l.routeId))).sort().join(","),
    [validLocations]
  );

  const iconsByRoute = useMemo(() => {
    const map = new globalThis.Map<string, L.DivIcon>();
    if (!routeKey) return map;
    for (const routeId of routeKey.split(",")) {
      map.set(routeId, createBusDivIcon(`R${routeId}`));
    }
    return map;
  }, [routeKey]);

  const fallbackIcon = useMemo(() => createBusDivIcon("BUS"), []);

  return (
    <div className="h-[280px] sm:h-[360px] lg:h-[420px] w-full rounded-xl overflow-hidden border border-border shadow-inner">
      <MapContainer
        center={defaultCenter}
        zoom={12}
        style={{ height: "100%", width: "100%", zIndex: 10 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapAutoCenter locations={validLocations} />

        {validLocations.map((loc, idx) => (
          <Marker
            key={loc.id || `${loc.routeId}-${idx}`}
            position={[loc.latitude, loc.longitude]}
            icon={iconsByRoute.get(loc.routeId) || fallbackIcon}
          >
            <Popup className="rounded-xl overflow-hidden">
              <div className="font-semibold">{loc.routeName || `Route ${loc.routeId}`}</div>
              <div className="text-xs text-gray-500 mt-1">Live GPS Active</div>
              {loc.speed != null && Number.isFinite(loc.speed) && (
                <div className="text-xs mt-1">Speed: {Math.round(loc.speed * 3.6)} km/h</div>
              )}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair } from "lucide-react";
import { toast } from "sonner";

function createBusDivIcon(label: string) {
  const safeLabel = label.replace(/[^a-zA-Z0-9 -]/g, "").slice(0, 8) || "BUS";
  const fontSize = safeLabel.length > 5 ? "8px" : safeLabel.length > 3 ? "9.5px" : "11px";
  return L.divIcon({
    className: "seu-bus-marker",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#f59e0b;color:#0f1724;font-weight:800;font-size:${fontSize};line-height:1;padding:0 2px;overflow:hidden;white-space:nowrap;border:3px solid #0f1724;box-shadow:0 4px 12px rgba(0,0,0,0.45);">${safeLabel}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

function getContrastingInk(hex: string): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return "#ffffff";
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? "#0f172a" : "#ffffff";
}

function createStopDivIcon(index: number, color: string, isEnd: boolean) {
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#f59e0b";
  const bg = isEnd ? "#1e3a5f" : safeColor;
  const ink = isEnd ? "#ffffff" : getContrastingInk(bg);
  const label = isEnd ? "SEU" : String(index + 1);
  const size = isEnd ? 32 : 24;
  return L.divIcon({
    className: "seu-stop-marker",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:${ink};font-weight:800;font-size:${isEnd ? "10px" : "11px"};border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createUserDivIcon() {
  return L.divIcon({
    className: "seu-user-marker",
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.28);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

interface RouteStopPin {
  name: string;
  time: string;
  location?: string;
  lat: number;
  lng: number;
}

interface MapProps {
  locations: {
    id?: string;
    routeId: string;
    latitude: number;
    longitude: number;
    routeName?: string;
    speed?: number | null;
  }[];
  routePolyline?: {
    id: string;
    color: string;
    stops: RouteStopPin[];
  } | null;
  showLocateMe?: boolean;
  heightClass?: string;
}

function MapAutoCenter({
  locations,
  routePolyline,
  userPos,
}: {
  locations: MapProps["locations"];
  routePolyline?: MapProps["routePolyline"];
  userPos: [number, number] | null;
}) {
  const map = useMap();
  const routeSet = locations
    .map((location) => location.routeId)
    .sort()
    .join(",");
  const polyId = routePolyline?.id ?? "";

  useEffect(() => {
    if (routePolyline && routePolyline.stops.length > 1) {
      const bounds = L.latLngBounds(
        routePolyline.stops.map((s) => [s.lat, s.lng] as [number, number])
      );
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
      return;
    }
    if (routePolyline && routePolyline.stops.length === 1) {
      map.flyTo([routePolyline.stops[0].lat, routePolyline.stops[0].lng], 14, { animate: true });
      return;
    }
    if (locations.length === 1) {
      map.flyTo([locations[0].latitude, locations[0].longitude], 14, { animate: true });
    } else if (locations.length > 1) {
      const bounds = L.latLngBounds(
        locations.map((l) => [l.latitude, l.longitude] as [number, number])
      );
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeSet, polyId, map]);

  useEffect(() => {
    if (userPos) {
      map.flyTo(userPos, 14, { animate: true });
    }
  }, [userPos, map]);

  // Keep Leaflet tiles synced when sidebar collapses or mobile orientation rotates
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const container = map.getContainer();
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [map]);

  return null;
}

export default function Map({
  locations,
  routePolyline = null,
  showLocateMe = false,
  heightClass = "h-[min(55dvh,280px)] sm:h-[min(55dvh,360px)] lg:h-[min(65dvh,440px)]",
}: MapProps) {
  const defaultCenter: [number, number] = [23.7694, 90.4048];
  const [userPos, setUserPos] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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

  const stopIcons = useMemo(() => {
    if (!routePolyline) return [];
    const total = routePolyline.stops.length;
    return routePolyline.stops.map((_, idx) =>
      createStopDivIcon(idx, routePolyline.color, idx === total - 1)
    );
  }, [routePolyline]);

  const fallbackIcon = useMemo(() => createBusDivIcon("BUS"), []);
  const userIcon = useMemo(() => createUserDivIcon(), []);

  const handleLocateMe = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Location is not supported by this browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        setUserPos([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
      },
      (err) => {
        if (!mountedRef.current) return;
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          toast.error("Location permission denied. Enable GPS access to center on your position.");
        } else {
          toast.error("Could not determine your location right now.");
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div
      className={`relative ${heightClass} max-h-[min(68dvh,540px)] w-full rounded-xl overflow-hidden border border-border shadow-inner`}
    >
      <MapContainer
        center={defaultCenter}
        zoom={12}
        style={{ height: "100%", width: "100%", zIndex: 10 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapAutoCenter
          locations={validLocations}
          routePolyline={routePolyline}
          userPos={userPos}
        />

        {routePolyline && routePolyline.stops.length >= 1 && (
          <>
            {routePolyline.stops.length > 1 && (
              <Polyline
                positions={routePolyline.stops.map((s) => [s.lat, s.lng] as [number, number])}
                pathOptions={{
                  color: routePolyline.color,
                  weight: 4.5,
                  opacity: 0.88,
                }}
              />
            )}
            {routePolyline.stops.map((stop, idx) => (
              <Marker
                key={`${routePolyline.id}-${idx}-${stop.name}`}
                position={[stop.lat, stop.lng]}
                icon={stopIcons[idx]}
              >
                <Popup maxWidth={220} className="rounded-xl overflow-hidden">
                  <div className="font-bold text-slate-900 text-xs">
                    #{idx + 1} · {stop.name}
                  </div>
                  <div className="text-[11px] font-mono text-amber-700 font-semibold mt-0.5">
                    Pickup: {stop.time}
                  </div>
                  {stop.location && (
                    <div className="text-[11px] text-slate-600 mt-0.5">{stop.location}</div>
                  )}
                </Popup>
              </Marker>
            ))}
          </>
        )}

        {userPos && (
          <Marker position={userPos} icon={userIcon}>
            <Popup>
              <div className="font-semibold text-xs text-slate-900">Your Location</div>
            </Popup>
          </Marker>
        )}

        {validLocations.map((loc, idx) => (
          <Marker
            key={loc.id || `${loc.routeId}-${idx}`}
            position={[loc.latitude, loc.longitude]}
            icon={iconsByRoute.get(loc.routeId) || fallbackIcon}
          >
            <Popup maxWidth={220} className="rounded-xl overflow-hidden">
              <div className="font-semibold">{loc.routeName || `Route ${loc.routeId}`}</div>
              <div className="text-xs text-gray-500 mt-1">Live GPS Active</div>
              {loc.speed != null && Number.isFinite(loc.speed) && (
                <div className="text-xs mt-1">Speed: {Math.round(loc.speed * 3.6)} km/h</div>
              )}
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {showLocateMe && (
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          aria-label="Center map on my location"
          title="Locate Me"
          className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 min-h-10 px-3.5 py-2.5 rounded-xl bg-bg-card/95 border border-border text-xs font-semibold text-text-primary shadow-lg hover:border-accent disabled:opacity-50"
        >
          <Crosshair className={`w-3.5 h-3.5 text-accent ${locating ? "animate-spin" : ""}`} />
          {locating ? "Locating..." : "Locate Me"}
        </button>
      )}
    </div>
  );
}

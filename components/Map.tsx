"use client";
import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Custom Bus Icon
const busIcon = new L.Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/3448/3448339.png', // Temporary bus icon url
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -16],
});

interface MapProps {
  locations: {
    id?: string;
    routeId: string;
    latitude: number;
    longitude: number;
    routeName?: string;
    speed?: number | null;
  }[];
}

// Center map on the first available location or default to Dhaka
function MapAutoCenter({ locations }: { locations: MapProps["locations"] }) {
  const map = useMap();
  useEffect(() => {
    if (locations.length > 0) {
      map.flyTo([locations[0].latitude, locations[0].longitude], 14, { animate: true });
    }
  }, [locations, map]);
  return null;
}

export default function Map({ locations }: MapProps) {
  // Default center: Dhaka
  const defaultCenter: [number, number] = [23.8103, 90.4125];

  return (
    <div className="h-[400px] w-full rounded-xl overflow-hidden border border-border shadow-inner">
      <MapContainer
        center={defaultCenter}
        zoom={12}
        style={{ height: "100%", width: "100%", zIndex: 10 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapAutoCenter locations={locations} />
        
        {locations.map((loc) => (
          <Marker 
            key={loc.id || loc.routeId} 
            position={[loc.latitude, loc.longitude]}
            icon={busIcon}
          >
            <Popup className="rounded-xl overflow-hidden">
              <div className="font-semibold">{loc.routeName || loc.routeId}</div>
              <div className="text-xs text-gray-500 mt-1">Live Tracking Active</div>
              {loc.speed && <div className="text-xs mt-1">Speed: {Math.round(loc.speed * 3.6)} km/h</div>}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

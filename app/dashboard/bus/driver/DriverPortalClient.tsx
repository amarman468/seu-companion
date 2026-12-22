"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Bus,
  UploadCloud,
  MapPin,
  CheckCircle,
  Navigation,
  ArrowRight,
  Radio,
  Clock,
  ShieldCheck,
  Gauge,
  Square,
} from "lucide-react";
import {
  createBusSession,
  uploadValidationPhoto,
  broadcastLocation,
  endBusSession,
  verifyBusSession,
} from "./actions";
import { SEU_BUS_SCHEDULES, type BusRoute } from "@/lib/bus-schedules";
import { formatDhakaTime, getDhakaNow } from "@/lib/timezone";
import { StudioPageHeader } from "@/components/studio/StudioUI";

const DIRECT_ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function compressDriverPhoto(file: File): Promise<File> {
  // Always transcode non-JPEG/PNG/WebP images (e.g. iOS HEIC) or large photos into JPEG
  if (file.size <= 900 * 1024 && DIRECT_ALLOWED_PHOTO_TYPES.has(file.type)) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const MAX_DIM = 1280;
        let { width, height } = img;
        if (width > height && width > MAX_DIM) {
          height = Math.round((height * MAX_DIM) / width);
          width = MAX_DIM;
        } else if (height > MAX_DIM) {
          width = Math.round((width * MAX_DIM) / height);
          height = MAX_DIM;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob) {
              resolve(new File([blob], "validation.jpg", { type: "image/jpeg" }));
            } else {
              resolve(file);
            }
          },
          "image/jpeg",
          0.82
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function clearSavedDriverStorage() {
  try {
    localStorage.removeItem("seu_driver_session");
    localStorage.removeItem("seu_driver_token");
  } catch {
    // Ignore storage errors
  }
}

export default function DriverPortal({
  routes = SEU_BUS_SCHEDULES,
  liveTrackingEnabled = true,
}: {
  routes?: BusRoute[];
  liveTrackingEnabled?: boolean;
}) {
  const effectiveRoutes = routes.length > 0 ? routes : SEU_BUS_SCHEDULES;
  const [step, setStep] = useState<"timeCheck" | "closed" | "route" | "photo" | "broadcasting">(
    liveTrackingEnabled ? "timeCheck" : "closed"
  );

  const [routeId, setRouteId] = useState(effectiveRoutes[0]?.id ?? "");
  const [sessionId, setSessionId] = useState("");
  const [driverToken, setDriverToken] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);

  const [error, setError] = useState(
    liveTrackingEnabled ? "" : "Live bus tracking is temporarily paused by Campus Admin."
  );
  const [isLoading, setIsLoading] = useState(false);
  const [lastBroadcast, setLastBroadcast] = useState<Date | null>(null);
  const [telemetry, setTelemetry] = useState<{
    pingCount: number;
    speedKmh: number | null;
  }>({ pingCount: 0, speedKmh: null });

  const watchIdRef = useRef<number | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const isSendingGpsRef = useRef<boolean>(false);
  const sessionIdRef = useRef<string>("");
  const driverTokenRef = useRef<string>("");
  const mountedRef = useRef<boolean>(true);

  const stopBroadcasting = useCallback(
    async (explicitSessionId?: string, explicitToken?: string, skipServerEnd = false) => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      const sid = explicitSessionId ?? sessionIdRef.current;
      const tok = explicitToken ?? driverTokenRef.current;

      if (!skipServerEnd && sid && tok) {
        if (mountedRef.current) setIsLoading(true);
        try {
          await endBusSession(sid, tok);
        } catch {
          // Always clear local state even if network fails
        } finally {
          if (mountedRef.current) setIsLoading(false);
        }
      }

      clearSavedDriverStorage();
      sessionIdRef.current = "";
      driverTokenRef.current = "";
      if (!mountedRef.current) return;
      setSessionId("");
      setDriverToken("");
      setPhoto(null);
      setLastBroadcast(null);
      setTelemetry({ pingCount: 0, speedKmh: null });
      const { hour } = getDhakaNow();
      setStep(!liveTrackingEnabled || hour < 6 || hour >= 23 ? "closed" : "route");
    },
    [liveTrackingEnabled]
  );

  const startBroadcasting = useCallback(
    (activeSessionId: string, activeToken: string) => {
      if (!("geolocation" in navigator)) {
        setError("Geolocation is not supported by your browser.");
        return;
      }

      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }

      watchIdRef.current = navigator.geolocation.watchPosition(
        async (position) => {
          const { hour: currentHour } = getDhakaNow();
          if (currentHour < 6 || currentHour >= 23) {
            setError("Portal hours ended (6 AM - 11 PM). Trip automatically stopped.");
            await stopBroadcasting(activeSessionId, activeToken);
            return;
          }

          const now = Date.now();
          if (isSendingGpsRef.current || now - lastSentAtRef.current < 4000) {
            return; // Throttle to at most once every 4 seconds and avoid overlapping pings
          }
          lastSentAtRef.current = now;
          isSendingGpsRef.current = true;

          const { latitude, longitude, speed, heading } = position.coords;
          try {
            const res = await broadcastLocation(
              activeSessionId,
              activeToken,
              latitude,
              longitude,
              speed,
              heading
            );
            // Ignore stale response if trip was stopped while request was in flight
            if (sessionIdRef.current !== activeSessionId) return;

            if (res.success) {
              setError("");
              setLastBroadcast(new Date());
              setTelemetry((prev) => ({
                pingCount: prev.pingCount + 1,
                speedKmh:
                  speed != null && Number.isFinite(speed) && speed >= 0
                    ? Math.round(speed * 3.6)
                    : prev.speedKmh,
              }));
            } else if (res.error) {
              setError(res.error);
              const lowerErr = res.error.toLowerCase();
              if (lowerErr.includes("only available") || lowerErr.includes("paused")) {
                // Operating hours cutoff or admin pause: end the DB session cleanly so it doesn't stay active
                await stopBroadcasting(activeSessionId, activeToken, false);
              } else if (
                lowerErr.includes("inactive") ||
                lowerErr.includes("expired") ||
                lowerErr.includes("unauthorized")
              ) {
                await stopBroadcasting(activeSessionId, activeToken, true);
              }
            }
          } catch {
            if (sessionIdRef.current === activeSessionId) {
              setError("Temporary network error while sending GPS update.");
            }
          } finally {
            isSendingGpsRef.current = false;
          }
        },
        (geoError) => {
          if (geoError.code === geoError.PERMISSION_DENIED) {
            setError("Location permission denied. Trip cancelled so this route is not blocked.");
            void stopBroadcasting(activeSessionId, activeToken);
          } else {
            setError(`Location Error: ${geoError.message}`);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 3000,
        }
      );
    },
    [stopBroadcasting]
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const checkSession = async () => {
      try {
        if (!liveTrackingEnabled) {
          if (!cancelled) {
            setError("Live bus tracking is temporarily paused by Campus Admin.");
            setStep("closed");
          }
          return;
        }
        const { hour: currentHour } = getDhakaNow();
        if (currentHour < 6 || currentHour >= 23) {
          if (!cancelled) {
            setError("The Driver Portal is only accessible between 6:00 AM and 11:00 PM (BST).");
            setStep("closed");
          }
          return;
        }

        let savedSession: string | null = null;
        let savedToken: string | null = null;
        try {
          savedSession = localStorage.getItem("seu_driver_session");
          savedToken = localStorage.getItem("seu_driver_token");
        } catch {
          // Ignore storage access errors
        }

        if (savedSession && savedToken) {
          const res = await verifyBusSession(savedSession, savedToken);
          if (cancelled) return;

          if (res.success && res.routeId) {
            sessionIdRef.current = savedSession;
            driverTokenRef.current = savedToken;
            setSessionId(savedSession);
            setDriverToken(savedToken);
            setRouteId(res.routeId);
            if (res.isVerified) {
              setStep("broadcasting");
              startBroadcasting(savedSession, savedToken);
            } else {
              setStep("photo");
            }
            return;
          } else {
            clearSavedDriverStorage();
          }
        }
        if (!cancelled) setStep("route");
      } catch {
        if (!cancelled) {
          setError("Unable to check active bus session. Please try again.");
          setStep("route");
        }
      }
    };

    checkSession();
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [liveTrackingEnabled, startBroadcasting]);

  // Periodically check campus operating hours while broadcasting, even if bus is parked
  useEffect(() => {
    if (step !== "broadcasting") return;
    const hoursInterval = setInterval(() => {
      const { hour } = getDhakaNow();
      if (hour < 6 || hour >= 23) {
        setError("Portal hours ended (6 AM - 11 PM). Trip automatically stopped.");
        void stopBroadcasting();
      }
    }, 60_000);
    return () => clearInterval(hoursInterval);
  }, [step, stopBroadcasting]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleStartRoute = async () => {
    setError("");
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    if ("permissions" in navigator && typeof navigator.permissions.query === "function") {
      try {
        const perm = await navigator.permissions.query({ name: "geolocation" });
        if (perm.state === "denied") {
          setError("Location permission is blocked. Enable location access in your browser settings first.");
          return;
        }
      } catch {
        // Permissions API may not support geolocation on Safari; proceed normally
      }
    }
    setIsLoading(true);
    try {
      const res = await createBusSession(routeId);

      if (res.success && res.sessionId && res.driverToken) {
        sessionIdRef.current = res.sessionId;
        driverTokenRef.current = res.driverToken;
        setSessionId(res.sessionId);
        setDriverToken(res.driverToken);
        try {
          localStorage.setItem("seu_driver_session", res.sessionId);
          localStorage.setItem("seu_driver_token", res.driverToken);
        } catch {
          // Ignore storage quota errors
        }
        setStep("photo");
      } else {
        setError(res.error || "Unable to start trip session");
      }
    } catch {
      setError("Network error while starting trip. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePhotoUpload = async () => {
    if (!photo) {
      setError("Please select a photo of your location.");
      return;
    }

    setError("");
    setIsLoading(true);

    try {
      const preparedPhoto = await compressDriverPhoto(photo);
      if (preparedPhoto.size > 3 * 1024 * 1024) {
        setError("Photo is too large. Please select an image under 3MB.");
        return;
      }

      const formData = new FormData();
      formData.append("file", preparedPhoto);

      const res = await uploadValidationPhoto(sessionId, driverToken, formData);
      if (!mountedRef.current) return;

      if (res.success) {
        setStep("broadcasting");
        startBroadcasting(sessionId, driverToken);
      } else {
        const msg = res.error || "Photo upload failed";
        if (/expired|not found|unauthorized|invalid session|paused/i.test(msg)) {
          await stopBroadcasting(sessionId, driverToken, true);
        }
        if (mountedRef.current) setError(msg);
      }
    } catch {
      if (mountedRef.current) {
        setError("Failed to upload validation photo. Please try again.");
      }
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  };

  const selectedRoute = effectiveRoutes.find((r) => r.id === routeId) ?? effectiveRoutes[0];

  const statusPill =
    step === "broadcasting" ? (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        Live Telemetry
      </span>
    ) : step === "photo" ? (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/12 border border-cyan-500/30 text-cyan-700 dark:text-cyan-400 text-[11px] font-semibold">
        <ShieldCheck className="w-3 h-3" />
        Step 2 · Photo Check
      </span>
    ) : step === "closed" ? (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold font-mono tabular-nums">
        <Clock className="w-3 h-3" />
        6 AM – 11 PM BST
      </span>
    ) : (
      <span className="studio-pill font-mono tabular-nums">
        {step === "timeCheck" ? "Verifying..." : "Step 1 · Ready"}
      </span>
    );

  return (
    <div className="max-w-lg [@media(max-height:500px)]:max-w-2xl mx-auto mt-1 sm:mt-4 [@media(max-height:500px)]:mt-0 space-y-4 sm:space-y-5 [@media(max-height:500px)]:space-y-3">
      <StudioPageHeader
        icon={<Bus className="w-5 h-5" />}
        iconAccent="from-cyan-400 to-blue-500"
        title="Driver Broadcast Console"
        subtitle="Official SEU shuttle live GPS uplink"
        statusPill={statusPill}
      />

      {step === "timeCheck" ? (
        <div className="studio-card p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/12 border border-cyan-500/25 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mx-auto animate-pulse">
            <Radio className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-text-primary">Checking Session & Hours...</h2>
          <p className="text-xs text-text-muted">Verifying active shuttle session in Dhaka time (BST).</p>
        </div>
      ) : step === "closed" ? (
        <div className="studio-card p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/12 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <Clock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-text-primary">Portal Closed</h2>
          <p className="text-sm text-text-secondary max-w-sm mx-auto leading-relaxed">
            {error || "The Driver Portal is only accessible between 6:00 AM and 11:00 PM (BST)."}
          </p>
        </div>
      ) : (
        <div className="studio-card p-5 sm:p-6 [@media(max-height:500px)]:p-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="bg-danger/10 text-danger p-3.5 rounded-xl text-xs sm:text-sm border border-danger/25 font-medium"
            >
              {error}
            </div>
          )}

          {step === "route" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1.5 text-text-muted">
                  Select Assigned Route
                </label>
                <select
                  value={routeId}
                  onChange={(e) => setRouteId(e.target.value)}
                  className="studio-input w-full min-w-0 max-w-full px-3.5 py-3 text-base sm:text-sm"
                >
                  {effectiveRoutes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedRoute && (
                <div className="p-3.5 rounded-xl bg-bg-sidebar/55 border border-border/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: selectedRoute.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-primary truncate">
                        {selectedRoute.stops[0]?.name} → SEU
                      </p>
                      <p className="text-[11px] text-text-muted font-mono tabular-nums mt-0.5">
                        First pickup {selectedRoute.stops[0]?.time} · {selectedRoute.stops.length}{" "}
                        stops
                      </p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-[10px] uppercase tracking-wider text-text-muted font-semibold">
                      Return
                    </p>
                    <p className="text-xs font-bold font-mono tabular-nums text-accent">
                      {selectedRoute.returnTime}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleStartRoute}
                disabled={isLoading}
                className="w-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold px-4 py-3 text-sm sm:text-base rounded-xl hover:brightness-105 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 shadow-sm"
              >
                {isLoading ? "Starting Trip..." : "Continue to Photo Check"}
                {!isLoading && <ArrowRight className="w-4 h-4 flex-shrink-0" />}
              </button>
            </div>
          )}

          {step === "photo" && (
            <div className="space-y-4 text-center">
              <div className="w-11 h-11 rounded-2xl bg-cyan-500/12 border border-cyan-500/25 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mx-auto [@media(max-height:500px)]:hidden">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-text-primary">Verify Starting Location</h3>
                <p className="text-xs sm:text-sm text-text-muted mt-1 leading-relaxed">
                  Take a quick photo of your bus at the first stop of{" "}
                  <strong className="text-text-primary">{selectedRoute?.name}</strong> to activate
                  live GPS tracking.
                </p>
              </div>

              <label className="block border-2 border-dashed border-border hover:border-accent/60 transition-colors rounded-2xl p-6 sm:p-7 [@media(max-height:500px)]:p-4 cursor-pointer bg-bg-sidebar/50">
                <UploadCloud className="w-8 h-8 text-accent mx-auto mb-2" />
                <span className="text-sm font-semibold text-text-primary block">
                  {photo ? "Change Verification Photo" : "Tap to Capture or Upload Photo"}
                </span>
                <span className="text-[11px] text-text-muted mt-1 block">
                  JPEG, PNG, or WebP · Auto-compressed for mobile networks
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      setPhoto(e.target.files[0]);
                    }
                    e.target.value = "";
                  }}
                />
              </label>

              {photo && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-medium max-w-full">
                  <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{photo.name}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => stopBroadcasting()}
                  disabled={isLoading}
                  className="px-4 py-3 rounded-xl bg-bg-card border border-border hover:border-border-hover text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePhotoUpload}
                  disabled={isLoading || !photo}
                  className="flex-1 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold px-4 py-3 text-sm sm:text-base rounded-xl hover:brightness-105 transition-colors disabled:opacity-50"
                >
                  {isLoading ? "Uploading..." : "Confirm & Start Trip"}
                </button>
              </div>
            </div>
          )}

          {step === "broadcasting" && (
            <div className="space-y-5 [@media(max-height:500px)]:space-y-0 [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:items-center">
              <div className="text-center space-y-3.5 [@media(max-height:500px)]:space-y-2">
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 [@media(max-height:500px)]:w-14 [@media(max-height:500px)]:h-14 mx-auto">
                  <div className="absolute inset-0 bg-emerald-500/20 rounded-full animate-ping" />
                  <div className="relative w-full h-full bg-emerald-500/12 border-[3px] border-emerald-500 rounded-full flex items-center justify-center shadow-sm">
                    <Navigation className="w-8 h-8 sm:w-10 sm:h-10 [@media(max-height:500px)]:w-6 [@media(max-height:500px)]:h-6 text-emerald-500" />
                  </div>
                </div>

                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    Broadcasting Live
                  </h2>
                  <h3 className="text-sm font-bold text-text-primary mt-0.5 break-words">
                    {selectedRoute?.name}
                  </h3>
                  <p className="text-text-muted text-xs mt-1 leading-relaxed">
                    GPS telemetry is streaming to SEU students. Keep this console open while driving.
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-bg-sidebar/60 border border-border/80">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1">
                      <CheckCircle className="w-3 h-3 text-emerald-500" />
                      Last GPS Ping
                    </p>
                    <p className="text-sm font-bold font-mono tabular-nums text-text-primary mt-1 truncate">
                      {lastBroadcast ? `${formatDhakaTime(lastBroadcast)} BST` : "Acquiring..."}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-bg-sidebar/60 border border-border/80">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1">
                      <Gauge className="w-3 h-3 text-cyan-500" />
                      Speed · Pings
                    </p>
                    <p className="text-sm font-bold font-mono tabular-nums text-text-primary mt-1 truncate">
                      {telemetry.speedKmh !== null ? `${telemetry.speedKmh} km/h` : "—"} ·{" "}
                      {telemetry.pingCount}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => stopBroadcasting()}
                  disabled={isLoading}
                  className="w-full bg-danger/12 text-danger hover:bg-danger hover:text-white font-semibold px-4 py-3 text-sm sm:text-base rounded-xl transition-colors disabled:opacity-50 border border-danger/30 inline-flex items-center justify-center gap-2"
                >
                  <Square className="w-4 h-4 fill-current" />
                  {isLoading ? "Stopping Trip..." : "Stop Trip"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

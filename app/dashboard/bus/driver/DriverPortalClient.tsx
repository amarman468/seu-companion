"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Bus, UploadCloud, MapPin, CheckCircle, Navigation, ArrowRight } from "lucide-react";
import {
  createBusSession,
  uploadValidationPhoto,
  broadcastLocation,
  endBusSession,
  verifyBusSession,
} from "./actions";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { formatDhakaTime, getDhakaNow } from "@/lib/timezone";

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

export default function DriverPortal() {
  const [step, setStep] = useState<"timeCheck" | "closed" | "route" | "photo" | "broadcasting">(
    "timeCheck"
  );

  const [routeId, setRouteId] = useState(SEU_BUS_SCHEDULES[0].id);
  const [sessionId, setSessionId] = useState("");
  const [driverToken, setDriverToken] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);

  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [lastBroadcast, setLastBroadcast] = useState<Date | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const isSendingGpsRef = useRef<boolean>(false);
  const sessionIdRef = useRef<string>("");
  const driverTokenRef = useRef<string>("");

  const stopBroadcasting = useCallback(
    async (explicitSessionId?: string, explicitToken?: string, skipServerEnd = false) => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      const sid = explicitSessionId ?? sessionIdRef.current;
      const tok = explicitToken ?? driverTokenRef.current;

      if (!skipServerEnd && sid && tok) {
        setIsLoading(true);
        try {
          await endBusSession(sid, tok);
        } catch {
          // Always clear local state even if network fails
        } finally {
          setIsLoading(false);
        }
      }

      clearSavedDriverStorage();
      sessionIdRef.current = "";
      driverTokenRef.current = "";
      setSessionId("");
      setDriverToken("");
      setPhoto(null);
      setLastBroadcast(null);
      const { hour } = getDhakaNow();
      setStep(hour < 6 || hour >= 23 ? "closed" : "route");
    },
    []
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
            } else if (res.error) {
              setError(res.error);
              const lowerErr = res.error.toLowerCase();
              if (lowerErr.includes("only available")) {
                // Operating hours cutoff: end the DB session cleanly so it doesn't stay active
                await stopBroadcasting(activeSessionId, activeToken, false);
              } else if (
                lowerErr.includes("inactive") ||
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
    let cancelled = false;
    const checkSession = async () => {
      try {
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
    };
  }, [startBroadcasting]);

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

      if (res.success) {
        setStep("broadcasting");
        startBroadcasting(sessionId, driverToken);
      } else {
        const msg = res.error || "Photo upload failed";
        if (/expired|not found|unauthorized|invalid session/i.test(msg)) {
          await stopBroadcasting(sessionId, driverToken, true);
        }
        setError(msg);
      }
    } catch {
      setError("Failed to upload validation photo. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  if (step === "timeCheck") {
    return (
      <div className="max-w-md mx-auto mt-4 sm:mt-10 p-5 sm:p-6 glass-card text-center">
        <Bus className="w-12 h-12 text-info mx-auto mb-4 opacity-50 animate-pulse" />
        <h1 className="text-xl font-bold">Checking Access...</h1>
      </div>
    );
  }

  if (step === "closed") {
    return (
      <div className="max-w-md mx-auto mt-4 sm:mt-10 p-5 sm:p-6 glass-card text-center space-y-3">
        <Bus className="w-12 h-12 text-accent mx-auto opacity-80" />
        <h1 className="text-xl font-bold">Portal Closed</h1>
        <p className="text-sm text-text-secondary">
          {error || "The Driver Portal is only accessible between 6:00 AM and 11:00 PM (BST)."}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-md [@media(max-height:500px)]:max-w-2xl mx-auto mt-2 sm:mt-8 [@media(max-height:500px)]:mt-0 space-y-5 sm:space-y-6 [@media(max-height:500px)]:space-y-3">
      <div className="text-center [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:justify-center [@media(max-height:500px)]:gap-3">
        <h1 className="text-xl sm:text-2xl [@media(max-height:500px)]:text-lg font-bold flex items-center justify-center gap-2">
          <Bus className="w-5 h-5 sm:w-6 sm:h-6 text-accent flex-shrink-0" /> Driver Portal
        </h1>
        <p className="text-text-secondary text-xs sm:text-sm mt-1 [@media(max-height:500px)]:mt-0">
          Official SEU Bus Tracking
        </p>
      </div>

      <div className="glass-card p-4 sm:p-6 [@media(max-height:500px)]:p-4 border-t-4 border-t-accent">
        {error && (
          <div className="bg-danger/10 text-danger p-3 rounded-lg text-sm mb-4 border border-danger/20 font-medium">
            {error}
          </div>
        )}

        {step === "route" && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-text-muted">
                Select Your Route
              </label>
              <select
                value={routeId}
                onChange={(e) => setRouteId(e.target.value)}
                className="w-full min-w-0 max-w-full px-4 py-3 rounded-xl bg-bg-dark border border-border text-sm focus:outline-none focus:border-accent transition-all"
              >
                {SEU_BUS_SCHEDULES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleStartRoute}
              disabled={isLoading}
              className="w-full mt-2 bg-amber-400 text-slate-950 font-bold px-4 py-3 text-sm sm:text-base rounded-xl hover:bg-amber-300 transition-all disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {isLoading ? "Starting Trip..." : "Continue to Photo Check"}
              {!isLoading && <ArrowRight className="w-4 h-4 flex-shrink-0" />}
            </button>
          </div>
        )}

        {step === "photo" && (
          <div className="space-y-4 text-center">
            <MapPin className="w-10 h-10 text-info mx-auto mb-2 [@media(max-height:500px)]:hidden" />
            <h3 className="font-semibold">Verify Location</h3>
            <p className="text-sm text-text-muted">
              Please take a photo showing your bus at the first stop of the route. This is required
              to start broadcasting.
            </p>

            <label className="block border-2 border-dashed border-border hover:border-info transition-colors rounded-xl p-6 sm:p-8 [@media(max-height:500px)]:p-4 cursor-pointer bg-bg-dark/50 mt-4">
              <UploadCloud className="w-8 h-8 text-text-muted mx-auto mb-2" />
              <span className="text-sm font-medium text-info">Tap to Upload Photo</span>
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
              <p className="text-xs text-accent font-medium break-all">Selected: {photo.name}</p>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 mt-4">
              <button
                type="button"
                onClick={() => stopBroadcasting()}
                disabled={isLoading}
                className="px-4 py-3 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePhotoUpload}
                disabled={isLoading || !photo}
                className="flex-1 bg-info text-white font-bold px-4 py-3 text-sm sm:text-base rounded-xl hover:opacity-90 transition-all disabled:opacity-50"
              >
                {isLoading ? "Uploading..." : "Confirm & Start Trip"}
              </button>
            </div>
          </div>
        )}

        {step === "broadcasting" && (
          <div className="text-center space-y-5 sm:space-y-6 [@media(max-height:500px)]:space-y-0 [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:items-center">
            <div className="space-y-4 [@media(max-height:500px)]:space-y-2">
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 [@media(max-height:500px)]:w-14 [@media(max-height:500px)]:h-14 mx-auto">
                <div className="absolute inset-0 bg-success/20 rounded-full animate-ping" />
                <div className="relative w-full h-full bg-success/10 border-4 border-success rounded-full flex items-center justify-center shadow-lg shadow-success/20">
                  <Navigation className="w-8 h-8 sm:w-10 sm:h-10 [@media(max-height:500px)]:w-6 [@media(max-height:500px)]:h-6 text-success" />
                </div>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-bold text-success">Trip Started</h2>
                <h3 className="text-sm font-semibold mt-1 break-words">
                  {SEU_BUS_SCHEDULES.find((r) => r.id === routeId)?.name}
                </h3>
                <p className="text-text-muted text-xs mt-1">
                  Your location is being broadcasted to students live. Please keep this screen open
                  while driving.
                </p>
              </div>
            </div>

            <div className="space-y-4 [@media(max-height:500px)]:space-y-3">
              <div className="bg-bg-dark p-3.5 sm:p-4 rounded-xl border border-border">
                <p className="text-xs text-text-secondary uppercase tracking-wider font-semibold mb-1">
                  Status
                </p>
                <div className="flex items-center justify-center gap-2 text-sm">
                  <CheckCircle className="w-4 h-4 text-success flex-shrink-0" />
                  {lastBroadcast ? (
                    <span>Last update: {formatDhakaTime(lastBroadcast)} BST</span>
                  ) : (
                    <span className="animate-pulse">Acquiring GPS fix...</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => stopBroadcasting()}
                disabled={isLoading}
                className="w-full bg-danger/10 text-danger font-bold px-4 py-3 text-sm sm:text-base rounded-xl hover:bg-danger hover:text-white transition-all disabled:opacity-50 border border-danger/20"
              >
                {isLoading ? "Stopping..." : "Stop Trip"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

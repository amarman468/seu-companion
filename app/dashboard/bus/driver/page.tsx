"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { Bus, Lock, UploadCloud, MapPin, CheckCircle, Navigation } from "lucide-react";
import { createBusSession, uploadValidationPhoto, broadcastLocation, endBusSession, verifyBusSession } from "./actions";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";

export default function DriverPortal() {
  const [step, setStep] = useState<"timeCheck" | "pin" | "photo" | "broadcasting">("timeCheck");

  // Form State
  const [pin, setPin] = useState("");
  const [routeId, setRouteId] = useState(SEU_BUS_SCHEDULES[0].id);
  const [sessionId, setSessionId] = useState("");
  const [driverToken, setDriverToken] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);

  // Status State
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [lastBroadcast, setLastBroadcast] = useState<Date | null>(null);

  const watchId = useRef<number | null>(null);

  const stopBroadcasting = useCallback(async () => {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }

    if (sessionId && driverToken) {
      setIsLoading(true);
      await endBusSession(sessionId, driverToken);
      setIsLoading(false);
    }

    localStorage.removeItem("seu_driver_session");
    localStorage.removeItem("seu_driver_token");

    setStep("pin");
    setSessionId("");
    setDriverToken("");
    setPhoto(null);
    setPin("");
    setLastBroadcast(null);
  }, [sessionId, driverToken]);

  const startBroadcasting = useCallback((activeSessionId: string, activeToken: string) => {
    if (!("geolocation" in navigator)) {
      setError("Geolocation is not supported by your browser.");
      return;
    }

    watchId.current = navigator.geolocation.watchPosition(
      async (position) => {
        const currentHour = new Date().getHours();
        if (currentHour < 6 || currentHour >= 23) {
          setError("Portal hours ended (6 AM - 11 PM). Trip automatically stopped.");
          await stopBroadcasting();
          return;
        }

        const { latitude, longitude, speed, heading } = position.coords;
        await broadcastLocation(activeSessionId, activeToken, latitude, longitude, speed, heading);
        setLastBroadcast(new Date());
      },
      (geoError) => {
        setError(`Location Error: ${geoError.message}`);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  }, [stopBroadcasting]);

  // Step 1: Time Check & Session Resume
  useEffect(() => {
    const checkSession = async () => {
      const currentHour = new Date().getHours();
      if (currentHour < 6 || currentHour >= 23) {
        setError("The Driver Portal is only accessible between 6:00 AM and 11:00 PM.");
        return;
      }

      const savedSession = localStorage.getItem("seu_driver_session");
      const savedToken = localStorage.getItem("seu_driver_token");
      if (savedSession && savedToken) {
        const res = await verifyBusSession(savedSession, savedToken);
        if (res.success && res.routeId) {
          setSessionId(savedSession);
          setDriverToken(savedToken);
          setRouteId(res.routeId);
          setStep("broadcasting");
          startBroadcasting(savedSession, savedToken);
          return;
        } else {
          localStorage.removeItem("seu_driver_session");
          localStorage.removeItem("seu_driver_token");
        }
      }
      setStep("pin");
    };

    checkSession();
  }, [startBroadcasting]);

  // Cleanup watcher on unmount
  useEffect(() => {
    return () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
      }
    };
  }, []);

  const handlePinSubmit = async () => {
    setError("");
    setIsLoading(true);

    const res = await createBusSession(routeId, pin);

    if (res.success && res.sessionId && res.driverToken) {
      setSessionId(res.sessionId);
      setDriverToken(res.driverToken);
      setStep("photo");
    } else {
      setError(res.error || "Invalid PIN");
    }

    setIsLoading(false);
  };

  const handlePhotoUpload = async () => {
    if (!photo) {
      setError("Please select a photo of your location.");
      return;
    }

    if (photo.size > 5 * 1024 * 1024) {
      setError("Photo is too large. Please select an image under 5MB.");
      return;
    }

    setError("");
    setIsLoading(true);

    const formData = new FormData();
    formData.append("file", photo);

    const res = await uploadValidationPhoto(sessionId, driverToken, formData);

    if (res.success) {
      localStorage.setItem("seu_driver_session", sessionId);
      localStorage.setItem("seu_driver_token", driverToken);
      setStep("broadcasting");
      startBroadcasting(sessionId, driverToken);
    } else {
      setError(res.error || "Photo upload failed");
    }

    setIsLoading(false);
  };

  if (step === "timeCheck") {
    return (
      <div className="max-w-md mx-auto mt-10 p-6 glass-card text-center">
        <Bus className="w-12 h-12 text-info mx-auto mb-4 opacity-50" />
        <h1 className="text-xl font-bold">Checking Access...</h1>
        {error && <p className="text-error text-sm mt-4 font-semibold">{error}</p>}
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto mt-10 space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold flex items-center justify-center gap-2">
          <Bus className="w-6 h-6 text-accent" /> Driver Portal
        </h1>
        <p className="text-text-secondary text-sm mt-1">Official SEU Bus Tracking</p>
      </div>

      <div className="glass-card p-6 border-t-4 border-t-accent">
        {error && (
          <div className="bg-error/10 text-error p-3 rounded-lg text-sm mb-4 border border-error/20 font-medium">
            {error}
          </div>
        )}

        {step === "pin" && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-text-muted">Select Your Route</label>
              <select
                value={routeId}
                onChange={(e) => setRouteId(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-bg-dark border border-border text-sm focus:outline-none focus:border-accent transition-all"
              >
                {SEU_BUS_SCHEDULES.map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5 text-text-muted">Driver Access PIN</label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-text-muted" />
                <input
                  type="password"
                  placeholder="Enter PIN"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-bg-dark border border-border text-sm focus:outline-none focus:border-accent transition-all"
                />
              </div>
            </div>

            <button
              onClick={handlePinSubmit}
              disabled={isLoading || !pin}
              className="w-full mt-2 bg-accent text-bg-dark font-bold py-3 rounded-xl hover:bg-accent-glow transition-all disabled:opacity-50"
            >
              {isLoading ? "Verifying..." : "Continue"}
            </button>
          </div>
        )}

        {step === "photo" && (
          <div className="space-y-4 text-center animate-in fade-in slide-in-from-bottom-4">
            <MapPin className="w-10 h-10 text-info mx-auto mb-2" />
            <h3 className="font-semibold">Verify Location</h3>
            <p className="text-sm text-text-muted">
              Please take a photo showing your bus at the first stop of the route. This is required to start broadcasting.
            </p>

            <label className="block border-2 border-dashed border-border hover:border-info transition-colors rounded-xl p-8 cursor-pointer bg-bg-dark/50 mt-4">
              <UploadCloud className="w-8 h-8 text-text-muted mx-auto mb-2" />
              <span className="text-sm font-medium text-info">Tap to Upload Photo</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setPhoto(e.target.files[0]);
                  }
                }}
              />
            </label>

            {photo && <p className="text-xs text-accent font-medium">Selected: {photo.name}</p>}

            <button
              onClick={handlePhotoUpload}
              disabled={isLoading || !photo}
              className="w-full mt-4 bg-info text-bg-dark font-bold py-3 rounded-xl hover:opacity-90 transition-all disabled:opacity-50"
            >
              {isLoading ? "Uploading..." : "Confirm & Start Trip"}
            </button>
          </div>
        )}

        {step === "broadcasting" && (
          <div className="text-center space-y-6 animate-in fade-in zoom-in-95">
            <div className="relative w-24 h-24 mx-auto">
              <div className="absolute inset-0 bg-success/20 rounded-full animate-ping" />
              <div className="relative w-full h-full bg-success/10 border-4 border-success rounded-full flex items-center justify-center shadow-lg shadow-success/20">
                <Navigation className="w-10 h-10 text-success" />
              </div>
            </div>

            <div>
              <h2 className="text-xl font-bold text-success">Trip Started</h2>
              <h3 className="text-sm font-semibold mt-1">
                {SEU_BUS_SCHEDULES.find(r => r.id === routeId)?.name}
              </h3>
              <p className="text-text-muted text-xs mt-1">
                Your location is being broadcasted to students live. Please keep this screen open while driving.
              </p>
            </div>

            <div className="bg-bg-dark p-4 rounded-xl border border-border">
              <p className="text-xs text-text-secondary uppercase tracking-wider font-semibold mb-1">Status</p>
              <div className="flex items-center justify-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-success" />
                {lastBroadcast ? (
                  <span>Last update: {lastBroadcast.toLocaleTimeString()}</span>
                ) : (
                  <span className="animate-pulse">Acquiring GPS fix...</span>
                )}
              </div>
            </div>

            <button
              onClick={stopBroadcasting}
              disabled={isLoading}
              className="w-full bg-error/10 text-error font-bold py-3 rounded-xl hover:bg-error hover:text-white transition-all disabled:opacity-50 border border-error/20"
            >
              {isLoading ? "Stopping..." : "Stop Trip"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

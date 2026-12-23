"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue } from "react";
import {
  Bookmark,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Home,
  Layers,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useUiConfig, usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioStatCard,
  StudioToolbar,
} from "@/components/studio/StudioUI";
import {
  TO_LET_AREAS,
  TO_LET_GENDER_PREFS,
  TO_LET_PROPERTY_TYPES,
} from "@/lib/to-let-constants";
import {
  deleteToLetListing,
  flagToLetListing,
  getToLetListings,
  toggleToLetBooked,
  type ToLetListingDto,
} from "./actions";
import { CreateToLetModal } from "./_components/CreateToLetModal";
import { ToLetDetailModal } from "./_components/ToLetDetailModal";

const SAVED_STORAGE_KEY = "seu_saved_to_let_v1";
const QUICK_AMENITIES = [
  "Wi-Fi",
  "Attached Bath",
  "Lift",
  "Meal System",
  "AC",
  "Furnished",
] as const;

type ModeTab = "all" | "OFFERING" | "WANTED" | "saved";
type SortOption = "newest" | "rent_asc" | "rent_desc";

export default function CampusToLetPage() {
  const ui = useUiConfig();
  const page = usePageOverride("/dashboard/to-let");
  const toLetCfg = ui.modules.toLet;

  const [listings, setListings] = useState<ToLetListingDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [modeTab, setModeTab] = useState<ModeTab>("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [selectedArea, setSelectedArea] = useState<string>("All");
  const [selectedType, setSelectedType] = useState<string>("All");
  const [selectedGender, setSelectedGender] = useState<string>("All");
  const [maxRentInput, setMaxRentInput] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [hideBooked, setHideBooked] = useState(true);
  const [billsIncludedOnly, setBillsIncludedOnly] = useState(false);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Set<string>>(() => new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());

  const [detailId, setDetailId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const loadListings = useCallback((isCancelled?: () => boolean) => {
    getToLetListings()
      .then((res) => {
        if (isCancelled?.()) return;
        if (res.data) {
          setListings(res.data);
          setError("");
        } else if (res.error) {
          setError(res.error);
        }
      })
      .catch(() => {
        if (!isCancelled?.()) {
          setError("Failed to load Campus To-Let listings.");
        }
      })
      .finally(() => {
        if (!isCancelled?.()) setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const savedTimer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const parsed = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || "[]");
        if (Array.isArray(parsed)) {
          setSavedIds(
            new Set(parsed.filter((x): x is string => typeof x === "string"))
          );
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);

    loadListings(() => cancelled);
    return () => {
      cancelled = true;
      window.clearTimeout(savedTimer);
    };
  }, [loadListings]);

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        // Ignore quota errors
      }
      return next;
    });
  };

  const toggleAmenityFilter = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const detailListing = useMemo(
    () => (detailId ? listings.find((l) => l.id === detailId) ?? null : null),
    [listings, detailId]
  );

  const offeringActiveCount = useMemo(
    () => listings.filter((l) => l.listingMode === "OFFERING" && !l.isBooked && l.isApproved).length,
    [listings]
  );
  const wantedActiveCount = useMemo(
    () => listings.filter((l) => l.listingMode === "WANTED" && !l.isBooked && l.isApproved).length,
    [listings]
  );
  const avgOfferingRent = useMemo(() => {
    const priced = listings.filter(
      (l) => l.listingMode === "OFFERING" && !l.isBooked && l.isApproved && l.rentBdt > 0
    );
    if (priced.length === 0) return 0;
    const sum = priced.reduce((acc, l) => acc + l.rentBdt, 0);
    return Math.round(sum / priced.length);
  }, [listings]);
  const myActiveCount = useMemo(
    () => listings.filter((l) => l.isMine && !l.isBooked).length,
    [listings]
  );
  const isAtQuota = !page.isAdmin && myActiveCount >= toLetCfg.maxActiveListingsPerUser;

  const filteredListings = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const maxRent = Number(maxRentInput);
    const hasMaxRent = maxRentInput.trim() !== "" && Number.isFinite(maxRent) && maxRent > 0;

    const list = listings.filter((item) => {
      if (modeTab === "OFFERING" && item.listingMode !== "OFFERING") return false;
      if (modeTab === "WANTED" && item.listingMode !== "WANTED") return false;
      if (modeTab === "saved" && !savedIds.has(item.id)) return false;
      if (hideBooked && item.isBooked) return false;
      if (selectedArea !== "All" && item.area !== selectedArea) return false;
      if (selectedType !== "All" && item.propertyType !== selectedType) return false;
      if (selectedGender !== "All" && item.genderPreference !== selectedGender) return false;
      if (billsIncludedOnly && !item.utilitiesIncluded) return false;
      if (hasMaxRent && item.rentBdt > maxRent) return false;
      if (
        selectedAmenities.length > 0 &&
        !selectedAmenities.every((a) => item.amenities.includes(a))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.area.toLowerCase().includes(q) ||
        (item.addressHint || "").toLowerCase().includes(q) ||
        item.posterName.toLowerCase().includes(q)
      );
    });

    if (sortBy === "rent_asc") {
      return [...list].sort(
        (a, b) => Number(a.isBooked) - Number(b.isBooked) || a.rentBdt - b.rentBdt
      );
    }
    if (sortBy === "rent_desc") {
      return [...list].sort(
        (a, b) => Number(a.isBooked) - Number(b.isBooked) || b.rentBdt - a.rentBdt
      );
    }
    return list;
  }, [
    listings,
    modeTab,
    savedIds,
    hideBooked,
    selectedArea,
    selectedType,
    selectedGender,
    billsIncludedOnly,
    maxRentInput,
    selectedAmenities,
    deferredSearch,
    sortBy,
  ]);

  const hasFilters =
    search.trim() !== "" ||
    selectedArea !== "All" ||
    selectedType !== "All" ||
    selectedGender !== "All" ||
    maxRentInput.trim() !== "" ||
    billsIncludedOnly ||
    selectedAmenities.length > 0 ||
    !hideBooked ||
    modeTab !== "all";

  const resetFilters = () => {
    setSearch("");
    setSelectedArea("All");
    setSelectedType("All");
    setSelectedGender("All");
    setMaxRentInput("");
    setBillsIncludedOnly(false);
    setSelectedAmenities([]);
    setHideBooked(true);
    setModeTab("all");
    setSortBy("newest");
  };

  const handleCopyContact = async (item: ToLetListingDto) => {
    try {
      await navigator.clipboard.writeText(item.contactInfo);
      setCopiedId(item.id);
      toast.success("Contact copied!");
      window.setTimeout(
        () => setCopiedId((prev) => (prev === item.id ? null : prev)),
        2000
      );
    } catch {
      toast.info(`Contact: ${item.contactInfo}`);
    }
  };

  const handleToggleBooked = async (id: string) => {
    if (page.isReadOnlyForUser || busyIds.has(id)) return;
    const target = listings.find((l) => l.id === id);
    if (!target) return;
    const nextBooked = !target.isBooked;
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      const res = await toggleToLetBooked(id, nextBooked);
      if (res.success) {
        setListings((prev) =>
          prev.map((l) => (l.id === id ? { ...l, isBooked: Boolean(res.isBooked) } : l))
        );
        toast.success(
          res.isBooked ? "Marked as booked / filled" : "Marked as available again"
        );
      } else {
        toast.error(res.error || "Could not update listing status.");
      }
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (page.isReadOnlyForUser || busyIds.has(id)) return;
    const target = listings.find((l) => l.id === id);
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Permanently delete "${target?.title || "this listing"}"?`)
    ) {
      return;
    }
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      const res = await deleteToLetListing(id);
      if (res.success) {
        setListings((prev) => prev.filter((l) => l.id !== id));
        if (detailId === id) setDetailId(null);
        toast.success("To-Let listing deleted.");
      } else {
        toast.error(res.error || "Could not delete listing.");
      }
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleFlag = async (id: string, reason?: string) => {
    if (page.isReadOnlyForUser) return;
    const res = await flagToLetListing(id, reason);
    if (res.success) {
      setListings((prev) =>
        prev.map((l) => (l.id === id ? { ...l, flaggedByMe: true } : l))
      );
      toast.success("Report sent to Campus Admin for review.");
    } else {
      toast.error(res.error || "Could not report listing.");
    }
  };

  const savedVisibleCount = useMemo(
    () => listings.filter((l) => savedIds.has(l.id)).length,
    [listings, savedIds]
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <StudioPageHeader
        routePath="/dashboard/to-let"
        icon={<Home className="w-5 h-5" />}
        iconAccent="from-emerald-400 to-teal-500"
        title="Campus To-Let"
        subtitle="Verified student seats, single rooms, sublets, flats & roommates around SEU Tejgaon."
        extraNotice={toLetCfg.safetyNotice}
        statusPill={
          !isLoading ? (
            <span className="studio-pill font-mono tabular-nums">
              {offeringActiveCount + wantedActiveCount} active
            </span>
          ) : null
        }
        actions={
          <button
            type="button"
            disabled={page.isReadOnlyForUser}
            onClick={() => setShowCreateModal(true)}
            title={
              page.isReadOnlyForUser
                ? "Campus To-Let is currently read-only"
                : "Post a room, seat, or roommate request"
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-semibold hover:brightness-105 transition-colors disabled:opacity-45 disabled:cursor-not-allowed shadow-sm"
          >
            {page.isReadOnlyForUser ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Post To-Let / Wanted
          </button>
        }
      />

      {/* Executive Studio Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StudioStatCard
          icon={<Home className="w-4 h-4" />}
          iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
          label="Available To-Let"
          value={isLoading ? "—" : offeringActiveCount}
          hint="Seats, rooms & flats"
        />
        <StudioStatCard
          icon={<Users className="w-4 h-4" />}
          iconClassName="bg-indigo-500/12 text-indigo-600 dark:text-indigo-400"
          label="Roommate Wanted"
          value={isLoading ? "—" : wantedActiveCount}
          hint="Students looking now"
        />
        <StudioStatCard
          icon={<Wallet className="w-4 h-4" />}
          iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
          label="Avg Monthly Rent"
          value={isLoading ? "—" : avgOfferingRent > 0 ? `৳${avgOfferingRent.toLocaleString()}` : "—"}
          hint="Active Tejgaon & Dhaka posts"
        />
        <StudioStatCard
          icon={<Layers className="w-4 h-4" />}
          iconClassName={
            isAtQuota
              ? "bg-danger/12 text-danger"
              : "bg-teal-500/12 text-teal-600 dark:text-teal-400"
          }
          label="Your Active Quota"
          value={
            page.isAdmin
              ? "Unlimited"
              : `${myActiveCount} / ${toLetCfg.maxActiveListingsPerUser}`
          }
          hint={
            page.isAdmin
              ? "Admin bypass enabled"
              : isAtQuota
                ? "Mark an old post booked to add more"
                : `${toLetCfg.maxActiveListingsPerUser - myActiveCount} active slots left`
          }
        />
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Campus To-Let modes"
          className="inline-flex flex-wrap p-1 rounded-xl bg-bg-sidebar/70 border border-border/80 gap-0.5"
        >
          {(
            [
              { id: "all", label: "All", count: offeringActiveCount + wantedActiveCount },
              { id: "OFFERING", label: "Available To-Let", count: offeringActiveCount },
              { id: "WANTED", label: "Roommate Wanted", count: wantedActiveCount },
              { id: "saved", label: "Saved", count: savedVisibleCount },
            ] as const
          ).map((tab) => {
            const active = modeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setModeTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? "bg-bg-card text-text-primary shadow-sm border border-border/80"
                    : "text-text-muted hover:text-text-primary border border-transparent"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-full bg-bg-sidebar text-text-muted">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-bg-input border border-border/80 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideBooked}
              onChange={(e) => setHideBooked(e.target.checked)}
              className="rounded border-border accent-emerald-500"
            />
            Available only
          </label>
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-bg-input border border-border/80 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={billsIncludedOnly}
              onChange={(e) => setBillsIncludedOnly(e.target.checked)}
              className="rounded border-border accent-emerald-500"
            />
            Bills incl.
          </label>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm"
        >
          {error}
        </div>
      )}

      {/* Search & Multi-Facet Filter Bar */}
      <div className="space-y-3">
        <StudioToolbar>
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Tejgaon, Nakhalpara, single room, attached bath, landmark..."
              className="studio-input w-full pl-10 pr-4 py-2.5 text-base sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            <select
              aria-label="Filter by area"
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="studio-input min-w-0 px-3 py-2.5 text-base sm:text-xs"
            >
              <option value="All">All Areas</option>
              {TO_LET_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by property type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="studio-input min-w-0 px-3 py-2.5 text-base sm:text-xs"
            >
              <option value="All">All Types</option>
              {TO_LET_PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by gender preference"
              value={selectedGender}
              onChange={(e) => setSelectedGender(e.target.value)}
              className="studio-input min-w-0 px-3 py-2.5 text-base sm:text-xs"
            >
              <option value="All">Any Gender</option>
              {TO_LET_GENDER_PREFS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <input
              type="number"
              min={0}
              step={500}
              aria-label="Max monthly rent in BDT"
              value={maxRentInput}
              onChange={(e) => setMaxRentInput(e.target.value)}
              placeholder="Max ৳/mo"
              className="studio-input w-full sm:w-28 min-w-0 px-3 py-2.5 text-base sm:text-xs font-mono tabular-nums"
            />

            <select
              aria-label="Sort listings"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="studio-input col-span-2 sm:col-span-1 min-w-0 px-3 py-2.5 text-base sm:text-xs"
            >
              <option value="newest">Newest</option>
              <option value="rent_asc">Rent: Low → High</option>
              <option value="rent_desc">Rent: High → Low</option>
            </select>
          </div>
        </StudioToolbar>

        {/* Quick Amenity Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_AMENITIES.map((amenity) => {
            const active = selectedAmenities.includes(amenity);
            return (
              <button
                key={amenity}
                type="button"
                onClick={() => toggleAmenityFilter(amenity)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold"
                    : "bg-bg-card border-border/80 text-text-muted hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {amenity}
              </button>
            );
          })}
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Listings Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="studio-card p-4 space-y-3">
              <div className="h-36 rounded-xl bg-bg-card-hover" />
              <div className="h-4 w-28 rounded-full bg-bg-card-hover" />
              <div className="h-5 w-3/4 rounded bg-bg-card-hover" />
              <div className="h-3.5 w-full rounded bg-bg-card-hover/70" />
            </div>
          ))}
        </div>
      ) : filteredListings.length === 0 ? (
        <StudioEmptyState
          icon={<Home className="w-6 h-6" />}
          iconAccent="from-emerald-400 to-teal-500"
          title={modeTab === "saved" ? "No saved listings yet" : "No To-Let listings found"}
          description={
            modeTab === "saved"
              ? "Tap the bookmark icon on any seat, room, or roommate post to compare them here."
              : hasFilters
                ? "Try clearing your area, gender, or max rent filters to view all student housing posts."
                : "Be the first to share an available seat, room, sublet, or roommate request near SEU Tejgaon."
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </button>
            ) : !page.isReadOnlyForUser ? (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:brightness-105 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Post First Listing
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredListings.map((item) => {
            const isBusy = busyIds.has(item.id);
            const isSaved = savedIds.has(item.id);
            const cover = item.photos[0];
            const showThumb = Boolean(cover && !failedThumbIds.has(cover.id));

            return (
              <article
                key={item.id}
                className={`studio-card studio-card-interactive p-4 flex flex-col justify-between gap-3.5 ${
                  item.isBooked ? "opacity-65" : ""
                }`}
              >
                <div className="space-y-3">
                  {/* Cover Thumbnail */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setDetailId(item.id)}
                      className="block relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-bg-sidebar border border-border/80 group"
                    >
                      {showThumb && cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cover.url}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                          onError={() =>
                            setFailedThumbIds((prev) => new Set(prev).add(cover.id))
                          }
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-bg-sidebar to-bg-card text-text-muted">
                          {item.listingMode === "WANTED" ? (
                            <Users className="w-7 h-7 text-indigo-400/80" />
                          ) : (
                            <Home className="w-7 h-7 text-emerald-400/80" />
                          )}
                          <span className="text-[11px] font-semibold">
                            {item.listingMode === "WANTED"
                              ? "Roommate / Seat Wanted"
                              : `${item.propertyType} · ${item.area}`}
                          </span>
                        </div>
                      )}

                      {item.photos.length > 0 && (
                        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-mono tabular-nums">
                          <Camera className="w-3 h-3" />
                          {item.photos.length}
                        </span>
                      )}

                      {item.isBooked && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-danger text-white text-[10px] font-bold uppercase tracking-wider shadow-sm">
                          Booked
                        </span>
                      )}
                      {!item.isApproved && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold uppercase tracking-wider shadow-sm">
                          Pending Review
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSave(item.id)}
                      aria-label={isSaved ? "Unsave listing" : "Save listing"}
                      className={`absolute top-2 right-2 p-1.5 rounded-xl border backdrop-blur-md transition-colors ${
                        isSaved
                          ? "bg-accent text-slate-950 border-accent"
                          : "bg-black/55 text-white border-white/20 hover:bg-black/75"
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : ""}`} />
                    </button>
                  </div>

                  {/* Badges + Price */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            item.listingMode === "OFFERING"
                              ? "bg-emerald-500/12 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                              : "bg-indigo-500/12 border-indigo-500/25 text-indigo-700 dark:text-indigo-300"
                          }`}
                        >
                          {item.listingMode === "OFFERING" ? "To-Let" : "Wanted"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-bg-sidebar/80 border border-border/80 text-text-secondary text-[10px] font-semibold">
                          {item.propertyType}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                          {item.genderPreference}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDetailId(item.id)}
                        className="text-left text-sm font-bold text-text-primary hover:text-accent leading-snug line-clamp-2 break-words transition-colors"
                      >
                        {item.title}
                      </button>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span className="inline-block px-2.5 py-1 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-xs sm:text-sm font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {item.rentBdt === 0
                          ? "Neg."
                          : `৳${item.rentBdt.toLocaleString()}`}
                      </span>
                      <span className="block text-[10px] text-text-muted mt-0.5">
                        {item.utilitiesIncluded ? "bills incl." : "/month"}
                      </span>
                    </div>
                  </div>

                  {/* Location & Availability */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
                    <span className="inline-flex items-center gap-1 font-semibold text-text-secondary">
                      <MapPin className="w-3 h-3 text-accent flex-shrink-0" />
                      {item.area}
                    </span>
                    {item.distanceToCampus && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <Navigation className="w-3 h-3 flex-shrink-0" />
                        {item.distanceToCampus}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 flex-shrink-0" />
                      {item.availableFrom}
                    </span>
                  </div>

                  {item.amenities.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.amenities.slice(0, 3).map((a) => (
                        <span
                          key={a}
                          className="px-2 py-0.5 rounded-md bg-bg-sidebar/70 border border-border/80 text-[10px] text-text-muted"
                        >
                          {a}
                        </span>
                      ))}
                      {item.amenities.length > 3 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-text-muted">
                          +{item.amenities.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer: Poster & Actions */}
                <div className="space-y-2.5 pt-3 border-t border-border/80">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted">
                    <span className="truncate font-medium text-text-secondary">
                      {item.posterName}
                      {item.posterDept ? ` · ${item.posterDept}` : ""}
                      {item.posterBatch ? ` B${item.posterBatch}` : ""}
                    </span>
                    <span className="flex-shrink-0 font-mono tabular-nums">
                      {item.createdAt}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyContact(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-bg-input border border-border/80 hover:border-accent/45 text-xs font-semibold text-text-primary transition-colors min-w-0"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-success flex-shrink-0" />
                          <span className="truncate text-success">Copied</span>
                        </>
                      ) : (
                        <>
                          <Phone className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                          <span className="truncate">{item.contactInfo}</span>
                          <Copy className="w-3 h-3 text-text-muted flex-shrink-0" />
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailId(item.id)}
                      title="View Details"
                      aria-label={`View details for ${item.title}`}
                      className="p-2 rounded-xl bg-bg-card border border-border/80 text-text-muted hover:text-text-primary hover:border-border-hover transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                    </button>

                    {item.isMine && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy || page.isReadOnlyForUser}
                          onClick={() => void handleToggleBooked(item.id)}
                          title={item.isBooked ? "Mark Available" : "Mark Booked"}
                          aria-label={
                            item.isBooked
                              ? `Mark ${item.title} as available`
                              : `Mark ${item.title} as booked`
                          }
                          className="p-2 rounded-xl bg-bg-card border border-border/80 text-text-muted hover:text-success hover:border-success/40 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {item.isBooked ? (
                            <RotateCcw className="w-4 h-4" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || page.isReadOnlyForUser}
                          onClick={() => void handleDelete(item.id)}
                          title="Delete Listing"
                          aria-label={`Delete ${item.title}`}
                          className="p-2 rounded-xl bg-bg-card border border-border/80 text-text-muted hover:text-danger hover:border-danger/40 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Lightbox Modal */}
      <ToLetDetailModal
        key={detailListing?.id ?? "closed"}
        listing={detailListing}
        isReadOnly={page.isReadOnlyForUser}
        isSaved={Boolean(detailListing && savedIds.has(detailListing.id))}
        isBusy={Boolean(detailListing && busyIds.has(detailListing.id))}
        copiedId={copiedId}
        onClose={() => setDetailId(null)}
        onToggleSave={toggleSave}
        onCopyContact={(item) => void handleCopyContact(item)}
        onToggleBooked={(id) => void handleToggleBooked(id)}
        onDelete={(id) => void handleDelete(id)}
        onFlag={handleFlag}
      />

      {/* Create Listing Modal */}
      <CreateToLetModal
        open={showCreateModal}
        isAdmin={page.isAdmin}
        isReadOnly={page.isReadOnlyForUser}
        myActiveCount={myActiveCount}
        maxActivePerUser={toLetCfg.maxActiveListingsPerUser}
        maxPhotosPerListing={toLetCfg.maxPhotosPerListing}
        requireApproval={toLetCfg.requireApproval}
        onClose={() => setShowCreateModal(false)}
        onCreated={() => loadListings()}
      />
    </div>
  );
}

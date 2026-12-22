"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  ShoppingBag,
  Store,
  Plus,
  Search,
  Tag,
  Copy,
  Check,
  Trash2,
  CheckCircle2,
  RotateCcw,
  X,
  Phone,
  Package,
  Lock,
  Layers,
  Eye,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { useUiConfig, usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioPageHeader,
  StudioStatCard,
  StudioToolbar,
  StudioEmptyState,
} from "@/components/studio/StudioUI";
import {
  getMarketplaceItems,
  createMarketplaceItem,
  toggleMarketplaceSold,
  deleteMarketplaceItem,
  type MarketplaceItemDto,
} from "./actions";

const CATEGORIES = [
  "All",
  "Books & Notes",
  "Electronics & Lab Gear",
  "Digital Services",
  "Room & Hostel",
  "Other",
] as const;

const POST_CATEGORIES = CATEGORIES.slice(1) as readonly (typeof CATEGORIES)[number][];
const CONDITIONS = ["New", "Like New", "Used", "Service"] as const;

interface StudentShopSummary {
  shopKey: string;
  sellerId: string;
  shopName: string;
  sellerName: string;
  sellerDept: string | null;
  activeCount: number;
  totalCount: number;
  categories: string[];
  minPrice: number;
}

export default function CampusMartPage() {
  const ui = useUiConfig();
  const page = usePageOverride("/dashboard/mart");
  const maxActivePerUser = ui.modules.mart.maxActiveListingsPerUser;

  const [items, setItems] = useState<MarketplaceItemDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"products" | "shops">("products");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedShop, setSelectedShop] = useState<{ key: string; name: string } | null>(null);
  const [hideSold, setHideSold] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(() => new Set());
  const [busyItemIds, setBusyItemIds] = useState<Set<string>>(() => new Set());

  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    title: "",
    description: "",
    priceBdt: "",
    category: "Books & Notes",
    condition: "Used",
    shopName: "",
    contactInfo: "",
    imageUrl: "",
  });

  const loadItems = useCallback((isCancelled?: () => boolean) => {
    getMarketplaceItems()
      .then((res) => {
        if (isCancelled?.()) return;
        if (res.data) {
          setItems(res.data);
          setError("");
        } else if (res.error) {
          setError(res.error);
        }
      })
      .catch(() => {
        if (!isCancelled?.()) {
          setError("Failed to load Campus Mart listings.");
        }
      })
      .finally(() => {
        if (!isCancelled?.()) setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadItems(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadItems]);

  const anyModalOpen = showCreateModal || Boolean(detailItemId);

  useEffect(() => {
    if (!anyModalOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showCreateModal && !isSubmitting) setShowCreateModal(false);
        else if (detailItemId) setDetailItemId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [anyModalOpen, showCreateModal, isSubmitting, detailItemId]);

  const detailItem = useMemo(
    () => (detailItemId ? items.find((i) => i.id === detailItemId) ?? null : null),
    [items, detailItemId]
  );

  const activeItemsCount = useMemo(() => items.filter((i) => !i.isSold).length, [items]);
  const myActiveCount = useMemo(
    () => items.filter((i) => i.isMine && !i.isSold).length,
    [items]
  );
  const isAtQuota = !page.isAdmin && myActiveCount >= maxActivePerUser;

  const shops = useMemo<StudentShopSummary[]>(() => {
    const map = new Map<
      string,
      StudentShopSummary & { minActivePrice: number | null; minAnyPrice: number }
    >();
    for (const item of items) {
      const name = item.shopName?.trim();
      if (!name) continue;
      const key = `${item.sellerId}:${name.toLowerCase()}`;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          shopKey: key,
          sellerId: item.sellerId,
          shopName: name,
          sellerName: item.sellerName,
          sellerDept: item.sellerDept,
          activeCount: item.isSold ? 0 : 1,
          totalCount: 1,
          categories: [item.category],
          minPrice: item.priceBdt,
          minActivePrice: item.isSold ? null : item.priceBdt,
          minAnyPrice: item.priceBdt,
        });
      } else {
        existing.totalCount += 1;
        if (!item.isSold) {
          existing.activeCount += 1;
          existing.minActivePrice =
            existing.minActivePrice === null
              ? item.priceBdt
              : Math.min(existing.minActivePrice, item.priceBdt);
        }
        if (!existing.categories.includes(item.category)) {
          existing.categories.push(item.category);
        }
        existing.minAnyPrice = Math.min(existing.minAnyPrice, item.priceBdt);
        existing.minPrice = existing.minActivePrice ?? existing.minAnyPrice;
      }
    }
    return Array.from(map.values())
      .map(({ minActivePrice, minAnyPrice, ...rest }) => ({
        ...rest,
        minPrice: minActivePrice ?? minAnyPrice,
      }))
      .sort((a, b) => b.activeCount - a.activeCount);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (hideSold && item.isSold) return false;
      if (selectedCategory !== "All" && item.category !== selectedCategory) return false;
      if (selectedShop) {
        const itemKey = item.shopName?.trim()
          ? `${item.sellerId}:${item.shopName.trim().toLowerCase()}`
          : "";
        if (itemKey !== selectedShop.key) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.shopName || "").toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q)
      );
    });
  }, [items, hideSold, selectedCategory, selectedShop, search]);

  const hasFilters =
    search.trim() !== "" || selectedCategory !== "All" || Boolean(selectedShop) || hideSold;

  const handleCopyContact = async (item: MarketplaceItemDto) => {
    try {
      await navigator.clipboard.writeText(item.contactInfo);
      setCopiedId(item.id);
      toast.success("Seller contact copied!");
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      toast.info(`Contact: ${item.contactInfo}`);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || page.isReadOnlyForUser) return;
    setFormError("");
    setIsSubmitting(true);
    try {
      const res = await createMarketplaceItem({
        ...form,
        priceBdt: form.priceBdt === "" ? 0 : Number(form.priceBdt),
      });
      if (res.success) {
        toast.success("Listing published to SEU Campus Mart!");
        setShowCreateModal(false);
        setForm({
          title: "",
          description: "",
          priceBdt: "",
          category: "Books & Notes",
          condition: "Used",
          shopName: "",
          contactInfo: "",
          imageUrl: "",
        });
        void loadItems();
      } else {
        setFormError(res.error || "Could not publish listing.");
      }
    } catch {
      setFormError("Network error while creating listing.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleSold = async (id: string) => {
    if (page.isReadOnlyForUser || busyItemIds.has(id)) return;
    const current = items.find((item) => item.id === id);
    if (!current) return;
    const targetSold = !current.isSold;
    setBusyItemIds((prev) => new Set(prev).add(id));
    try {
      const res = await toggleMarketplaceSold(id, targetSold);
      if (res.success) {
        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, isSold: !!res.isSold } : item))
        );
        toast.success(res.isSold ? "Marked as sold" : "Marked as available again");
      } else {
        toast.error(res.error || "Could not update status.");
      }
    } finally {
      setBusyItemIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (page.isReadOnlyForUser || busyItemIds.has(id)) return;
    const target = items.find((item) => item.id === id);
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Permanently delete "${target?.title || "this listing"}"?`)
    ) {
      return;
    }
    setBusyItemIds((prev) => new Set(prev).add(id));
    try {
      const res = await deleteMarketplaceItem(id);
      if (res.success) {
        setItems((prev) => prev.filter((item) => item.id !== id));
        if (detailItemId === id) setDetailItemId(null);
        toast.success("Listing deleted");
      } else {
        toast.error(res.error || "Could not delete listing.");
      }
    } finally {
      setBusyItemIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <StudioPageHeader
        routePath="/dashboard/mart"
        icon={<ShoppingBag className="w-5 h-5" />}
        iconAccent="from-orange-400 to-amber-500"
        title="Campus Mart"
        subtitle="Buy & sell textbooks, lab gear, hostel essentials, and browse SEU student-run shops."
        extraNotice={ui.modules.mart.disclaimerNotice}
        statusPill={
          !isLoading ? (
            <span className="studio-pill font-mono tabular-nums">
              {activeItemsCount} live
            </span>
          ) : null
        }
        actions={
          <button
            type="button"
            disabled={page.isReadOnlyForUser}
            onClick={() => {
              setFormError("");
              setShowCreateModal(true);
            }}
            title={
              page.isReadOnlyForUser
                ? "Campus Mart is currently read-only"
                : "Publish a new listing"
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-semibold hover:brightness-105 transition-colors disabled:opacity-45 disabled:cursor-not-allowed shadow-sm"
          >
            {page.isReadOnlyForUser ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Post Listing
          </button>
        }
      />

      {/* Executive Studio Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StudioStatCard
          icon={<Package className="w-5 h-5" />}
          iconClassName="bg-orange-500/12 text-orange-600 dark:text-orange-400"
          label="Active Listings"
          value={isLoading ? "—" : activeItemsCount}
          hint={`${items.length} total campus items`}
        />
        <StudioStatCard
          icon={<Store className="w-5 h-5" />}
          iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
          label="Student Shops"
          value={isLoading ? "—" : shops.length}
          hint="Verified SEU storefronts"
        />
        <StudioStatCard
          icon={<Layers className="w-5 h-5" />}
          iconClassName={
            isAtQuota
              ? "bg-danger/12 text-danger"
              : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
          }
          label="Your Active Quota"
          value={page.isAdmin ? "Unlimited" : `${myActiveCount} / ${maxActivePerUser}`}
          hint={
            page.isAdmin
              ? "Admin bypass enabled"
              : isAtQuota
                ? "Mark an old item sold to post more"
                : `${maxActivePerUser - myActiveCount} active slots remaining`
          }
        />
      </div>

      {/* Segmented Marketplace <-> Shops Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Campus Mart views"
          className="inline-flex p-1 rounded-xl bg-bg-sidebar/70 border border-border/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "products"}
            onClick={() => setActiveTab("products")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === "products"
                ? "bg-bg-card text-text-primary shadow-sm border border-border/80"
                : "text-text-muted hover:text-text-primary border border-transparent"
            }`}
          >
            <Package className="w-3.5 h-3.5 text-accent" />
            <span>Marketplace</span>
            <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-full bg-bg-sidebar text-text-muted">
              {activeItemsCount}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "shops"}
            onClick={() => setActiveTab("shops")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === "shops"
                ? "bg-bg-card text-text-primary shadow-sm border border-border/80"
                : "text-text-muted hover:text-text-primary border border-transparent"
            }`}
          >
            <Store className="w-3.5 h-3.5 text-accent" />
            <span>Student Shops</span>
            <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-full bg-bg-sidebar text-text-muted">
              {shops.length}
            </span>
          </button>
        </div>

        {selectedShop && activeTab === "products" && (
          <button
            type="button"
            onClick={() => setSelectedShop(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20 transition-colors"
          >
            <Store className="w-3.5 h-3.5" />
            <span>Shop: {selectedShop.name}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm"
        >
          {error}
        </div>
      )}

      {activeTab === "products" ? (
        <>
          {/* Search & Category Filter Bar */}
          <div className="space-y-3">
            <StudioToolbar>
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search textbooks, calculators, Arduino, hostel seat, shop name..."
                  className="studio-input w-full pl-10 pr-4 py-2.5 text-base sm:text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-bg-input border border-border/80 text-xs font-semibold text-text-secondary hover:text-text-primary cursor-pointer self-start sm:self-auto select-none transition-colors">
                <input
                  type="checkbox"
                  checked={hideSold}
                  onChange={(e) => setHideSold(e.target.checked)}
                  className="rounded border-border accent-amber-500"
                />
                Available only
              </label>
            </StudioToolbar>

            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      active
                        ? "bg-accent/15 border-accent/40 text-accent font-semibold"
                        : "bg-bg-card border-border/80 text-text-muted hover:text-text-primary hover:border-border-hover"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSelectedCategory("All");
                    setSelectedShop(null);
                    setHideSold(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Product Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="studio-card p-5 space-y-3 h-60">
                  <div className="h-4 w-24 rounded-full bg-bg-card-hover" />
                  <div className="h-5 w-3/4 rounded bg-bg-card-hover" />
                  <div className="h-3.5 w-full rounded bg-bg-card-hover/70" />
                  <div className="h-3.5 w-2/3 rounded bg-bg-card-hover/60" />
                </div>
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <StudioEmptyState
              icon={<ShoppingBag className="w-6 h-6" />}
              iconAccent="from-orange-400 to-amber-500"
              title="No campus listings found"
              description={
                hasFilters
                  ? "Try clearing your search or category filters to explore all available campus items."
                  : "Be the first to list a textbook, calculator, lab component, or student shop item."
              }
              action={
                hasFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setSelectedCategory("All");
                      setSelectedShop(null);
                      setHideSold(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Filters
                  </button>
                ) : !page.isReadOnlyForUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFormError("");
                      setShowCreateModal(true);
                    }}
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
              {filteredItems.map((item) => {
                const isBusy = busyItemIds.has(item.id);
                return (
                  <article
                    key={item.id}
                    className={`studio-card studio-card-interactive p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                      item.isSold ? "opacity-65" : ""
                    }`}
                  >
                    <div className="space-y-3">
                      {item.imageUrl && !failedImageIds.has(item.id) && (
                        <button
                          type="button"
                          onClick={() => setDetailItemId(item.id)}
                          className="block relative w-full h-40 rounded-xl overflow-hidden bg-bg-sidebar border border-border/80 group"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                            onError={() => {
                              setFailedImageIds((prev) => new Set(prev).add(item.id));
                            }}
                          />
                          {item.isSold && (
                            <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-danger text-white text-[10px] font-bold uppercase tracking-wider shadow-sm">
                              Sold
                            </span>
                          )}
                        </button>
                      )}

                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-orange-500/12 border border-orange-500/25 text-orange-700 dark:text-amber-300 text-[10px] font-semibold">
                              {item.category}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-bg-sidebar/80 border border-border/80 text-text-muted text-[10px] font-medium">
                              {item.condition}
                            </span>
                            {item.isSold && (
                              <span className="px-2 py-0.5 rounded-full bg-danger/15 border border-danger/30 text-danger text-[10px] font-bold uppercase">
                                Sold
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetailItemId(item.id)}
                            className="text-left text-sm font-bold text-text-primary hover:text-accent leading-snug break-words transition-colors"
                          >
                            {item.title}
                          </button>
                        </div>

                        <div className="text-right flex-shrink-0">
                          <span className="inline-block px-2.5 py-1 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-sm font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {item.priceBdt === 0 ? "Free" : `৳${item.priceBdt.toLocaleString()}`}
                          </span>
                        </div>
                      </div>

                      {item.shopName && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedShop({
                              key: `${item.sellerId}:${item.shopName!.trim().toLowerCase()}`,
                              name: item.shopName!,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-500/20 transition-colors"
                        >
                          <Store className="w-3 h-3" />
                          {item.shopName}
                        </button>
                      )}

                      <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-line line-clamp-3 break-words">
                        {item.description}
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-border/80">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted">
                        <span className="truncate font-medium text-text-secondary">
                          {item.sellerName}
                          {item.sellerDept ? ` · ${item.sellerDept}` : ""}
                          {item.sellerBatch ? ` B${item.sellerBatch}` : ""}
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
                          onClick={() => setDetailItemId(item.id)}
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
                              onClick={() => void handleToggleSold(item.id)}
                              title={item.isSold ? "Mark Available" : "Mark Sold"}
                              aria-label={item.isSold ? `Mark ${item.title} as available` : `Mark ${item.title} as sold`}
                              className="p-2 rounded-xl bg-bg-card border border-border/80 text-text-muted hover:text-success hover:border-success/40 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {item.isSold ? (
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
        </>
      ) : (
        /* Student Shops Tab */
        <div>
          {shops.length === 0 ? (
            <StudioEmptyState
              icon={<Store className="w-6 h-6" />}
              iconAccent="from-orange-400 to-amber-500"
              title="No Student Shops yet"
              description="Running a campus startup, thrift store, printing service, or custom merch brand? Add a Shop Name when posting a listing and your storefront appears here automatically."
              action={
                !page.isReadOnlyForUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFormError("");
                      setShowCreateModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-semibold hover:brightness-105 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Launch a Student Shop
                  </button>
                ) : null
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {shops.map((shop) => (
                <button
                  key={shop.shopKey}
                  type="button"
                  onClick={() => {
                    setSelectedShop({ key: shop.shopKey, name: shop.shopName });
                    setActiveTab("products");
                  }}
                  className="studio-card studio-card-interactive p-5 text-left space-y-3.5 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
                      <Store className="w-5 h-5" />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold font-mono tabular-nums">
                      {shop.activeCount} active
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                      {shop.shopName}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      By {shop.sellerName}
                      {shop.sellerDept ? ` · ${shop.sellerDept}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {shop.categories.slice(0, 3).map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-bg-sidebar/70 border border-border/80 text-[10px] text-text-secondary"
                      >
                        <Tag className="w-2.5 h-2.5" />
                        {cat}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2.5 border-t border-border/80">
                    <span className="text-text-muted">Starting from</span>
                    <span className="font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {shop.minPrice === 0 ? "Free" : `৳${shop.minPrice.toLocaleString()}`}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Listing Detail Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
          onClick={() => setDetailItemId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={detailItem.title}
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border/80 bg-bg-sidebar/40">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="px-2 py-0.5 rounded-full bg-orange-500/12 border border-orange-500/25 text-orange-700 dark:text-amber-300 text-[10px] font-semibold">
                    {detailItem.category}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-bg-card border border-border/80 text-text-muted text-[10px] font-medium">
                    {detailItem.condition}
                  </span>
                  {detailItem.isSold && (
                    <span className="px-2 py-0.5 rounded-full bg-danger/15 border border-danger/30 text-danger text-[10px] font-bold uppercase">
                      Sold
                    </span>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-text-primary break-words">
                  {detailItem.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailItemId(null)}
                aria-label="Close listing details"
                className="p-2 -mr-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors flex-shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
              {detailItem.imageUrl && !failedImageIds.has(detailItem.id) && (
                <div className="w-full max-h-64 rounded-xl overflow-hidden bg-bg-sidebar border border-border/80">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={detailItem.imageUrl}
                    alt={detailItem.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full max-h-64 object-cover"
                    onError={() => {
                      setFailedImageIds((prev) => new Set(prev).add(detailItem.id));
                    }}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-bg-sidebar/50 border border-border/80">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    Asking Price
                  </p>
                  <p className="text-xl font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {detailItem.priceBdt === 0
                      ? "Free"
                      : `৳${detailItem.priceBdt.toLocaleString()}`}
                  </p>
                </div>
                <div className="text-right text-xs text-text-muted">
                  <p className="font-semibold text-text-primary">{detailItem.sellerName}</p>
                  <p className="font-mono tabular-nums text-[11px] mt-0.5">
                    {detailItem.sellerDept ? `${detailItem.sellerDept} · ` : ""}
                    {detailItem.sellerBatch ? `Batch ${detailItem.sellerBatch} · ` : ""}
                    {detailItem.createdAt}
                  </p>
                </div>
              </div>

              {detailItem.shopName && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedShop({
                      key: `${detailItem.sellerId}:${detailItem.shopName!.trim().toLowerCase()}`,
                      name: detailItem.shopName!,
                    });
                    setActiveTab("products");
                    setDetailItemId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20 transition-colors"
                >
                  <Store className="w-3.5 h-3.5" />
                  Browse {detailItem.shopName}
                </button>
              )}

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Description
                </p>
                <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-line break-words">
                  {detailItem.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/80">
                <button
                  type="button"
                  onClick={() => void handleCopyContact(detailItem)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-xs sm:text-sm hover:brightness-105 transition-colors min-w-0"
                >
                  {copiedId === detailItem.id ? (
                    <>
                      <Check className="w-4 h-4 flex-shrink-0" />
                      <span>Contact Copied</span>
                    </>
                  ) : (
                    <>
                      <Phone className="w-4 h-4 flex-shrink-0" />
                      <span className="truncate">{detailItem.contactInfo}</span>
                      <Copy className="w-3.5 h-3.5 flex-shrink-0" />
                    </>
                  )}
                </button>

                {detailItem.isMine && (
                  <>
                    <button
                      type="button"
                      disabled={busyItemIds.has(detailItem.id) || page.isReadOnlyForUser}
                      onClick={() => void handleToggleSold(detailItem.id)}
                      className="px-3.5 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {detailItem.isSold ? "Mark Available" : "Mark Sold"}
                    </button>
                    <button
                      type="button"
                      disabled={busyItemIds.has(detailItem.id) || page.isReadOnlyForUser}
                      onClick={() => void handleDelete(detailItem.id)}
                      aria-label="Delete listing"
                      className="p-2.5 rounded-xl bg-bg-card border border-border hover:border-danger/40 text-text-muted hover:text-danger transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Listing Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
          onClick={() => {
            if (!isSubmitting) setShowCreateModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Post Campus Mart Listing"
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/80 bg-bg-sidebar/40">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-text-primary">
                  Post to Campus Mart
                </h2>
                {!page.isAdmin && (
                  <p className="text-[11px] text-text-muted mt-0.5 font-mono tabular-nums">
                    Active listings: {myActiveCount} / {maxActivePerUser}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSubmitting) setShowCreateModal(false);
                }}
                aria-label="Close modal"
                className="p-2 -mr-1 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreate}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4"
            >
              {isAtQuota && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    You have reached the Campus Admin limit of{" "}
                    <strong className="font-mono tabular-nums">{maxActivePerUser}</strong> active
                    listings. Mark an older listing as sold or delete it before publishing a new one.
                  </span>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs font-medium"
                >
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  Item / Service Title <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Casio fx-991EX Scientific Calculator"
                  className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Price (BDT ৳) <span className="text-danger">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={500000}
                    step={1}
                    value={form.priceBdt}
                    onChange={(e) => setForm({ ...form, priceBdt: e.target.value })}
                    placeholder="0 for Free"
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Condition <span className="text-danger">*</span>
                  </label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value })}
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Category <span className="text-danger">*</span>
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                  >
                    {POST_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                    Student Shop Name (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.shopName}
                    onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                    placeholder="e.g. Tejgaon Tech Thrift"
                    className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-text-secondary">
                    Description <span className="text-danger">*</span>
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-text-muted">
                    {form.description.length} / 1,200
                  </span>
                </div>
                <textarea
                  required
                  rows={3}
                  maxLength={1200}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Condition details, pickup spot at SEU Permanent Campus, or service turnaround..."
                  className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm resize-none leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  Contact (Phone / WhatsApp / Messenger) <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.contactInfo}
                  onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
                  placeholder="e.g. WhatsApp 017XXXXXXXX or fb.com/username"
                  className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  Photo URL (Optional https:// link)
                </label>
                <input
                  type="url"
                  maxLength={600}
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="studio-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || page.isReadOnlyForUser || isAtQuota}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm hover:brightness-105 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? "Publishing..." : "Publish Listing"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

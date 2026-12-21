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
} from "lucide-react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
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

  useEffect(() => {
    if (!showCreateModal) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) setShowCreateModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [showCreateModal, isSubmitting]);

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
    if (isSubmitting) return;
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
    if (busyItemIds.has(id)) return;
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
    if (busyItemIds.has(id)) return;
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
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-accent" />
            SEU Campus Mart
          </h1>
          <p className="text-text-secondary text-sm mt-1">
            Buy & sell textbooks, lab gear, hostel essentials, and browse SEU student-run shops.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError("");
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold hover:shadow-lg hover:shadow-amber-500/25 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Post Listing
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-bg-card border border-border">
          <button
            type="button"
            onClick={() => setActiveTab("products")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "products"
                ? "bg-primary text-white shadow-sm"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Products ({items.filter((i) => !i.isSold).length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("shops")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "shops"
                ? "bg-primary text-white shadow-sm"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            Student Shops ({shops.length})
          </button>
        </div>

        {selectedShop && activeTab === "products" && (
          <button
            type="button"
            onClick={() => setSelectedShop(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/15 border border-accent/35 text-accent text-xs font-semibold"
          >
            <Store className="w-3.5 h-3.5" />
            Shop: {selectedShop.name}
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm">
          {error}
        </div>
      )}

      {activeTab === "products" ? (
        <>
          {/* Search & Filters */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search textbooks, calculators, Arduino, hostel seat, shop name..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-bg-card border border-border text-xs font-medium text-text-secondary cursor-pointer self-start sm:self-auto">
                <input
                  type="checkbox"
                  checked={hideSold}
                  onChange={(e) => setHideSold(e.target.checked)}
                  className="rounded border-border accent-amber-500"
                />
                Available only
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                    selectedCategory === cat
                      ? "bg-accent/20 border-accent/40 text-accent"
                      : "bg-bg-card border-border text-text-muted hover:text-text-primary"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="glass-card p-5 space-y-3 h-56" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="glass-card p-10 text-center space-y-2">
              <ShoppingBag className="w-10 h-10 text-text-muted mx-auto" />
              <p className="text-sm font-semibold text-text-primary">No campus listings found</p>
              <p className="text-xs text-text-muted">
                Be the first to list a textbook, calculator, lab component, or student shop item.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className={`glass-card p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                    item.isSold ? "opacity-65" : "hover:border-accent/35"
                  }`}
                >
                  <div className="space-y-3">
                    {item.imageUrl && !failedImageIds.has(item.id) && (
                      <div className="w-full h-40 rounded-xl overflow-hidden bg-bg-dark/60 border border-border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          onError={() => {
                            setFailedImageIds((prev) => new Set(prev).add(item.id));
                          }}
                        />
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="px-2 py-0.5 rounded-md bg-primary/15 text-primary dark:text-accent text-[10px] font-semibold">
                            {item.category}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-bg-dark/60 border border-border text-text-muted text-[10px] font-medium">
                            {item.condition}
                          </span>
                          {item.isSold && (
                            <span className="px-2 py-0.5 rounded-md bg-danger/15 text-danger text-[10px] font-bold uppercase">
                              Sold
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-text-primary leading-snug break-words">
                          {item.title}
                        </h3>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <p className="text-base font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                          {item.priceBdt === 0 ? "Free" : `৳${item.priceBdt.toLocaleString()}`}
                        </p>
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
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-500/25"
                      >
                        <Store className="w-3 h-3" />
                        {item.shopName}
                      </button>
                    )}

                    <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-line line-clamp-4 break-words">
                      {item.description}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-border/70">
                    <div className="flex items-center justify-between text-[11px] text-text-muted">
                      <span className="truncate">
                        {item.sellerName}
                        {item.sellerDept ? ` · ${item.sellerDept}` : ""}
                        {item.sellerBatch ? ` B${item.sellerBatch}` : ""}
                      </span>
                      <span className="flex-shrink-0">{item.createdAt}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyContact(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-bg-dark/60 border border-border hover:border-accent/40 text-xs font-semibold text-text-primary transition-all min-w-0"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                            <span className="truncate text-emerald-600 dark:text-emerald-400">
                              Copied Contact
                            </span>
                          </>
                        ) : (
                          <>
                            <Phone className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                            <span className="truncate">{item.contactInfo}</span>
                            <Copy className="w-3 h-3 text-text-muted flex-shrink-0" />
                          </>
                        )}
                      </button>

                      {item.isMine && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleToggleSold(item.id)}
                            title={item.isSold ? "Mark Available" : "Mark Sold"}
                            className="p-2 rounded-xl bg-bg-card border border-border text-text-muted hover:text-emerald-500 hover:border-emerald-500/40 transition-colors"
                          >
                            {item.isSold ? (
                              <RotateCcw className="w-4 h-4" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            title="Delete Listing"
                            className="p-2 rounded-xl bg-bg-card border border-border text-text-muted hover:text-danger hover:border-danger/40 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        /* Student Shops Tab */
        <div>
          {shops.length === 0 ? (
            <div className="glass-card p-10 text-center space-y-2">
              <Store className="w-10 h-10 text-text-muted mx-auto" />
              <p className="text-sm font-semibold text-text-primary">No Student Shops yet</p>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                Running a campus startup, thrift store, printing service, or custom merch brand? Add a{" "}
                <strong className="text-text-primary">Shop Name</strong> when posting a listing and your storefront appears here automatically!
              </p>
            </div>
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
                  className="glass-card p-5 text-left hover:border-accent/40 transition-all space-y-3 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
                      <Store className="w-5 h-5" />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                      {shop.activeCount} active
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-text-primary group-hover:text-accent transition-colors">
                      {shop.shopName}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      By {shop.sellerName}
                      {shop.sellerDept ? ` (${shop.sellerDept})` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {shop.categories.slice(0, 3).map((cat) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-bg-dark/50 border border-border text-[10px] text-text-secondary"
                      >
                        <Tag className="w-2.5 h-2.5" />
                        {cat}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs font-mono text-text-secondary pt-1 border-t border-border/60">
                    Starting from{" "}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {shop.minPrice === 0 ? "Free" : `৳${shop.minPrice.toLocaleString()}`}
                    </span>
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Listing Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 modal-safe"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Post Campus Mart Listing"
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-border/70">
              <h2 className="text-lg font-bold">Post to Campus Mart</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close modal"
                className="p-2 -mr-1 rounded-lg hover:bg-bg-card-hover text-text-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreate}
              className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Item / Service Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Casio fx-991EX Scientific Calculator"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Price (BDT ৳) *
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Condition *
                  </label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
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
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  >
                    {POST_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">
                    Student Shop Name (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.shopName}
                    onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                    placeholder="e.g. Tejgaon Tech Thrift"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Description *
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={1200}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Condition details, pickup spot at SEU Permanent Campus, or service turnaround..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Contact (Phone / WhatsApp / Messenger) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.contactInfo}
                  onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
                  placeholder="e.g. WhatsApp 017XXXXXXXX or fb.com/username"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Photo URL (Optional https:// link)
                </label>
                <input
                  type="url"
                  maxLength={600}
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm text-text-secondary hover:bg-bg-card-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-semibold text-sm disabled:opacity-50"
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

"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  X,
  UserCog,
  KeyRound,
  Trash2,
  Save,
  Loader2,
  CreditCard,
  Activity,
} from "lucide-react";
import {
  adminResetUserPassword,
  deleteAdminUser,
  getAdminUserDetail,
  updateAdminUser,
} from "../actions/users-and-ops";
import { getAdminDepartments } from "../actions/directory";
import { StudioSection } from "@/components/studio/StudioUI";

interface UserDetail {
  id: string;
  name: string | null;
  email: string;
  studentId: string | null;
  batch: string | null;
  role: string;
  isBanned: boolean;
  membershipStatus: string;
  membershipExpiresIso: string;
  departmentId: string | null;
  createdAtLabel: string;
  membershipPayments: Array<{
    id: string;
    method: string;
    trxId: string;
    amountBdt: number;
    planCode: string;
    status: string;
    createdAt: string;
  }>;
  _count: {
    posts: number;
    comments: number;
    facultyReviews: number;
    questionPapers: number;
    marketplaceItems: number;
    toLetListings?: number;
    chatMessages: number;
    classSchedules: number;
    assignments: number;
    examSchedules: number;
  };
}

export function UserInspectorDrawer({
  userId,
  isSelf,
  onClose,
  onUpdated,
}: {
  userId: string;
  isSelf: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [depts, setDepts] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [batch, setBatch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [membershipStatus, setMembershipStatus] = useState<"UNPAID" | "PENDING" | "ACTIVE" | "EXPIRED">("UNPAID");
  const [membershipExpiresIso, setMembershipExpiresIso] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    Promise.all([getAdminUserDetail(userId), getAdminDepartments()])
      .then(([uRes, dRes]) => {
        if (cancelled) return;
        if (dRes.success && dRes.data) {
          setDepts(dRes.data.map((d) => ({ id: d.id, code: d.code, name: d.name })));
        }
        if (uRes.success && uRes.data) {
          const d = uRes.data as UserDetail;
          setDetail(d);
          setName(d.name || "");
          setStudentId(d.studentId || "");
          setBatch(d.batch || "");
          setDepartmentId(d.departmentId || "");
          setMembershipStatus(d.membershipStatus as "UNPAID" | "PENDING" | "ACTIVE" | "EXPIRED");
          setMembershipExpiresIso(d.membershipExpiresIso || "");
        } else {
          toast.error(uRes.error || "Failed to load user details");
          onCloseRef.current();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleSaveProfile = async () => {
    setSaving(true);
    const res = await updateAdminUser(userId, {
      name,
      studentId: studentId || null,
      batch: batch || null,
      departmentId: departmentId || null,
      membershipStatus,
      membershipExpiresIso,
    });
    if (res.success) {
      toast.success("User profile & pass updated.");
      onUpdated();
    } else {
      toast.error(res.error || "Update failed");
    }
    setSaving(false);
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (!window.confirm(`Set a new password for ${detail?.email}?`)) return;
    setSaving(true);
    const res = await adminResetUserPassword(userId, newPassword);
    if (res.success) {
      toast.success("Password updated.");
      setNewPassword("");
    } else {
      toast.error(res.error || "Reset failed");
    }
    setSaving(false);
  };

  const handleDeleteUser = async () => {
    if (
      !window.confirm(
        `PERMANENTLY delete ${detail?.email} and all their routines, posts, reviews, and uploaded files? This cannot be undone.`
      )
    ) {
      return;
    }
    setSaving(true);
    const res = await deleteAdminUser(userId);
    if (res.success) {
      toast.success("User permanently deleted.");
      onUpdated();
      onClose();
    } else {
      toast.error(res.error || "Delete failed");
    }
    setSaving(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Inspect & Edit User"
        className="w-full max-w-lg bg-bg-dark border-l border-border/80 shadow-2xl h-full flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Drawer Header */}
        <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/80 backdrop-blur-md flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
              <UserCog className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-text-primary leading-tight">
                Inspect & Edit User
              </h3>
              <p className="text-[11px] text-text-muted truncate">
                {detail ? detail.email : "Loading account details..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close user inspector"
            className="p-1.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-text-secondary hover:text-text-primary transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-safe space-y-4">
          {loading || !detail ? (
            <div className="studio-card py-14 flex items-center justify-center gap-2 text-xs text-text-secondary">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <span>Loading profile...</span>
            </div>
          ) : (
            <>
              {/* Identity Summary Card */}
              <div className="studio-card p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm text-text-primary">
                    {detail.name || "Unnamed User"}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-bg-input border border-border font-mono text-[10px] font-bold text-text-secondary">
                      {detail.role}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        detail.isBanned
                          ? "bg-red-500/15 border-red-500/30 text-red-700 dark:text-red-300"
                          : "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {detail.isBanned ? "BANNED" : "ACTIVE"}
                    </span>
                  </div>
                </div>
                <div className="text-text-secondary font-mono text-[11px] break-all">
                  {detail.email}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-text-muted">
                  Joined {detail.createdAtLabel}
                </div>
              </div>

              {/* Activity Counts */}
              <StudioSection
                title="Account Data Footprint"
                badge={
                  <span className="studio-pill">
                    <Activity className="w-3 h-3 text-accent" />
                    Activity
                  </span>
                }
                bodyClassName="p-3.5 sm:p-4"
              >
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ["Classes", detail._count.classSchedules],
                    ["Exams", detail._count.examSchedules],
                    ["Tasks", detail._count.assignments],
                    ["Posts", detail._count.posts],
                    ["Reviews", detail._count.facultyReviews],
                    ["Q-Papers", detail._count.questionPapers],
                    ["Mart", detail._count.marketplaceItems],
                    ["To-Let", detail._count.toLetListings ?? 0],
                    ["UniChat", detail._count.chatMessages],
                    ["Replies", detail._count.comments],
                  ].map(([label, count]) => (
                    <div
                      key={String(label)}
                      className="rounded-xl bg-bg-sidebar/50 border border-border/80 px-2.5 py-2"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                        {label}
                      </div>
                      <div className="font-mono tabular-nums font-bold text-text-primary text-sm mt-0.5">
                        {Number(count).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </StudioSection>

              {/* Edit Profile & Pass */}
              <StudioSection
                title="Edit Profile & Custom Pass Expiry"
                bodyClassName="p-4 space-y-3.5"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Student ID
                    </label>
                    <input
                      type="text"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Batch
                    </label>
                    <input
                      type="text"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value)}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Department
                    </label>
                    <select
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    >
                      <option value="">None / Unassigned</option>
                      {depts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Pass Status
                    </label>
                    <select
                      value={membershipStatus}
                      onChange={(e) =>
                        setMembershipStatus(e.target.value as "UNPAID" | "PENDING" | "ACTIVE" | "EXPIRED")
                      }
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                    >
                      <option value="UNPAID">UNPAID</option>
                      <option value="PENDING">PENDING</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="EXPIRED">EXPIRED</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Expiry (Blank = Lifetime)
                    </label>
                    <input
                      type="date"
                      value={membershipExpiresIso}
                      onChange={(e) => setMembershipExpiresIso(e.target.value)}
                      className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveProfile}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" /> Save Profile & Pass
                </button>
              </StudioSection>

              {/* Password Reset (hidden for peer ADMIN accounts) */}
              {(isSelf || detail.role !== "ADMIN") && (
                <StudioSection
                  title="Admin Password Reset"
                  badge={
                    <span className="studio-pill">
                      <KeyRound className="w-3 h-3 text-accent" />
                      Security
                    </span>
                  }
                  bodyClassName="p-4"
                >
                  <div className="flex gap-2">
                    <input
                      type="password"
                      placeholder="New temporary password (min 8 chars)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="studio-input flex-1 min-w-0 px-3 py-2 text-base sm:text-xs"
                    />
                    <button
                      type="button"
                      disabled={saving || newPassword.length < 8}
                      onClick={handleResetPassword}
                      className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:opacity-95 transition-colors disabled:opacity-50"
                    >
                      Reset
                    </button>
                  </div>
                </StudioSection>
              )}

              {/* Recent Payments */}
              {detail.membershipPayments.length > 0 && (
                <StudioSection
                  title="Payment History"
                  badge={
                    <span className="studio-pill font-mono tabular-nums">
                      <CreditCard className="w-3 h-3 text-accent" />
                      {detail.membershipPayments.length}
                    </span>
                  }
                  bodyClassName="p-4 space-y-2"
                >
                  {detail.membershipPayments.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl bg-bg-sidebar/40 border border-border/80 px-3 py-2 flex flex-wrap justify-between items-center gap-2 text-[11px]"
                    >
                      <div className="font-mono tabular-nums text-text-primary">
                        <span className="font-bold">{p.trxId}</span> · {p.planCode} (৳
                        {p.amountBdt.toLocaleString()})
                      </div>
                      <div className="flex items-center gap-1.5 font-mono tabular-nums">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            p.status === "APPROVED"
                              ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                              : p.status === "REJECTED"
                                ? "bg-red-500/15 border-red-500/25 text-red-700 dark:text-red-300"
                                : "bg-amber-500/15 border-amber-500/25 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {p.status}
                        </span>
                        <span className="text-text-muted">{p.createdAt}</span>
                      </div>
                    </div>
                  ))}
                </StudioSection>
              )}

              {/* Danger Zone (hidden for self and peer ADMIN accounts) */}
              {!isSelf && detail.role !== "ADMIN" && (
                <div className="rounded-2xl border border-red-500/35 bg-red-500/8 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-red-700 dark:text-red-300 uppercase tracking-wider">
                    Danger Zone
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Permanently deletes this account, all personal data, and stored avatar/Question Bank files.
                  </p>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDeleteUser}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Account Permanently
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

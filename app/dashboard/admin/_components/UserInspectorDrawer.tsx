"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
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
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, onClose]);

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
        className="w-full max-w-lg bg-bg-dark border-l border-border h-full overflow-y-auto p-5 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <UserCog className="w-5 h-5 text-accent" />
            <h3 className="text-sm font-bold">Inspect & Edit User</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-bg-card">
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading || !detail ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-text-secondary">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading profile...
          </div>
        ) : (
          <>
            <div className="glass-card p-3.5 space-y-1 text-xs">
              <div className="font-bold text-sm text-text-primary">{detail.name || "Unnamed User"}</div>
              <div className="text-text-secondary font-mono text-[11px]">{detail.email}</div>
              <div className="text-[11px] text-text-muted">
                Role: <strong>{detail.role}</strong> · Joined {detail.createdAtLabel} ·{" "}
                {detail.isBanned ? "BANNED" : "ACTIVE"}
              </div>
            </div>

            {/* Activity Counts */}
            <div className="glass-card p-3.5 space-y-2">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-accent" /> Account Data Footprint
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {[
                  ["Classes", detail._count.classSchedules],
                  ["Exams", detail._count.examSchedules],
                  ["Tasks", detail._count.assignments],
                  ["Posts", detail._count.posts],
                  ["Reviews", detail._count.facultyReviews],
                  ["Q-Papers", detail._count.questionPapers],
                  ["Mart", detail._count.marketplaceItems],
                  ["UniChat", detail._count.chatMessages],
                  ["Replies", detail._count.comments],
                ].map(([label, count]) => (
                  <div key={String(label)} className="rounded-lg bg-bg-input/60 border border-border px-2.5 py-1.5">
                    <div className="text-text-muted">{label}</div>
                    <div className="font-bold text-text-primary text-xs">{count}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Edit Profile & Pass */}
            <div className="glass-card p-4 space-y-3 text-xs">
              <div className="font-bold">Edit Profile & Custom Pass Expiry</div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-[11px] text-text-secondary mb-1">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-text-secondary mb-1">Student ID</label>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-text-secondary mb-1">Batch</label>
                  <input
                    type="text"
                    value={batch}
                    onChange={(e) => setBatch(e.target.value)}
                    className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-text-secondary mb-1">Department</label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5"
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
                  <label className="block text-[11px] text-text-secondary mb-1">Pass Status</label>
                  <select
                    value={membershipStatus}
                    onChange={(e) =>
                      setMembershipStatus(e.target.value as "UNPAID" | "PENDING" | "ACTIVE" | "EXPIRED")
                    }
                    className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5"
                  >
                    <option value="UNPAID">UNPAID</option>
                    <option value="PENDING">PENDING</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="EXPIRED">EXPIRED</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-text-secondary mb-1">
                    Expiry (Blank = Lifetime)
                  </label>
                  <input
                    type="date"
                    value={membershipExpiresIso}
                    onChange={(e) => setMembershipExpiresIso(e.target.value)}
                    className="w-full rounded-xl bg-bg-input border border-border px-3 py-1.5"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveProfile}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Save Profile & Pass
              </button>
            </div>

            {/* Password Reset */}
            <div className="glass-card p-4 space-y-2.5 text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-accent" /> Admin Password Reset
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="New temporary password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="flex-1 rounded-xl bg-bg-input border border-border px-3 py-1.5"
                />
                <button
                  type="button"
                  disabled={saving || newPassword.length < 8}
                  onClick={handleResetPassword}
                  className="px-3.5 py-1.5 rounded-xl bg-primary text-white font-semibold disabled:opacity-50"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Recent Payments */}
            {detail.membershipPayments.length > 0 && (
              <div className="glass-card p-4 space-y-2 text-xs">
                <div className="font-bold flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-accent" /> Payment History
                </div>
                <div className="space-y-1.5">
                  {detail.membershipPayments.map((p) => (
                    <div key={p.id} className="flex justify-between items-center text-[11px] border-b border-border/50 pb-1">
                      <div>
                        <span className="font-mono font-bold">{p.trxId}</span> · {p.planCode} (৳{p.amountBdt})
                      </div>
                      <span className="text-text-muted">{p.status} · {p.createdAt}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Danger Zone */}
            {!isSelf && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4 space-y-2">
                <div className="text-xs font-bold text-red-500">Danger Zone</div>
                <p className="text-[11px] text-text-secondary">
                  Permanently deletes this account, all personal data, and stored avatar/Question Bank files.
                </p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDeleteUser}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Account Permanently
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

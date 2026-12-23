"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  getAdminUsers,
  getModerationQueue,
  getAdminStats,
  moderateItem,
  toggleUserBan,
  createDriverAccount,
  setUserRole,
  broadcastAdminBusAlert,
  forceEndBusSession,
  getMembershipPayments,
  reviewMembershipPayment,
  setStudentMembership,
  createAccessCode,
  toggleAccessCode,
  syncOfficialSeuDirectory,
} from "./actions";
import { deleteAccessCode } from "./actions/users-and-ops";
import { DesignStudioTab } from "./_components/DesignStudioTab";
import { SettingsTab } from "./_components/SettingsTab";
import { PricingConfigPanel } from "./_components/PricingConfigPanel";
import { SeuDataTab } from "./_components/SeuDataTab";
import { DirectoryTab } from "./_components/DirectoryTab";
import { ContentBrowserTab } from "./_components/ContentBrowserTab";
import { PublicToolsTab } from "./_components/PublicToolsTab";
import { UserInspectorDrawer } from "./_components/UserInspectorDrawer";
import { AnnouncementsManagerTab } from "./_components/AnnouncementsManagerTab";
import { SystemOpsTab } from "./_components/SystemOpsTab";
import { StudioPageHeader, StudioStatCard } from "@/components/studio/StudioUI";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { SEU_BUS_SCHEDULES } from "@/lib/bus-schedules";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ShieldAlert,
  Users,
  AlertTriangle,
  Megaphone,
  Bus,
  Search,
  CheckCircle2,
  XCircle,
  BarChart3,
  Send,
  UserPlus,
  X,
  CreditCard,
  KeyRound,
  Copy,
  Check,
  Crown,
  RefreshCw,
  Sliders,
  Palette,
  Globe,
  BookOpen,
  Compass,
  Activity,
  UserCog,
  Trash2,
} from "lucide-react";

interface ModerationItem {
  id: string;
  type: "review" | "post" | "resource" | "question" | "mart" | "tolet";
  title: string;
  author: string;
  authorId: string;
  flagReason: string;
  date: string;
  content: string;
  status: "pending" | "approved" | "rejected";
}

interface StudentUser {
  id: string;
  studentId: string;
  name: string;
  department: string;
  batch: string;
  role: "STUDENT" | "DRIVER" | "ADMIN";
  status: "ACTIVE" | "BANNED";
  membershipStatus?: string;
  hasActiveMembership?: boolean;
  membershipExpiresAt?: string | null;
  joinedDate: string;
}

interface AdminPaymentItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  studentId: string;
  method: string;
  senderPhone: string | null;
  trxId: string;
  amountBdt: number;
  planCode: string;
  durationDays: number | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminNote: string | null;
  createdAt: string;
}

interface AdminAccessCodeItem {
  id: string;
  code: string;
  planCode: string;
  durationDays: number | null;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  note: string | null;
  expiresAt: string | null;
  createdAt: string;
}

interface DeptShare {
  code: string;
  name: string;
  count: number;
  percent: number;
}

interface ActiveFleetItem {
  sessionId: string;
  routeName: string;
  startedAt: string;
  lastPing: string;
}

const BAR_COLORS = ["bg-blue-500", "bg-amber-500", "bg-emerald-500", "bg-purple-500", "bg-cyan-500"];

type AdminTabId =
  | "overview"
  | "design-studio"
  | "settings"
  | "payments"
  | "seu-data"
  | "directory"
  | "moderation"
  | "public-tools"
  | "users"
  | "announcements"
  | "bus"
  | "ops";

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [moderationItems, setModerationItems] = useState<ModerationItem[]>([]);
  const [users, setUsers] = useState<StudentUser[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState<string | undefined>();
  const [userSearch, setUserSearch] = useState("");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [totalMatchedUsers, setTotalMatchedUsers] = useState<number | null>(null);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const skipNextUserSearchRef = useRef(true);
  const [actionError, setActionError] = useState("");
  const [busyModerationIds, setBusyModerationIds] = useState<Set<string>>(new Set());
  const [busyUserIds, setBusyUserIds] = useState<Set<string>>(new Set());
  const [busyBusIds, setBusyBusIds] = useState<Set<string>>(new Set());
  const [busyPaymentIds, setBusyPaymentIds] = useState<Set<string>>(new Set());
  const [payments, setPayments] = useState<AdminPaymentItem[]>([]);
  const [paymentSummary, setPaymentSummary] = useState({
    pendingCount: 0,
    approvedRevenueBdt: 0,
    approvedPaymentsCount: 0,
    activeStudentsCount: 0,
  });
  const [accessCodes, setAccessCodes] = useState<AdminAccessCodeItem[]>([]);
  const [newCodeInput, setNewCodeInput] = useState("");
  const [newCodePlan, setNewCodePlan] = useState<"SEMESTER" | "LIFETIME">("SEMESTER");
  const [newCodeMaxUses, setNewCodeMaxUses] = useState(1);
  const [newCodeNote, setNewCodeNote] = useState("");
  const [isCreatingCode, setIsCreatingCode] = useState(false);
  const [isSyncingSeu, setIsSyncingSeu] = useState(false);
  const [seuSyncSummary, setSeuSyncSummary] = useState<string>("");
  const [seuSyncWarnings, setSeuSyncWarnings] = useState<string[]>([]);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const [stats, setStats] = useState({
    totalUsers: 0,
    activePosts: 0,
    activeDrivers: 0,
  });
  const [deptShares, setDeptShares] = useState<DeptShare[]>([]);
  const [activeFleet, setActiveFleet] = useState<ActiveFleetItem[]>([]);

  const [busRoute, setBusRoute] = useState(SEU_BUS_SCHEDULES[0].name);
  const [busAlertMsg, setBusAlertMsg] = useState("");
  const [busAlertSent, setBusAlertSent] = useState(false);
  const [isSendingBusAlert, setIsSendingBusAlert] = useState(false);

  const [createDriverOpen, setCreateDriverOpen] = useState(false);
  const [driverName, setDriverName] = useState("");
  const [driverEmail, setDriverEmail] = useState("");
  const [driverPassword, setDriverPassword] = useState("");
  const [isCreatingDriver, setIsCreatingDriver] = useState(false);
  const [driverCreatedMsg, setDriverCreatedMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      setIsLoading(true);
      setActionError("");
      try {
        const [usersRes, modRes, statsRes, payRes] = await Promise.all([
          getAdminUsers({ pageSize: 200 }),
          getModerationQueue(),
          getAdminStats(),
          getMembershipPayments(),
        ]);
        if (cancelled) return;

        const errors: string[] = [];
        if (usersRes.success && usersRes.data) {
          setUsers(usersRes.data as StudentUser[]);
          setCurrentAdminId(usersRes.currentAdminId);
          if (typeof usersRes.totalMatched === "number") {
            setTotalMatchedUsers(usersRes.totalMatched);
          }
        } else if (usersRes.error) {
          errors.push(usersRes.error);
        }

        if (modRes.success && modRes.data) {
          setModerationItems(modRes.data as ModerationItem[]);
        } else if (modRes.error) {
          errors.push(modRes.error);
        }

        if (statsRes.success && statsRes.data) {
          setStats({
            totalUsers: statsRes.data.totalUsers,
            activePosts: statsRes.data.activePosts,
            activeDrivers: statsRes.data.activeDrivers,
          });
          setDeptShares(statsRes.data.departmentShares);
          setActiveFleet(statsRes.data.activeFleet);
        } else if (statsRes.error) {
          errors.push(statsRes.error);
        }

        if (payRes.success && payRes.data) {
          setPayments(payRes.data.payments as AdminPaymentItem[]);
          setPaymentSummary(payRes.data.summary);
          setAccessCodes(payRes.data.accessCodes as AdminAccessCodeItem[]);
        } else if (payRes.error) {
          errors.push(payRes.error);
        }

        if (errors.length > 0) {
          setActionError(errors[0]);
        }
      } catch {
        if (!cancelled) {
          setActionError("Failed to load admin console data. Please refresh.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  // Server-side user search so admins can find any user even beyond the initial 200-row fetch
  useEffect(() => {
    if (isLoading) return;
    if (skipNextUserSearchRef.current) {
      skipNextUserSearchRef.current = false;
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearchingUsers(true);
      try {
        const res = await getAdminUsers({
          pageSize: 200,
          search: userSearch.trim() || undefined,
          departmentCode: selectedDept !== "ALL" ? selectedDept : undefined,
        });
        if (!cancelled && res.success && res.data) {
          setUsers(res.data as StudentUser[]);
          if (typeof res.totalMatched === "number") {
            setTotalMatchedUsers(res.totalMatched);
          }
        }
      } catch {
        // Retain current rows on transient search error
      } finally {
        if (!cancelled) setIsSearchingUsers(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userSearch, selectedDept, isLoading]);

  const refreshStats = async () => {
    try {
      const statsRes = await getAdminStats();
      if (statsRes.success && statsRes.data) {
        setStats({
          totalUsers: statsRes.data.totalUsers,
          activePosts: statsRes.data.activePosts,
          activeDrivers: statsRes.data.activeDrivers,
        });
        setDeptShares(statsRes.data.departmentShares);
        setActiveFleet(statsRes.data.activeFleet);
      }
    } catch {
      // Non-fatal stats refresh error
    }
  };

  const handleModerationAction = async (id: string, action: "approved" | "rejected") => {
    if (busyModerationIds.has(id)) return;
    const targetItem = moderationItems.find((item) => item.id === id);
    if (
      action === "rejected" &&
      typeof window !== "undefined" &&
      !window.confirm(
        `Permanently remove "${targetItem?.title || "this item"}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    setActionError("");
    setBusyModerationIds((prev) => new Set(prev).add(id));
    try {
      const res = await moderateItem(id, action);
      if (res.success) {
        if (action === "rejected") {
          setModerationItems((prev) => prev.filter((item) => item.id !== id));
        } else {
          setModerationItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, status: "approved" } : item))
          );
          if (targetItem?.type === "post") {
            setStats((prev) => ({ ...prev, activePosts: prev.activePosts + 1 }));
          }
        }
      } else {
        setActionError(res.error || "Failed to moderate item");
      }
    } catch {
      setActionError("Network error while applying moderation action.");
    } finally {
      setBusyModerationIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleToggleUserStatus = async (id: string) => {
    if (busyUserIds.has(id)) return;
    const targetUser = users.find((user) => user.id === id);
    const targetBanned = targetUser?.status !== "BANNED";
    if (
      targetBanned &&
      typeof window !== "undefined" &&
      !window.confirm(`Suspend ${targetUser?.name || "this user"}? Active sessions will be blocked.`)
    ) {
      return;
    }
    setActionError("");
    setBusyUserIds((prev) => new Set(prev).add(id));
    try {
      const res = await toggleUserBan(id, targetBanned);
      if (res.success) {
        setUsers((prev) =>
          prev.map((user) => {
            if (user.id !== id) return user;
            return { ...user, status: res.isBanned ? "BANNED" : "ACTIVE" };
          })
        );
        if (targetBanned && targetUser?.role === "DRIVER") {
          void refreshStats();
        }
      } else {
        setActionError(res.error || "Failed to update user status");
      }
    } catch {
      setActionError("Network error while updating user status.");
    } finally {
      setBusyUserIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleToggleUserRole = async (id: string, currentRole: "STUDENT" | "DRIVER" | "ADMIN") => {
    if (currentRole === "ADMIN" || busyUserIds.has(id)) return;
    const nextRole = currentRole === "DRIVER" ? "STUDENT" : "DRIVER";
    const targetUser = users.find((user) => user.id === id);
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Change ${targetUser?.name || "this user"}'s role from ${currentRole} to ${nextRole}?`)
    ) {
      return;
    }
    setActionError("");
    setBusyUserIds((prev) => new Set(prev).add(id));
    try {
      const res = await setUserRole(id, nextRole);
      if (res.success && res.role) {
        setUsers((prev) =>
          prev.map((user) => (user.id === id ? { ...user, role: res.role as StudentUser["role"] } : user))
        );
        if (currentRole === "DRIVER") {
          void refreshStats();
        }
      } else {
        setActionError(res.error || "Failed to update user role");
      }
    } catch {
      setActionError("Network error while updating user role.");
    } finally {
      setBusyUserIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleCreateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError("");
    setDriverCreatedMsg("");
    setIsCreatingDriver(true);
    try {
      const res = await createDriverAccount({
        name: driverName,
        email: driverEmail,
        password: driverPassword,
      });
      if (res.success && res.data) {
        setUsers((prev) => [res.data as StudentUser, ...prev]);
        setStats((prev) => ({ ...prev, totalUsers: prev.totalUsers + 1 }));
        setTotalMatchedUsers((prev) => (prev !== null ? prev + 1 : prev));
        setDriverName("");
        setDriverEmail("");
        setDriverPassword("");
        setCreateDriverOpen(false);
        setDriverCreatedMsg(`Driver account "${res.data.name}" created. They can sign in on /login.`);
        setTimeout(() => setDriverCreatedMsg(""), 5000);
      } else {
        setActionError(res.error || "Failed to create driver account");
      }
    } catch {
      setActionError("Network error while creating driver account");
    } finally {
      setIsCreatingDriver(false);
    }
  };

  const handleForceStopBus = async (sessionId: string) => {
    if (busyBusIds.has(sessionId)) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm("Force-stop this live bus GPS session?")
    ) {
      return;
    }
    setActionError("");
    setBusyBusIds((prev) => new Set(prev).add(sessionId));
    try {
      const res = await forceEndBusSession(sessionId);
      if (res.success) {
        setActiveFleet((prev) => prev.filter((f) => f.sessionId !== sessionId));
        setStats((prev) => ({ ...prev, activeDrivers: Math.max(0, prev.activeDrivers - 1) }));
      } else {
        setActionError(res.error || "Failed to stop session");
      }
    } catch {
      setActionError("Network error while stopping bus session.");
    } finally {
      setBusyBusIds((prev) => {
        const next = new Set(prev);
        next.delete(sessionId);
        return next;
      });
    }
  };

  const handleCloseInspector = useCallback(() => {
    setInspectedUserId(null);
  }, []);

  const handleSendBusAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingBusAlert || !busAlertMsg.trim()) return;
    setActionError("");
    setIsSendingBusAlert(true);
    try {
      const res = await broadcastAdminBusAlert(busRoute, busAlertMsg);
      if (res.success) {
        setBusAlertSent(true);
        setBusAlertMsg("");
        window.setTimeout(() => setBusAlertSent(false), 3000);
      } else {
        setActionError(res.error || "Failed to broadcast transit alert");
      }
    } catch {
      setActionError("Network error while broadcasting transit alert");
    } finally {
      setIsSendingBusAlert(false);
    }
  };

  // Server-side search already filters by name, studentId, email, and department
  const filteredUsers = users;

  const refreshPayments = async () => {
    try {
      const payRes = await getMembershipPayments();
      if (payRes.success && payRes.data) {
        setPayments(payRes.data.payments as AdminPaymentItem[]);
        setPaymentSummary(payRes.data.summary);
        setAccessCodes(payRes.data.accessCodes as AdminAccessCodeItem[]);
      }
    } catch {
      // Non-fatal refresh error
    }
  };

  const handleReviewPayment = async (paymentId: string, decision: "APPROVED" | "REJECTED") => {
    if (busyPaymentIds.has(paymentId)) return;
    let adminNote: string | undefined;
    if (decision === "REJECTED" && typeof window !== "undefined") {
      const reason = window.prompt(
        "Optional reason for rejecting this TrxID (shown to the student):",
        "TrxID not found in bKash/Nagad statement."
      );
      if (reason === null) return;
      adminNote = reason.trim() || undefined;
    }

    setActionError("");
    setBusyPaymentIds((prev) => new Set(prev).add(paymentId));
    try {
      const res = await reviewMembershipPayment(paymentId, decision, adminNote);
      if (res.success) {
        await refreshPayments();
        const refreshedUsers = await getAdminUsers({
          pageSize: 200,
          search: userSearch.trim() || undefined,
          departmentCode: selectedDept !== "ALL" ? selectedDept : undefined,
        });
        if (refreshedUsers.success && refreshedUsers.data) {
          setUsers(refreshedUsers.data as StudentUser[]);
          if (typeof refreshedUsers.totalMatched === "number") {
            setTotalMatchedUsers(refreshedUsers.totalMatched);
          }
        }
      } else {
        setActionError(res.error || "Failed to review payment");
      }
    } catch {
      setActionError("Network error while reviewing payment.");
    } finally {
      setBusyPaymentIds((prev) => {
        const next = new Set(prev);
        next.delete(paymentId);
        return next;
      });
    }
  };

  const handleSetMembership = async (
    userId: string,
    action: "GRANT_SEMESTER" | "GRANT_LIFETIME" | "REVOKE"
  ) => {
    if (busyUserIds.has(userId)) return;
    const targetUser = users.find((u) => u.id === userId);
    if (
      action === "REVOKE" &&
      typeof window !== "undefined" &&
      !window.confirm(`Revoke Student Pass for ${targetUser?.name || "this student"}?`)
    ) {
      return;
    }
    setActionError("");
    setBusyUserIds((prev) => new Set(prev).add(userId));
    try {
      const res = await setStudentMembership(userId, action);
      if (res.success) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  membershipStatus: res.membershipStatus,
                  hasActiveMembership: res.hasActiveMembership,
                  membershipExpiresAt: res.membershipExpiresAt,
                }
              : u
          )
        );
        void refreshPayments();
      } else {
        setActionError(res.error || "Failed to update student pass");
      }
    } catch {
      setActionError("Network error while updating student pass.");
    } finally {
      setBusyUserIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  const handleCreateAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingCode) return;
    setActionError("");
    setIsCreatingCode(true);
    try {
      const res = await createAccessCode({
        customCode: newCodeInput.trim() || undefined,
        planCode: newCodePlan,
        maxUses: newCodeMaxUses,
        note: newCodeNote.trim() || undefined,
      });
      if (res.success && res.data) {
        setAccessCodes((prev) => [res.data as AdminAccessCodeItem, ...prev]);
        setNewCodeInput("");
        setNewCodeNote("");
        setNewCodeMaxUses(1);
      } else {
        setActionError(res.error || "Failed to create access code");
      }
    } catch {
      setActionError("Network error while creating access code.");
    } finally {
      setIsCreatingCode(false);
    }
  };

  const handleToggleAccessCode = async (codeId: string, nextActive: boolean) => {
    setActionError("");
    try {
      const res = await toggleAccessCode(codeId, nextActive);
      if (res.success) {
        setAccessCodes((prev) =>
          prev.map((c) => (c.id === codeId ? { ...c, isActive: nextActive } : c))
        );
      } else {
        setActionError(res.error || "Failed to update access code");
      }
    } catch {
      setActionError("Network error while updating access code.");
    }
  };

  const handleSyncOfficialSeu = async () => {
    if (isSyncingSeu) return;
    setActionError("");
    setSeuSyncSummary("");
    setSeuSyncWarnings([]);
    setIsSyncingSeu(true);
    try {
      const res = await syncOfficialSeuDirectory();
      if (res.success && res.data) {
        const warnings = res.data.warnings || [];
        setSeuSyncWarnings(warnings);
        setSeuSyncSummary(
          `Synced ${res.data.facultyFetched} live faculty (${res.data.facultyAdded} added, ${res.data.facultyUpdated} updated) and ${res.data.coursesUpserted} curriculum courses, plus refreshed notices, calendar & tuition caches.`
        );
      } else {
        setActionError(res.error || "Official SEU sync failed");
      }
    } catch {
      setActionError("Network error while syncing official SEU data.");
    } finally {
      setIsSyncingSeu(false);
    }
  };

  const pendingCount = moderationItems.filter((i) => i.status === "pending").length;
  const pendingPaymentsCount = payments.filter((p) => p.status === "PENDING").length;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <StudioPageHeader
        icon={<ShieldAlert className="w-5 h-5" />}
        iconAccent="from-amber-400 to-amber-500"
        title="Super-Admin Control Plane"
        subtitle="Control theme, branding, all 32 page overrides, module policies, feature toggles, pass pricing, official SEU data, and live moderation from one console."
        badge={<span className="studio-pill">SEU System Admin</span>}
        statusPill={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold whitespace-nowrap">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            System Online
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => {
              setActionError("");
              setActiveTab("design-studio");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors whitespace-nowrap"
          >
            <Palette className="w-3.5 h-3.5 text-accent" />
            Design Studio
          </button>
        }
      />

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-sm"
        >
          {actionError}
        </div>
      )}

      <div className="studio-surface p-1.5">
        <div
          role="tablist"
          aria-label="Admin control plane sections"
          className="flex items-center gap-1 overflow-x-auto hide-scrollbar"
        >
          {(
            [
              { id: "overview", label: "Overview", icon: BarChart3 },
              { id: "design-studio", label: "Design & Pages", icon: Palette },
              { id: "settings", label: "Settings & Flags", icon: Sliders },
              {
                id: "payments",
                label: "Payments & Pricing",
                icon: CreditCard,
                badge: pendingPaymentsCount > 0 ? pendingPaymentsCount : null,
              },
              { id: "seu-data", label: "SEU Data Studio", icon: Globe },
              { id: "directory", label: "Directory", icon: BookOpen },
              {
                id: "moderation",
                label: "Moderation & Content",
                icon: AlertTriangle,
                badge: pendingCount > 0 ? pendingCount : null,
              },
              { id: "public-tools", label: "Campus & Tools", icon: Compass },
              { id: "users", label: "Users & Drivers", icon: Users },
              { id: "announcements", label: "Announcements", icon: Megaphone },
              { id: "bus", label: "Live Bus Fleet", icon: Bus },
              { id: "ops", label: "System Ops & Audit", icon: Activity },
            ] as Array<{ id: AdminTabId; label: string; icon: typeof BarChart3; badge?: number | null }>
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActionError("");
                  setActiveTab(tab.id);
                }}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold shadow-sm"
                    : "text-text-secondary hover:bg-bg-card hover:text-text-primary"
                }`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold rounded-full ${
                      isActive ? "bg-slate-950 text-amber-400" : "bg-danger text-white"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          {isLoading ? (
            <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading admin overview">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="studio-card p-3.5 sm:p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="h-3.5 w-20 rounded bg-bg-card-hover" />
                      <div className="w-4 h-4 rounded bg-bg-card-hover" />
                    </div>
                    <div className="h-8 w-16 rounded-lg bg-bg-card-hover" />
                    <div className="h-3 w-2/3 rounded bg-bg-card-hover/70" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div key={idx} className="studio-card p-4 sm:p-5 space-y-3">
                    <div className="h-5 w-44 rounded bg-bg-card-hover" />
                    <div className="space-y-2.5">
                      {Array.from({ length: 3 }).map((__, rIdx) => (
                        <div key={rIdx} className="h-10 w-full rounded-xl bg-bg-card-hover/60" />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="studio-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-emerald-500/25">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-sm font-bold text-text-primary flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    Official seu.edu.bd Auto-Sync (Daily Cron + On-Demand)
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Automatically syncs live SEU faculty directories (rooms, initials, designations),
                    all 1,200+ curriculum courses, notices, calendar, and tuition caches.
                  </p>
                  {seuSyncSummary && (
                    <p
                      className={`text-xs font-medium pt-0.5 ${
                        seuSyncWarnings.length > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {seuSyncWarnings.length > 0 ? "⚠" : "✓"} {seuSyncSummary}
                    </p>
                  )}
                  {seuSyncWarnings.length > 0 && (
                    <ul className="text-[11px] text-amber-700 dark:text-amber-300 list-disc pl-4 space-y-0.5 pt-0.5">
                      {seuSyncWarnings.slice(0, 5).map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleSyncOfficialSeu}
                  disabled={isSyncingSeu}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50 flex-shrink-0 whitespace-nowrap transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSeu ? "animate-spin" : ""}`} />
                  {isSyncingSeu ? "Syncing seu.edu.bd..." : "Sync Official SEU Now"}
                </button>
              </div>

              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                <StudioStatCard
                  icon={<Users className="w-4 h-4" />}
                  iconClassName="bg-blue-500/15 text-blue-500 dark:text-blue-400"
                  label="Total Users"
                  value={stats.totalUsers}
                  hint="Registered SEU accounts"
                />
                <StudioStatCard
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  iconClassName="bg-purple-500/15 text-purple-600 dark:text-purple-400"
                  label="Active Posts"
                  value={stats.activePosts}
                  hint="Approved community posts"
                />
                <StudioStatCard
                  icon={<AlertTriangle className="w-4 h-4" />}
                  iconClassName="bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  label="Moderation"
                  value={pendingCount}
                  hint="Items awaiting review"
                />
                <StudioStatCard
                  icon={<Bus className="w-4 h-4" />}
                  iconClassName="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  label="Active Drivers"
                  value={stats.activeDrivers}
                  hint="Live shuttle GPS feeds"
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="studio-card p-4 sm:p-5 space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/70">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span className="truncate">Immediate Action Items</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("moderation")}
                  className="text-xs font-semibold text-accent hover:underline flex-shrink-0 whitespace-nowrap font-mono tabular-nums"
                >
                  View All ({pendingCount})
                </button>
              </div>

              <div className="space-y-2.5">
                {moderationItems.filter((i) => i.status === "pending").length === 0 ? (
                  <p className="text-xs text-text-muted py-4 text-center">
                    No pending items in the moderation queue.
                  </p>
                ) : (
                  moderationItems
                    .filter((i) => i.status === "pending")
                    .slice(0, 3)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-bg-input/60 border border-border/80 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <span className="inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                            {item.type}
                          </span>
                          <h4 className="text-sm font-medium text-text-primary truncate">
                            {item.title}
                          </h4>
                          <p className="text-xs text-text-muted line-clamp-1">{item.content}</p>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            disabled={busyModerationIds.has(item.id)}
                            onClick={() => handleModerationAction(item.id, "approved")}
                            aria-label={`Approve ${item.title}`}
                            title="Approve"
                            className="p-2 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/30 transition-colors disabled:opacity-40"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busyModerationIds.has(item.id)}
                            onClick={() => handleModerationAction(item.id, "rejected")}
                            aria-label={`Reject ${item.title}`}
                            title="Reject"
                            className="p-2 rounded-lg bg-danger/20 text-danger hover:bg-danger/30 transition-colors disabled:opacity-40"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>

            <div className="studio-card p-4 sm:p-5 space-y-4 min-w-0">
              <div className="pb-2.5 border-b border-border/70">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-accent flex-shrink-0" />
                  <span>Registered Students by Department</span>
                </h3>
              </div>

              {deptShares.length === 0 || deptShares.every((d) => d.count === 0) ? (
                <p className="text-xs text-text-muted py-4 text-center">
                  Department distribution will appear as students register.
                </p>
              ) : (
                <div className="space-y-3">
                  {deptShares.map((d, idx) => (
                    <div key={d.code} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3 text-xs">
                        <span className="text-text-secondary min-w-0 break-words">{d.name}</span>
                        <span className="font-mono font-bold text-text-primary flex-shrink-0 whitespace-nowrap tabular-nums">
                          {d.count} ({d.percent}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-bg-input rounded-full overflow-hidden">
                        <div
                          className={`h-full w-full origin-left ${BAR_COLORS[idx % BAR_COLORS.length]} rounded-full transition-transform duration-500 ease-[var(--ease-out)]`}
                          style={{ transform: `scaleX(${Math.max(0, Math.min(1, d.percent / 100))})` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* TAB: ADMIN DESIGN & PAGES STUDIO */}
      {activeTab === "design-studio" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <DesignStudioTab />
        </motion.div>
      )}

      {/* TAB 2: MODERATION QUEUE */}
      {activeTab === "moderation" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <h2 className="text-lg font-bold text-text-primary">
              Content Moderation Queue ({moderationItems.length})
            </h2>
            <div className="text-xs text-text-muted">
              Flagged reviews &amp; To-Let posts, plus pending posts, resources, question papers, and mart listings
            </div>
          </div>

          {moderationItems.length === 0 ? (
            <div className="studio-card p-8 text-center text-text-muted text-sm">
              Moderation queue is clear.
            </div>
          ) : (
            <div className="space-y-3">
              {moderationItems.map((item) => (
                <div
                  key={item.id}
                  className="studio-card p-4 sm:p-5 space-y-3 border border-border/80"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/50 pb-3">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider rounded-full flex-shrink-0 ${
                          item.type === "review"
                            ? "bg-purple-500/20 text-purple-700 dark:text-purple-300"
                            : item.type === "post"
                              ? "bg-blue-500/20 text-blue-700 dark:text-blue-300"
                              : item.type === "question"
                                ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                : item.type === "mart"
                                  ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                                  : item.type === "tolet"
                                    ? "bg-teal-500/20 text-teal-700 dark:text-teal-300"
                                    : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {item.type}
                      </span>
                      <h3 className="font-semibold text-text-primary text-sm sm:text-base min-w-0 [overflow-wrap:anywhere]">
                        {item.title}
                      </h3>
                    </div>

                    <span
                      className={`px-2 py-0.5 text-xs font-medium rounded w-fit flex-shrink-0 ${
                        item.status === "pending"
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                          : item.status === "approved"
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-danger/20 text-danger"
                      }`}
                    >
                      Status: {item.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="bg-bg-dark/50 p-3 rounded-xl border border-border/40 text-sm text-text-secondary leading-relaxed [overflow-wrap:anywhere]">
                    &ldquo;{item.content}&rdquo;
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-text-muted">
                    <div className="flex items-center gap-x-3 gap-y-1 flex-wrap">
                      <span>
                        Author: <strong className="text-text-primary">{item.author}</strong> (
                        {item.authorId})
                      </span>
                      <span>•</span>
                      <span className="text-amber-700 dark:text-amber-400">Flag: {item.flagReason}</span>
                      <span>•</span>
                      <span>{item.date}</span>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        onClick={() => handleModerationAction(item.id, "approved")}
                        disabled={item.status === "approved" || busyModerationIds.has(item.id)}
                        className="flex-1 sm:flex-initial justify-center px-3 py-2 sm:py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {busyModerationIds.has(item.id) ? "Working..." : "Approve"}
                      </button>
                      <button
                        onClick={() => handleModerationAction(item.id, "rejected")}
                        disabled={item.status === "rejected" || busyModerationIds.has(item.id)}
                        className="flex-1 sm:flex-initial justify-center px-3 py-2 sm:py-1.5 rounded-lg bg-danger/80 hover:bg-danger text-white font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-border">
            <ContentBrowserTab />
          </div>
        </motion.div>
      )}

      {/* TAB: GLOBAL SETTINGS & FEATURE FLAGS */}
      {activeTab === "settings" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SettingsTab />
        </motion.div>
      )}

      {/* TAB: OFFICIAL SEU DATA STUDIO */}
      {activeTab === "seu-data" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SeuDataTab />
        </motion.div>
      )}

      {/* TAB: ACADEMIC DIRECTORY */}
      {activeTab === "directory" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <DirectoryTab />
        </motion.div>
      )}

      {/* TAB: PUBLIC TOOLS & CAMPUS DATA */}
      {activeTab === "public-tools" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <PublicToolsTab />
        </motion.div>
      )}

      {/* TAB: SYSTEM OPS & AUDIT LOG */}
      {activeTab === "ops" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SystemOpsTab />
        </motion.div>
      )}

      {/* TAB 3: USER MANAGEMENT */}
      {activeTab === "users" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex gap-3">
            <div className="relative sm:col-span-2 xl:flex-1 min-w-0">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Search by Name, Student ID, or Email..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
              />
            </div>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full min-w-0 xl:w-60 px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="ALL">All Departments</option>
              {SEU_DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreateDriverOpen((v) => !v)}
              className="w-full xl:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-sm font-semibold hover:shadow-md transition-colors flex-shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Create Driver
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-text-muted">
            <span>
              Showing {filteredUsers.length}
              {totalMatchedUsers !== null ? ` of ${totalMatchedUsers}` : ""} user
              {(totalMatchedUsers ?? filteredUsers.length) === 1 ? "" : "s"}
            </span>
            {isSearchingUsers && <span>Searching directory...</span>}
          </div>

          {driverCreatedMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
              {driverCreatedMsg}
            </div>
          )}

          {createDriverOpen && (
            <form
              onSubmit={handleCreateDriver}
              className="studio-card p-4 sm:p-5 border border-accent/30 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2 min-w-0">
                  <Bus className="w-4 h-4 text-accent flex-shrink-0" />
                  <span>Create Bus Driver Account (Driver Portal Only)</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateDriverOpen(false)}
                  aria-label="Close create driver form"
                  className="p-1.5 text-text-muted hover:text-text-primary flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Driver full name"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl bg-bg-dark border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
                <input
                  type="email"
                  required
                  placeholder="Driver login email"
                  value={driverEmail}
                  onChange={(e) => setDriverEmail(e.target.value)}
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl bg-bg-dark border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Password (min 8 chars)"
                  value={driverPassword}
                  onChange={(e) => setDriverPassword(e.target.value)}
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl bg-bg-dark border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateDriverOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-xs text-text-secondary hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingDriver}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:shadow-md disabled:opacity-50"
                >
                  {isCreatingDriver ? "Creating..." : "Create Driver Account"}
                </button>
              </div>
            </form>
          )}

          {/* Card View (< xl) */}
          <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredUsers.length === 0 ? (
              <div className="md:col-span-2 studio-card p-6 text-center text-sm text-text-muted">
                No matching users found.
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isProtected = user.id === currentAdminId || user.role === "ADMIN";
                return (
                  <div key={user.id} className="studio-card p-4 space-y-3 border border-border min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                          {user.name[0] || "U"}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-text-primary truncate">
                            {user.name}
                          </div>
                          <div className="text-xs font-mono text-accent truncate">
                            {user.studentId}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold flex-shrink-0 ${
                          user.status === "ACTIVE"
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-danger/20 text-danger"
                        }`}
                      >
                        {user.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs">
                      <div className="flex items-center gap-2 text-text-secondary">
                        <span>
                          {user.department} • {user.batch}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            user.role === "ADMIN"
                              ? "bg-accent/20 text-accent"
                              : user.role === "DRIVER"
                                ? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300"
                                : "bg-slate-200 text-slate-700 dark:bg-slate-700/50 dark:text-slate-300"
                          }`}
                        >
                          {user.role}
                        </span>
                        {user.role === "STUDENT" && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              user.hasActiveMembership
                                ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                : user.membershipStatus === "PENDING"
                                  ? "bg-blue-500/20 text-blue-700 dark:text-blue-300"
                                  : "bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {user.hasActiveMembership
                              ? user.membershipExpiresAt
                                ? `PASS · ${user.membershipExpiresAt}`
                                : "PASS · LIFETIME"
                              : user.membershipStatus || "UNPAID"}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        {user.role === "STUDENT" && (
                          <>
                            <button
                              type="button"
                              disabled={busyUserIds.has(user.id)}
                              onClick={() =>
                                handleSetMembership(
                                  user.id,
                                  user.hasActiveMembership ? "REVOKE" : "GRANT_SEMESTER"
                                )
                              }
                              className="flex-1 sm:flex-initial text-center px-2.5 py-1.5 rounded-lg text-xs font-medium border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-colors disabled:opacity-40 whitespace-nowrap"
                            >
                              {user.hasActiveMembership ? "Revoke Pass" : "Grant Semester"}
                            </button>
                            {(!user.hasActiveMembership || user.membershipExpiresAt) && (
                              <button
                                type="button"
                                disabled={busyUserIds.has(user.id)}
                                onClick={() => handleSetMembership(user.id, "GRANT_LIFETIME")}
                                className="flex-1 sm:flex-initial text-center px-2.5 py-1.5 rounded-lg text-xs font-medium border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 transition-colors disabled:opacity-40 whitespace-nowrap"
                              >
                                Grant Lifetime
                              </button>
                            )}
                          </>
                        )}
                        {!isProtected && (
                          <button
                            type="button"
                            disabled={busyUserIds.has(user.id)}
                            onClick={() => handleToggleUserRole(user.id, user.role)}
                            className="flex-1 sm:flex-initial text-center px-2.5 py-1.5 rounded-lg text-xs font-medium border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 transition-colors disabled:opacity-40 whitespace-nowrap"
                          >
                            {user.role === "DRIVER" ? "Make Student" : "Make Driver"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectedUserId(user.id)}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-accent/40 text-accent hover:bg-accent/10 transition-colors whitespace-nowrap"
                        >
                          <UserCog className="w-3.5 h-3.5" /> Inspect
                        </button>
                        <button
                          disabled={isProtected || busyUserIds.has(user.id)}
                          title={isProtected ? "Admin accounts cannot be suspended" : undefined}
                          onClick={() => handleToggleUserStatus(user.id)}
                          className="flex-1 sm:flex-initial text-center px-3 py-1.5 rounded-lg text-xs font-medium border border-border hover:bg-bg-card text-text-secondary hover:text-text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {user.status === "BANNED" ? "Unban" : "Suspend"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View (xl+) */}
          <div className="hidden xl:block studio-card overflow-hidden border border-border">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-bg-dark/60 text-text-muted border-b border-border text-xs uppercase tracking-wider">
                  <tr>
                    <th className="p-4">Student</th>
                    <th className="p-4 whitespace-nowrap">Student ID</th>
                    <th className="p-4 whitespace-nowrap">Dept / Batch</th>
                    <th className="p-4">Role</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-sm text-text-muted">
                        No users match your search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => {
                    const isProtected = user.id === currentAdminId || user.role === "ADMIN";
                    return (
                      <tr key={user.id} className="hover:bg-bg-card-hover/40 transition-colors">
                        <td className="p-4 font-medium text-text-primary">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                              {user.name[0] || "U"}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate">{user.name}</div>
                              <div className="text-xs text-text-muted">Joined {user.joinedDate}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 font-mono text-xs text-accent whitespace-nowrap">
                          {user.studentId}
                        </td>
                        <td className="p-4 text-text-secondary whitespace-nowrap">
                          {user.department} • {user.batch}
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              user.role === "ADMIN"
                                ? "bg-accent/20 text-accent"
                                : user.role === "DRIVER"
                                  ? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300"
                                  : "bg-slate-200 text-slate-700 dark:bg-slate-700/50 dark:text-slate-300"
                            }`}
                          >
                            {user.role}
                          </span>
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-semibold ${
                                user.status === "ACTIVE"
                                  ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                  : "bg-danger/20 text-danger"
                              }`}
                            >
                              {user.status}
                            </span>
                            {user.role === "STUDENT" && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  user.hasActiveMembership
                                    ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                    : user.membershipStatus === "PENDING"
                                      ? "bg-blue-500/20 text-blue-700 dark:text-blue-300"
                                      : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                                }`}
                              >
                                {user.hasActiveMembership
                                  ? user.membershipExpiresAt
                                    ? `PASS (${user.membershipExpiresAt})`
                                    : "LIFETIME"
                                  : user.membershipStatus || "UNPAID"}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {user.role === "STUDENT" && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyUserIds.has(user.id)}
                                  onClick={() =>
                                    handleSetMembership(
                                      user.id,
                                      user.hasActiveMembership ? "REVOKE" : "GRANT_SEMESTER"
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg text-xs font-medium border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-colors disabled:opacity-40"
                                >
                                  {user.hasActiveMembership ? "Revoke Pass" : "Grant Semester"}
                                </button>
                                {(!user.hasActiveMembership || user.membershipExpiresAt) && (
                                  <button
                                    type="button"
                                    disabled={busyUserIds.has(user.id)}
                                    onClick={() => handleSetMembership(user.id, "GRANT_LIFETIME")}
                                    className="px-2.5 py-1 rounded-lg text-xs font-medium border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 transition-colors disabled:opacity-40"
                                  >
                                    Lifetime
                                  </button>
                                )}
                              </>
                            )}
                            {!isProtected && (
                              <button
                                type="button"
                                disabled={busyUserIds.has(user.id)}
                                onClick={() => handleToggleUserRole(user.id, user.role)}
                                className="px-2.5 py-1 rounded-lg text-xs font-medium border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 transition-colors disabled:opacity-40"
                              >
                                {user.role === "DRIVER" ? "Make Student" : "Make Driver"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setInspectedUserId(user.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-accent/40 text-accent hover:bg-accent/10 transition-colors"
                            >
                              <UserCog className="w-3.5 h-3.5" /> Inspect
                            </button>
                            <button
                              disabled={isProtected || busyUserIds.has(user.id)}
                              title={isProtected ? "Admin accounts cannot be suspended" : undefined}
                              onClick={() => handleToggleUserStatus(user.id)}
                              className="px-2.5 py-1 rounded-lg text-xs font-medium border border-border hover:bg-bg-card text-text-secondary hover:text-text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {user.status === "BANNED" ? "Unban" : "Suspend"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }))}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}

      {/* TAB 4: CAMPUS ANNOUNCEMENTS (CREATE, EDIT & DELETE) */}
      {activeTab === "announcements" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <AnnouncementsManagerTab />
        </motion.div>
      )}

      {/* TAB: PAYMENTS & STUDENT PASSES */}
      {activeTab === "payments" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <PricingConfigPanel onBulkExtended={() => void refreshPayments()} />

          {/* Revenue & Pass Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="studio-card p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-muted uppercase tracking-wider font-medium">
                <span>Pending TrxIDs</span>
                <CreditCard className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-text-primary">
                {paymentSummary.pendingCount}
              </p>
              <p className="text-xs text-text-muted">Awaiting manual verification</p>
            </div>
            <div className="studio-card p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-muted uppercase tracking-wider font-medium">
                <span>Approved Revenue</span>
                <Crown className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl sm:text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                ৳{paymentSummary.approvedRevenueBdt.toLocaleString("en-US")}
              </p>
              <p className="text-xs text-text-muted">
                Across {paymentSummary.approvedPaymentsCount} approved passes
              </p>
            </div>
            <div className="studio-card p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-muted uppercase tracking-wider font-medium">
                <span>Active Paid Students</span>
                <Users className="w-4 h-4 text-blue-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-text-primary">
                {paymentSummary.activeStudentsCount}
              </p>
              <p className="text-xs text-text-muted">Active Dashboard memberships</p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
            {/* Left 2 cols: Payment Verification Queue */}
            <div className="xl:col-span-2 studio-card p-4 sm:p-6 space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-text-primary">
                  bKash / Nagad Payment Queue ({payments.length})
                </h2>
                <button
                  type="button"
                  onClick={() => void refreshPayments()}
                  className="px-3 py-1.5 rounded-lg bg-bg-dark border border-border text-xs font-medium text-text-secondary hover:text-text-primary"
                >
                  Refresh
                </button>
              </div>

              {payments.length === 0 ? (
                <p className="text-sm text-text-muted text-center py-8">
                  No membership payment submissions yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 sm:p-4 rounded-xl bg-bg-dark/60 border border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-accent break-all">
                            {p.trxId}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-bg-card border border-border text-[10px] font-bold uppercase">
                            {p.method === "BKASH_MANUAL"
                              ? "bKash"
                              : p.method === "NAGAD_MANUAL"
                                ? "Nagad"
                                : p.method === "ACCESS_CODE"
                                  ? "Code"
                                  : p.method}
                          </span>
                          <span className="text-xs font-bold text-text-primary">
                            ৳{p.amountBdt} ({p.planCode})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.status === "APPROVED"
                                ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                                : p.status === "REJECTED"
                                  ? "bg-danger/20 text-danger"
                                  : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary break-words">
                          <strong>{p.userName}</strong> ({p.studentId}) · {p.userEmail}
                        </p>
                        <p className="text-[11px] text-text-muted">
                          {p.senderPhone ? `Sender: ${p.senderPhone} · ` : ""}
                          Submitted {p.createdAt}
                          {p.adminNote ? ` · Note: ${p.adminNote}` : ""}
                        </p>
                      </div>

                      {p.status === "PENDING" && (
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            disabled={busyPaymentIds.has(p.id)}
                            onClick={() => handleReviewPayment(p.id, "APPROVED")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors disabled:opacity-40"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyPaymentIds.has(p.id)}
                            onClick={() => handleReviewPayment(p.id, "REJECTED")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-danger/15 border border-danger/30 text-danger hover:bg-danger hover:text-white text-xs font-bold transition-colors disabled:opacity-40"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right col: Access Code Generator */}
            <div className="studio-card p-4 sm:p-6 space-y-5 min-w-0">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-accent" />
                  Access Codes (CR / Promo)
                </h3>
                <p className="text-xs text-text-muted">
                  Generate single-use or batch codes to unlock Student Passes instantly.
                </p>
              </div>

              <form onSubmit={handleCreateAccessCode} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">
                    Custom Code (optional)
                  </label>
                  <input
                    type="text"
                    value={newCodeInput}
                    onChange={(e) => setNewCodeInput(e.target.value.toUpperCase())}
                    placeholder="Leave blank for random code"
                    className="w-full px-3 py-2 rounded-xl bg-bg-dark border border-border text-xs font-mono uppercase text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1">
                      Plan
                    </label>
                    <select
                      value={newCodePlan}
                      onChange={(e) => setNewCodePlan(e.target.value as "SEMESTER" | "LIFETIME")}
                      className="w-full px-3 py-2 rounded-xl bg-bg-dark border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
                    >
                      <option value="SEMESTER">Semester Pass</option>
                      <option value="LIFETIME">Lifetime</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1">
                      Max Uses
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={newCodeMaxUses}
                      onChange={(e) => setNewCodeMaxUses(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 rounded-xl bg-bg-dark border border-border text-xs text-text-primary focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    value={newCodeNote}
                    onChange={(e) => setNewCodeNote(e.target.value)}
                    placeholder="e.g. CSE Batch 52 CR"
                    className="w-full px-3 py-2 rounded-xl bg-bg-dark border border-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isCreatingCode}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-50"
                >
                  {isCreatingCode ? "Creating..." : "Generate Access Code"}
                </button>
              </form>

              <div className="space-y-2 pt-3 border-t border-border max-h-72 overflow-y-auto">
                {accessCodes.length === 0 ? (
                  <p className="text-xs text-text-muted text-center py-3">No access codes yet.</p>
                ) : (
                  accessCodes.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-xl bg-bg-dark/60 border border-border/70 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-text-primary truncate">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            aria-label={`Copy ${c.code}`}
                            onClick={() => {
                              navigator.clipboard?.writeText(c.code).catch(() => {});
                              setCopiedCodeId(c.id);
                              window.setTimeout(() => setCopiedCodeId(null), 1500);
                            }}
                            className="p-1 rounded hover:bg-bg-card text-text-muted hover:text-accent"
                          >
                            {copiedCodeId === c.id ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                        <p className="text-[10px] text-text-muted">
                          {c.planCode} · {c.usedCount}/{c.maxUses} used
                          {c.note ? ` · ${c.note}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleAccessCode(c.id, !c.isActive)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border ${
                            c.isActive
                              ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "border-border bg-bg-card text-text-muted"
                          }`}
                        >
                          {c.isActive ? "Active" : "Paused"}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${c.code}`}
                          onClick={async () => {
                            if (!window.confirm(`Delete access code ${c.code}?`)) return;
                            const res = await deleteAccessCode(c.id);
                            if (res.success) {
                              toast.success(`Deleted ${c.code}.`);
                              await refreshPayments();
                            } else {
                              toast.error(res.error || "Failed to delete code");
                            }
                          }}
                          className="p-1 rounded-lg border border-red-500/20 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* TAB 5: BUS FLEET MANAGEMENT */}
      {activeTab === "bus" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 lg:grid-cols-2 gap-6"
        >
          <div className="studio-card p-4 sm:p-6 space-y-4 min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
              <Bus className="w-5 h-5 text-accent flex-shrink-0" />
              <span>Broadcast Student Bus Delay / Transit Alert</span>
            </h2>
            <p className="text-xs text-text-muted">
              Publishes an urgent transit notice across Campus Announcements.
            </p>

            {busAlertSent && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Bus route alert broadcasted live!
              </div>
            )}

            <form onSubmit={handleSendBusAlert} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Select Bus Route
                </label>
                <select
                  value={busRoute}
                  onChange={(e) => setBusRoute(e.target.value)}
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                >
                  {SEU_BUS_SCHEDULES.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Delay / Update Message
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Bus is passing Farmgate, running ~10 mins late due to rain traffic."
                  value={busAlertMsg}
                  onChange={(e) => setBusAlertMsg(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <button
                type="submit"
                disabled={isSendingBusAlert}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {isSendingBusAlert ? "Broadcasting..." : "Broadcast Route Alert"}
              </button>
            </form>
          </div>

          <div className="studio-card p-4 sm:p-6 space-y-4 min-w-0">
            <h3 className="font-semibold text-text-primary text-sm">
              Live Active Driver Sessions ({activeFleet.length})
            </h3>
            {activeFleet.length === 0 ? (
              <p className="text-xs text-text-muted py-6 text-center">
                No active driver GPS sessions at the moment.
              </p>
            ) : (
              <div className="space-y-3">
                {activeFleet.map((b) => (
                  <div
                    key={b.sessionId}
                    className="p-3.5 rounded-xl bg-bg-dark/60 border border-border/70 flex flex-col sm:flex-row lg:flex-col xl:flex-row sm:items-center lg:items-start xl:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-text-primary break-words">
                        {b.routeName}
                      </h4>
                      <p className="text-xs text-text-muted">
                        Started {b.startedAt} • Last GPS: {b.lastPing}
                      </p>
                    </div>
                    <button
                      disabled={busyBusIds.has(b.sessionId)}
                      onClick={() => handleForceStopBus(b.sessionId)}
                      className="self-start sm:self-auto lg:self-start xl:self-auto px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-danger/15 hover:bg-danger text-danger hover:text-white text-xs font-semibold border border-danger/30 transition-colors flex-shrink-0 disabled:opacity-40 whitespace-nowrap"
                    >
                      {busyBusIds.has(b.sessionId) ? "Stopping..." : "End Session"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}
      {inspectedUserId && (
        <UserInspectorDrawer
          userId={inspectedUserId}
          isSelf={inspectedUserId === currentAdminId}
          onClose={handleCloseInspector}
          onUpdated={() => {
            void getAdminUsers({
              pageSize: 200,
              search: userSearch.trim() || undefined,
              departmentCode: selectedDept !== "ALL" ? selectedDept : undefined,
            }).then((res) => {
              if (res.success && res.data) {
                setUsers(res.data as StudentUser[]);
                if (typeof res.totalMatched === "number") setTotalMatchedUsers(res.totalMatched);
              }
            });
          }}
        />
      )}
    </div>
  );
}

"use client";

import { useState, useEffect } from "react";
import { getAdminUsers, getModerationQueue, getAdminStats } from "./actions";
import { motion } from "framer-motion";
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
  
} from "lucide-react";

interface ModerationItem {
  id: string;
  type: "review" | "post" | "resource";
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
  role: "STUDENT" | "MODERATOR" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED" | "BANNED";
  joinedDate: string;
}

const INITIAL_MODERATION: ModerationItem[] = [
  {
    id: "mod-1",
    type: "review",
    title: "Faculty Review on Dr. Tanvir Ahmed (CSE)",
    author: "Anonymous Student",
    authorId: "user_8923",
    flagReason: "Contains potentially overly aggressive language",
    date: "10 mins ago",
    content:
      "Gives tough midterms and doesn't explain the grading rubric properly. Very strict with attendance even if the student bus was late.",
    status: "pending",
  },
  {
    id: "mod-2",
    type: "post",
    title: "Forum: Midterm Question Paper Leak Claim",
    author: "CSE_2022_Batch",
    authorId: "user_4512",
    flagReason: "Academic Integrity policy violation / unverified rumors",
    date: "45 mins ago",
    content:
      "Anyone have the algorithm midterm question before tomorrow morning? Willing to pay via bKash.",
    status: "pending",
  },
  {
    id: "mod-3",
    type: "resource",
    title: "Resource: Microprocessor 8086 Lab Solutions Complete.pdf",
    author: "Sabbir Hossain",
    authorId: "user_3301",
    flagReason: "Requires copyright & syllabus verification",
    date: "2 hours ago",
    content: "Handwritten lab experiments with assembly code and simulation outputs.",
    status: "pending",
  },
];

const INITIAL_USERS: StudentUser[] = [
  {
    id: "1",
    studentId: "2021000000045",
    name: "Tanvir Hasan",
    department: "CSE",
    batch: "52nd",
    role: "STUDENT",
    status: "ACTIVE",
    joinedDate: "Jan 12, 2024",
  },
  {
    id: "2",
    studentId: "2020200000012",
    name: "Nusrat Jahan",
    department: "BBA",
    batch: "49th",
    role: "MODERATOR",
    status: "ACTIVE",
    joinedDate: "Feb 03, 2024",
  },
  {
    id: "3",
    studentId: "2022100000089",
    name: "Rifat Chowdhury",
    department: "EEE",
    batch: "55th",
    role: "STUDENT",
    status: "SUSPENDED",
    joinedDate: "Mar 19, 2024",
  },
  {
    id: "4",
    studentId: "2019300000001",
    name: "Arman Sheikh",
    department: "CSE",
    batch: "48th",
    role: "ADMIN",
    status: "ACTIVE",
    joinedDate: "Nov 15, 2023",
  },
  {
    id: "5",
    studentId: "2023100000104",
    name: "Sadia Sultana",
    department: "Pharmacy",
    batch: "58th",
    role: "STUDENT",
    status: "ACTIVE",
    joinedDate: "May 22, 2024",
  },
];

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<"overview" | "moderation" | "users" | "announcements" | "bus">(
    "overview"
  );
  const [moderationItems, setModerationItems] = useState<ModerationItem[]>([]);
  const [users, setUsers] = useState<StudentUser[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [isLoading, setIsLoading] = useState(true);
  
  // Real stats state
  const [stats, setStats] = useState({ totalUsers: 0, activePosts: 0, pendingReviews: 0 });

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      const [usersRes, modRes, statsRes] = await Promise.all([
        getAdminUsers(),
        getModerationQueue(),
        getAdminStats(),
      ]);
      
      if (usersRes.success && usersRes.data) setUsers(usersRes.data as StudentUser[]);
      if (modRes.success && modRes.data) setModerationItems(modRes.data as ModerationItem[]);
      if (statsRes.success && statsRes.data) setStats(statsRes.data);
      
      setIsLoading(false);
    }
    loadData();
  }, []);

  // Announcement form state
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementContent, setAnnouncementContent] = useState("");
  const [announcementType, setAnnouncementType] = useState<"GENERAL" | "EVENT" | "URGENT">("GENERAL");
  const [announcementsList, setAnnouncementsList] = useState([
    {
      id: "ann-1",
      title: "Spring 2025 Midterm Examination Schedule Published",
      type: "URGENT",
      date: "Yesterday",
      target: "All Departments",
    },
    {
      id: "ann-2",
      title: "SEU Tech Fest 2025 Registration Open for Hackathon",
      type: "EVENT",
      date: "3 days ago",
      target: "CSE & EEE",
    },
  ]);
  const [announcementSuccess, setAnnouncementSuccess] = useState(false);

  // Bus alert state
  const [busRoute, setBusRoute] = useState("Route 1 (Uttara)");
  const [busAlertMsg, setBusAlertMsg] = useState("");
  const [busAlertSent, setBusAlertSent] = useState(false);

  const handleModerationAction = (id: string, action: "approved" | "rejected") => {
    setModerationItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: action } : item))
    );
  };

  const handleToggleUserStatus = (id: string) => {
    setUsers((prev) =>
      prev.map((user) => {
        if (user.id !== id) return user;
        const nextStatus =
          user.status === "ACTIVE"
            ? "SUSPENDED"
            : user.status === "SUSPENDED"
            ? "BANNED"
            : "ACTIVE";
        return { ...user, status: nextStatus };
      })
    );
  };

  const handleCreateAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementTitle.trim() || !announcementContent.trim()) return;

    setAnnouncementsList((prev) => [
      {
        id: Date.now().toString(),
        title: announcementTitle,
        type: announcementType,
        date: "Just now",
        target: "All Departments",
      },
      ...prev,
    ]);

    setAnnouncementTitle("");
    setAnnouncementContent("");
    setAnnouncementSuccess(true);
    setTimeout(() => setAnnouncementSuccess(false), 3000);
  };

  const handleSendBusAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!busAlertMsg.trim()) return;
    setBusAlertSent(true);
    setBusAlertMsg("");
    setTimeout(() => setBusAlertSent(false), 3000);
  };

  const filteredUsers = users.filter((u) => {
    const matchSearch =
      u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.studentId.includes(userSearch);
    const matchDept = selectedDept === "ALL" || u.department === selectedDept;
    return matchSearch && matchDept;
  });

  const pendingCount = moderationItems.filter((i) => i.status === "pending").length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-primary/30 via-bg-card to-accent/10 border border-primary/30 backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2 text-accent text-sm font-semibold mb-1">
            <ShieldAlert className="w-5 h-5 text-accent" />
            <span>SEU System Administration</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-text-primary">
            Admin Management Console
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Supervise campus life, moderate reviews and forum posts, broadcast urgent university notices.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start md:self-auto bg-bg-card/80 px-4 py-2 rounded-xl border border-border">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-medium text-text-secondary">System Online • v1.0.4</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-border">
        {[
          { id: "overview", label: "Overview", icon: BarChart3 },
          {
            id: "moderation",
            label: "Moderation Queue",
            icon: AlertTriangle,
            badge: pendingCount > 0 ? pendingCount : null,
          },
          { id: "users", label: "User Management", icon: Users },
          { id: "announcements", label: "Announcements", icon: Megaphone },
          { id: "bus", label: "Bus Fleet Alerts", icon: Bus },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() =>
              setActiveTab(tab.id as "overview" | "moderation" | "users" | "announcements" | "bus")
            }
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? "bg-primary text-accent border border-primary-light shadow-lg shadow-primary/20"
                : "text-text-secondary hover:bg-bg-card hover:text-text-primary"
            }`}
          >
            <tab.icon className="w-4 h-4" />
            <span>{tab.label}</span>
            {tab.badge && (
              <span className="ml-1 px-2 py-0.5 text-xs font-bold bg-danger text-white rounded-full">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Stat Cards */}
          {isLoading ? (
            <div className="text-center py-10 text-text-muted animate-pulse">Loading overview data...</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card p-5 space-y-2">
                <div className="flex items-center justify-between text-text-muted">
                  <span className="text-xs font-medium uppercase tracking-wider">Total Users</span>
                  <Users className="w-4 h-4 text-blue-400" />
                </div>
                <div className="text-3xl font-bold text-text-primary">{stats.totalUsers}</div>
              </div>

              <div className="glass-card p-5 space-y-2">
                <div className="flex items-center justify-between text-text-muted">
                  <span className="text-xs font-medium uppercase tracking-wider">Active Forum Posts</span>
                  <CheckCircle2 className="w-4 h-4 text-purple-400" />
                </div>
                <div className="text-3xl font-bold text-text-primary">{stats.activePosts}</div>
              </div>

              <div className="glass-card p-5 space-y-2">
                <div className="flex items-center justify-between text-text-muted">
                  <span className="text-xs font-medium uppercase tracking-wider">Pending Moderation</span>
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-3xl font-bold text-text-primary">{stats.pendingReviews}</div>
              </div>

              <div className="glass-card p-5 space-y-2">
                <div className="flex items-center justify-between text-text-muted">
                  <span className="text-xs font-medium uppercase tracking-wider">Active Drivers</span>
                  <Bus className="w-4 h-4 text-green-400" />
                </div>
                <div className="text-3xl font-bold text-text-primary">0</div>
              </div>
            </div>
          )}

          {/* Activity Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Urgent Moderation Snapshot */}
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-text-primary flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  Immediate Action Items
                </h3>
                <button
                  onClick={() => setActiveTab("moderation")}
                  className="text-xs text-accent hover:underline"
                >
                  View All ({pendingCount})
                </button>
              </div>

              <div className="space-y-3">
                {moderationItems
                  .filter((i) => i.status === "pending")
                  .slice(0, 3)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-bg-card-hover/50 border border-border/70 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <span className="inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-amber-500/20 text-amber-300">
                          {item.type}
                        </span>
                        <h4 className="text-sm font-medium text-text-primary">{item.title}</h4>
                        <p className="text-xs text-text-muted line-clamp-1">{item.content}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleModerationAction(item.id, "approved")}
                          title="Approve"
                          className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-all"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleModerationAction(item.id, "rejected")}
                          title="Reject"
                          className="p-1.5 rounded-lg bg-danger/20 text-danger hover:bg-danger/30 transition-all"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Department Activity Distribution */}
            <div className="glass-card p-6 space-y-4">
              <h3 className="font-semibold text-text-primary flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-accent" />
                Department Activity Share
              </h3>

              <div className="space-y-3">
                {[
                  { name: "Computer Science & Engineering (CSE)", percent: 54, color: "bg-blue-500" },
                  { name: "Business Administration (BBA)", percent: 22, color: "bg-amber-500" },
                  { name: "Electrical & Electronic (EEE)", percent: 12, color: "bg-emerald-500" },
                  { name: "Pharmacy & Law", percent: 12, color: "bg-purple-500" },
                ].map((d) => (
                  <div key={d.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-text-secondary">{d.name}</span>
                      <span className="font-bold text-text-primary">{d.percent}%</span>
                    </div>
                    <div className="h-2 w-full bg-bg-dark rounded-full overflow-hidden">
                      <div
                        className={`h-full ${d.color} rounded-full transition-all duration-500`}
                        style={{ width: `${d.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* TAB 2: MODERATION QUEUE */}
      {activeTab === "moderation" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-text-primary">
              Content Moderation Queue ({moderationItems.length})
            </h2>
            <div className="text-xs text-text-muted">
              Auto-scanned by toxicity & integrity filter
            </div>
          </div>

          <div className="space-y-3">
            {moderationItems.map((item) => (
              <div
                key={item.id}
                className="glass-card p-5 space-y-3 border border-border/80"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/50 pb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider rounded-full ${
                        item.type === "review"
                          ? "bg-purple-500/20 text-purple-300"
                          : item.type === "post"
                          ? "bg-blue-500/20 text-blue-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {item.type}
                    </span>
                    <h3 className="font-semibold text-text-primary text-base">{item.title}</h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-xs font-medium rounded ${
                        item.status === "pending"
                          ? "bg-amber-500/20 text-amber-300"
                          : item.status === "approved"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-danger/20 text-danger"
                      }`}
                    >
                      Status: {item.status.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="bg-bg-dark/50 p-3 rounded-xl border border-border/40 text-sm text-text-secondary leading-relaxed">
                  &ldquo;{item.content}&rdquo;
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-text-muted">
                  <div className="flex items-center gap-3">
                    <span>
                      Author: <strong className="text-text-primary">{item.author}</strong> ({item.authorId})
                    </span>
                    <span>•</span>
                    <span className="text-amber-400">Flag: {item.flagReason}</span>
                    <span>•</span>
                    <span>{item.date}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleModerationAction(item.id, "approved")}
                      disabled={item.status === "approved"}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1.5 transition-all disabled:opacity-40"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Keep
                    </button>
                    <button
                      onClick={() => handleModerationAction(item.id, "rejected")}
                      disabled={item.status === "rejected"}
                      className="px-3 py-1.5 rounded-lg bg-danger/80 hover:bg-danger text-white font-medium flex items-center gap-1.5 transition-all disabled:opacity-40"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Remove Content
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* TAB 3: USER MANAGEMENT */}
      {activeTab === "users" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {/* Search and Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Search student by Name or Student ID..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
              />
            </div>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="px-4 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="ALL">All Departments</option>
              <option value="CSE">CSE</option>
              <option value="EEE">EEE</option>
              <option value="BBA">BBA</option>
              <option value="Pharmacy">Pharmacy</option>
            </select>
          </div>

          {/* User Table */}
          <div className="glass-card overflow-hidden border border-border">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-bg-dark/60 text-text-muted border-b border-border text-xs uppercase tracking-wider">
                  <tr>
                    <th className="p-4">Student</th>
                    <th className="p-4">Student ID</th>
                    <th className="p-4">Dept / Batch</th>
                    <th className="p-4">Role</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-bg-card-hover/40 transition-colors">
                      <td className="p-4 font-medium text-text-primary flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-white">
                          {user.name[0]}
                        </div>
                        <div>
                          <div>{user.name}</div>
                          <div className="text-xs text-text-muted">Joined {user.joinedDate}</div>
                        </div>
                      </td>
                      <td className="p-4 font-mono text-xs text-accent">{user.studentId}</td>
                      <td className="p-4 text-text-secondary">
                        {user.department} • {user.batch}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold ${
                            user.role === "ADMIN"
                              ? "bg-accent/20 text-accent"
                              : user.role === "MODERATOR"
                              ? "bg-blue-500/20 text-blue-300"
                              : "bg-slate-700/50 text-slate-300"
                          }`}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold ${
                            user.status === "ACTIVE"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : user.status === "SUSPENDED"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-danger/20 text-danger"
                          }`}
                        >
                          {user.status}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => handleToggleUserStatus(user.id)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium border border-border hover:bg-bg-card text-text-secondary hover:text-text-primary transition-all"
                        >
                          Toggle Status
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}

      {/* TAB 4: CAMPUS ANNOUNCEMENTS */}
      {activeTab === "announcements" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 lg:grid-cols-3 gap-6"
        >
          {/* Create Form */}
          <div className="lg:col-span-2 glass-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-accent" />
              Publish Campus-Wide Announcement
            </h2>
            <p className="text-xs text-text-muted">
              Broadcasts immediate alerts across student dashboards with push notifications.
            </p>

            {announcementSuccess && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Announcement broadcasted successfully to all students!
              </div>
            )}

            <form onSubmit={handleCreateAnnouncement} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Title / Subject
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Final Term Exam Routine Spring 2025"
                  value={announcementTitle}
                  onChange={(e) => setAnnouncementTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Priority / Tag
                </label>
                <div className="flex gap-3">
                  {(["GENERAL", "EVENT", "URGENT"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setAnnouncementType(type)}
                      className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        announcementType === type
                          ? type === "URGENT"
                            ? "bg-danger/20 border-danger text-danger"
                            : type === "EVENT"
                            ? "bg-purple-500/20 border-purple-500 text-purple-300"
                            : "bg-accent/20 border-accent text-accent"
                          : "border-border text-text-muted hover:bg-bg-card"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Details & Instructions
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Provide all relevant dates, room locations, or links for students..."
                  value={announcementContent}
                  onChange={(e) => setAnnouncementContent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-gradient-to-r from-primary to-accent hover:opacity-90 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg transition-all"
              >
                <Send className="w-4 h-4" />
                Publish & Trigger Web Push Alert
              </button>
            </form>
          </div>

          {/* Published History */}
          <div className="glass-card p-6 space-y-4">
            <h3 className="font-semibold text-text-primary text-sm">Recent Announcements</h3>
            <div className="space-y-3">
              {announcementsList.map((ann) => (
                <div
                  key={ann.id}
                  className="p-3 rounded-xl bg-bg-dark/50 border border-border/70 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        ann.type === "URGENT"
                          ? "bg-danger/20 text-danger"
                          : "bg-blue-500/20 text-blue-300"
                      }`}
                    >
                      {ann.type}
                    </span>
                    <span className="text-[10px] text-text-muted">{ann.date}</span>
                  </div>
                  <h4 className="text-xs font-semibold text-text-primary">{ann.title}</h4>
                  <div className="text-[10px] text-text-muted">{ann.target}</div>
                </div>
              ))}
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
          <div className="glass-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
              <Bus className="w-5 h-5 text-accent" />
              Broadcast Student Bus Delay / Transit Alert
            </h2>
            <p className="text-xs text-text-muted">
              Sends an instant live banner update on the Bus Tracker page and student dashboard.
            </p>

            {busAlertSent && (
              <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-sm flex items-center gap-2">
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary focus:outline-none focus:border-accent"
                >
                  <option>Route 1 (Uttara ➔ Mohakhali ➔ SEU)</option>
                  <option>Route 2 (Mirpur 10 ➔ Farmgate ➔ SEU)</option>
                  <option>Route 3 (Jatrabari ➔ Moghbazar ➔ SEU)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Delay / Update Message
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Bus is currently passing Airport Road, running 10 mins late due to rain traffic."
                  value={busAlertMsg}
                  onChange={(e) => setBusAlertMsg(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg-card border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-bg-dark font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all"
              >
                <Send className="w-4 h-4" />
                Broadcast Route Alert
              </button>
            </form>
          </div>

          <div className="glass-card p-6 space-y-4">
            <h3 className="font-semibold text-text-primary text-sm">Active Fleet Status</h3>
            <div className="space-y-3">
              {[
                { name: "Bus 1 (Uttara)", driver: "Rafiqul Islam", status: "On Route", time: "Arriving 8:15 AM" },
                { name: "Bus 2 (Mirpur)", driver: "Abul Kalam", status: "Departed Mirpur 10", time: "Arriving 8:20 AM" },
                { name: "Bus 3 (Jatrabari)", driver: "Md. Harun", status: "Approaching Malibagh", time: "Arriving 8:30 AM" },
              ].map((b) => (
                <div key={b.name} className="p-3.5 rounded-xl bg-bg-dark/60 border border-border/70 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-text-primary">{b.name}</h4>
                    <p className="text-xs text-text-muted">Driver: {b.driver} • {b.status}</p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-accent">{b.time}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}

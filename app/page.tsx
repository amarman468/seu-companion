"use client";

import { motion } from "framer-motion";
import {
  BookOpen,
  Calculator,
  MessageSquare,
  Bot,
  
  Bus,
  Star,
  ArrowRight,
  GraduationCap,
  Clock,
  Users,
  Shield,
  Sparkles,
  ChevronDown,
} from "lucide-react";
import Link from "next/link";

const features = [
  {
    icon: Clock,
    title: "Class Routine + Alarm",
    description:
      "Color-coded weekly schedule with smart alarms. Never miss a class again with browser push notifications.",
    color: "#3b82f6",
  },
  {
    icon: Calculator,
    title: "CGPA Calculator",
    description:
      'Built-in SEU grading scale. Calculate GPA, CGPA, and simulate future grades with "What-If" mode.',
    color: "#22c55e",
  },
  {
    icon: Bot,
    title: "AI Study Assistant",
    description:
      "Powered by Gemini AI. Summarize notes, generate flashcards, create quizzes, and get instant help.",
    color: "#8b5cf6",
  },
  {
    icon: MessageSquare,
    title: "Community Forum",
    description:
      "Department-specific discussions. Share resources, ask questions, and connect with fellow students.",
    color: "#f59e0b",
  },
  {
    icon: Star,
    title: "Faculty Reviews",
    description:
      "Anonymous teacher ratings on teaching quality, grading fairness, and helpfulness.",
    color: "#ec4899",
  },
  {
    icon: Bus,
    title: "Bus Tracker",
    description:
      "Crowdsourced real-time bus updates. Know exactly when the shuttle is coming.",
    color: "#06b6d4",
  },
];

const stats = [
  { value: "11+", label: "Departments" },
  { value: "24/7", label: "AI Assistant" },
  { value: "100%", label: "Free" },
  { value: "∞", label: "Resources" },
];

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.5, ease: "easeOut" as const },
  }),
};

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.2 },
  },
};

export default function LandingPage() {
  return (
    <div className="relative overflow-hidden">
      {/* Background gradient orbs */}
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-[40%] -left-[20%] w-[600px] h-[600px] rounded-full bg-primary/10 blur-[128px]" />
        <div className="absolute -bottom-[20%] -right-[20%] w-[500px] h-[500px] rounded-full bg-accent/8 blur-[128px]" />
        <div className="absolute top-[40%] left-[50%] w-[400px] h-[400px] rounded-full bg-primary-light/5 blur-[100px]" />
      </div>

      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 glass pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-primary-light to-accent flex items-center justify-center flex-shrink-0">
                <GraduationCap className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-white" />
              </div>
              <span className="text-base sm:text-lg font-bold text-text-primary truncate">
                SEU <span className="gradient-text">Companion</span>
              </span>
            </div>
            <div className="hidden md:flex items-center gap-6">
              <a
                href="#features"
                className="text-sm text-text-secondary hover:text-text-primary transition-colors"
              >
                Features
              </a>
              <a
                href="#about"
                className="text-sm text-text-secondary hover:text-text-primary transition-colors"
              >
                About
              </a>
              <Link
                href="/login"
                className="text-sm text-text-secondary hover:text-text-primary transition-colors"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-primary-light to-primary text-sm font-medium text-white hover:shadow-lg hover:shadow-primary/25 transition-all duration-300 hover:-translate-y-0.5"
              >
                Get Started
              </Link>
            </div>
            {/* Mobile actions: both Login and Get Started accessible in 1 tap */}
            <div className="flex md:hidden items-center gap-2 flex-shrink-0">
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-primary-light to-primary text-xs sm:text-sm font-medium text-white"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-dvh flex items-center justify-center pt-16 pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={staggerContainer}
            className="text-center max-w-4xl mx-auto"
          >
            {/* Badge */}
            <motion.div variants={fadeIn} custom={0} className="mb-5 sm:mb-6">
              <span className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-full glass text-xs sm:text-sm text-text-secondary">
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-accent flex-shrink-0" />
                Built for Southeast University Students
              </span>
            </motion.div>

            {/* Heading */}
            <motion.h1
              variants={fadeIn}
              custom={1}
              className="text-3xl sm:text-5xl lg:text-7xl font-bold leading-tight tracking-tight"
            >
              Your All-in-One{" "}
              <span className="gradient-text">Student Hub</span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              variants={fadeIn}
              custom={2}
              className="mt-4 sm:mt-6 text-base sm:text-xl text-text-secondary max-w-2xl mx-auto leading-relaxed"
            >
              Class routines with smart alarms, CGPA calculator, AI study
              assistant, faculty reviews, and a community forum — everything you
              need, completely free.
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              variants={fadeIn}
              custom={3}
              className="mt-8 sm:mt-10 flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center"
            >
              <Link
                href="/register"
                className="group inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3.5 rounded-2xl bg-gradient-to-r from-accent to-accent-glow text-bg-dark font-semibold text-sm sm:text-base hover:shadow-xl hover:shadow-accent/25 transition-all duration-300 hover:-translate-y-0.5"
              >
                Get Started — It&apos;s Free
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3.5 rounded-2xl glass text-text-primary font-medium text-sm sm:text-base hover:border-border-hover transition-all duration-300"
              >
                Explore Features
                <ChevronDown className="w-4 h-4" />
              </a>
            </motion.div>

            {/* Stats */}
            <motion.div
              variants={fadeIn}
              custom={4}
              className="mt-12 sm:mt-16 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 max-w-2xl mx-auto"
            >
              {stats.map((stat) => (
                <div key={stat.label} className="text-center p-2">
                  <div className="text-2xl sm:text-3xl font-bold gradient-text">
                    {stat.value}
                  </div>
                  <div className="text-xs sm:text-sm text-text-muted mt-1">
                    {stat.label}
                  </div>
                </div>
              ))}
            </motion.div>
          </motion.div>
        </div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5 }}
          className="hidden sm:block absolute bottom-6 left-1/2 -translate-x-1/2"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <ChevronDown className="w-6 h-6 text-text-muted" />
          </motion.div>
        </motion.div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-100px" }}
            variants={staggerContainer}
            className="text-center mb-16"
          >
            <motion.h2
              variants={fadeIn}
              custom={0}
              className="text-3xl sm:text-4xl font-bold"
            >
              Everything You Need,{" "}
              <span className="gradient-text">One Platform</span>
            </motion.h2>
            <motion.p
              variants={fadeIn}
              custom={1}
              className="mt-4 text-text-secondary max-w-2xl mx-auto"
            >
              Built specifically for SEU students. No more juggling between
              apps, spreadsheets, and WhatsApp groups.
            </motion.p>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-50px" }}
            variants={staggerContainer}
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                variants={fadeIn}
                custom={i}
                className="glass-card p-6 group"
              >
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110"
                  style={{ backgroundColor: `${feature.color}15` }}
                >
                  <feature.icon
                    className="w-6 h-6"
                    style={{ color: feature.color }}
                  />
                </div>
                <h3 className="text-lg font-semibold text-text-primary mb-2">
                  {feature.title}
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  {feature.description}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* How It Works */}
      <section id="about" className="py-24 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-100px" }}
            variants={staggerContainer}
            className="text-center mb-16"
          >
            <motion.h2
              variants={fadeIn}
              custom={0}
              className="text-3xl sm:text-4xl font-bold"
            >
              How It <span className="gradient-text">Works</span>
            </motion.h2>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={staggerContainer}
            className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto"
          >
            {[
              {
                step: "01",
                icon: Users,
                title: "Create Account",
                desc: "Sign up with your email or Google account. Select your department and batch.",
              },
              {
                step: "02",
                icon: BookOpen,
                title: "Set Up Your Routine",
                desc: "Add your classes, enable alarms, and import your courses for CGPA tracking.",
              },
              {
                step: "03",
                icon: Shield,
                title: "Learn & Connect",
                desc: "Chat with AI, join discussions, review faculty, and share resources with peers.",
              },
            ].map((item, i) => (
              <motion.div
                key={item.step}
                variants={fadeIn}
                custom={i}
                className="text-center"
              >
                <div className="relative inline-block mb-4">
                  <div className="w-16 h-16 rounded-2xl glass flex items-center justify-center mx-auto">
                    <item.icon className="w-7 h-7 text-accent" />
                  </div>
                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-accent text-bg-dark text-xs font-bold flex items-center justify-center">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary">{item.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 relative">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={staggerContainer}
            className="glass-card p-8 sm:p-12 text-center relative overflow-hidden"
          >
            {/* Background decoration */}
            <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent" />

            <motion.div variants={fadeIn} custom={0} className="relative">
              <GraduationCap className="w-12 h-12 text-accent mx-auto mb-4" />
              <h2 className="text-2xl sm:text-3xl font-bold mb-4">
                Ready to Level Up Your{" "}
                <span className="gradient-text">Academic Life</span>?
              </h2>
              <p className="text-text-secondary max-w-xl mx-auto mb-8">
                Join your fellow SEU students and get access to all features
                completely free. No credit card, no hidden fees.
              </p>
              <Link
                href="/register"
                className="group inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-gradient-to-r from-accent to-accent-glow text-bg-dark font-semibold hover:shadow-xl hover:shadow-accent/25 transition-all duration-300 hover:-translate-y-0.5"
              >
                Create Free Account
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 pb-safe border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary-light to-accent flex items-center justify-center">
                <GraduationCap className="w-4 h-4 text-white" />
              </div>
              <span className="text-sm font-semibold">
                SEU <span className="gradient-text">Companion</span>
              </span>
            </div>
            <p className="text-xs text-text-muted" suppressHydrationWarning>
              © {new Date().getFullYear()} SEU Companion. Made with ❤️ for
              Southeast University students.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

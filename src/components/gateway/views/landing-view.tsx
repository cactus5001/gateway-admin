"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useInView, useScroll, useTransform } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building,
  Check,
  Code,
  Key,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AnimatedNumber } from "@/components/gateway/animated-number";
import { LogicPayImageLogo, LogicPayMark } from "@/components/gateway/logo";
import { useAppStore } from "@/lib/stores/app-store";
import { cn } from "@/lib/utils";

/* ============================================================
 * Helpers
 * ============================================================ */

function formatBDT(n: number): string {
  return (
    "৳ " +
    n.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

/** Reveal-on-scroll wrapper — uses framer-motion's useInView hook. */
function RevealOnScroll({
  children,
  delay = 0,
  className,
  as = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const MotionTag = motion[as] as typeof motion.div;

  return (
    <MotionTag
      ref={ref as never}
      initial={{ opacity: 0, y: 20 }}
      animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </MotionTag>
  );
}

/* ============================================================
 * 2026 Visual Primitives
 * ============================================================ */

/** Animated B&W gradient background — conic gradient that slowly rotates. */
function AnimatedGradientBG() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Base near-black */}
      <div className="absolute inset-0 bg-[#060606]" />
      {/* Large rotating conic gradient — very subtle white */}
      <div
        className="lp-animated-gradient absolute -left-1/4 -top-1/4 h-[150vh] w-[150vh] rounded-full opacity-40"
        style={{ filter: "blur(80px)" }}
      />
      {/* Breathing radial — center */}
      <div
        className="lp-breathe absolute left-1/2 top-1/2 h-[80vh] w-[80vh] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(255,255,255,0.04) 0%, transparent 70%)",
        }}
      />
      {/* Drifting blob — bottom left */}
      <div
        className="lp-drift absolute -bottom-20 -left-20 h-[60vh] w-[60vh] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(255,255,255,0.03) 0%, transparent 60%)",
          animationDelay: "2s",
        }}
      />
      {/* Drifting blob — top right */}
      <div
        className="lp-drift absolute -right-20 -top-20 h-[50vh] w-[50vh] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(255,255,255,0.025) 0%, transparent 60%)",
          animationDelay: "4s",
        }}
      />
      {/* Subtle noise overlay */}
      <div className="lp-noise absolute inset-0 opacity-[0.015]" />
      {/* Faint grid */}
      <div
        className="absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage:
            "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
    </div>
  );
}

/** Glitch text — hovers trigger a subtle RGB-split glitch. */
function GlitchText({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <span
      className={cn("lp-glitch relative inline-block", className)}
      data-text={children}
    >
      {children}
    </span>
  );
}

/** Curvy SVG underline — animated draw on scroll-into-view. */
function CurvyUnderline({
  className,
  color = "rgba(255,255,255,0.3)",
}: {
  className?: string;
  color?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });

  return (
    <svg
      ref={ref}
      className={cn("absolute -bottom-2 left-0 w-full", className)}
      height="12"
      viewBox="0 0 300 12"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden
    >
      <motion.path
        d="M2 8 Q 50 2, 100 7 T 200 6 T 298 5"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={
          inView
            ? { pathLength: 1, opacity: 1 }
            : { pathLength: 0, opacity: 0 }
        }
        transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
      />
    </svg>
  );
}

/* ============================================================
 * ScreenshotFrame — a framed screenshot of an actual internal
 * dashboard page.
 * ============================================================ */

interface ScreenshotFrameProps {
  src: string;
  alt: string;
  url?: string;
  className?: string;
  scale?: number;
}

function ScreenshotFrame({
  src,
  alt,
  url = "app.logicpay.org",
  className,
  scale = 1,
}: ScreenshotFrameProps) {
  return (
    <div
      className={cn("relative mx-auto w-full", className)}
      style={{
        transform: `scale(${scale})`,
        transformOrigin: "top center",
      }}
    >
      <div className="overflow-hidden rounded-xl border border-[#1E1E1E] bg-[#0A0A0A] shadow-2xl shadow-black/50">
        {/* Window chrome */}
        <div className="flex items-center gap-2 border-b border-[#1E1E1E] bg-[#0C0C0C] px-4 py-3">
          <span className="h-3 w-3 rounded-full bg-[#FF5F57]" />
          <span className="h-3 w-3 rounded-full bg-[#FEBC2E]" />
          <span className="h-3 w-3 rounded-full bg-[#28C840]" />
          <div className="ml-4 flex-1">
            <div className="mx-auto max-w-md rounded-md border border-[#1E1E1E] bg-[#080808] px-3 py-1 text-center text-[11px] text-muted-foreground">
              {url}
            </div>
          </div>
        </div>
        {/* Real screenshot body */}
        <img
          src={src}
          alt={alt}
          className="block w-full"
          draggable={false}
        />
      </div>
    </div>
  );
}

/* ============================================================
 * HeroScreenshotStack
 * ============================================================ */

function HeroScreenshotStack() {
  return (
    <div className="relative mx-auto mt-4 w-full max-w-5xl">
      {/* Glow behind stack */}
      <div
        className="lp-breathe pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(255,255,255,0.06) 0%, transparent 70%)",
        }}
        aria-hidden
      />

      {/* Floating secondary screenshot (Transactions) — behind, offset left */}
      <motion.div
        initial={{ opacity: 0, x: -40, rotate: -4 }}
        animate={{ opacity: 1, x: 0, rotate: -4 }}
        transition={{ duration: 0.9, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="absolute -left-4 top-16 z-0 hidden w-[42%] md:block"
      >
        <div className="overflow-hidden rounded-lg border border-[#1E1E1E] bg-[#0A0A0A] shadow-xl shadow-black/60">
          <div className="flex items-center gap-1.5 border-b border-[#1E1E1E] bg-[#0C0C0C] px-3 py-2">
            <span className="h-2 w-2 rounded-full bg-[#FF5F57]" />
            <span className="h-2 w-2 rounded-full bg-[#FEBC2E]" />
            <span className="h-2 w-2 rounded-full bg-[#28C840]" />
          </div>
          <img
            src="/screenshots/03-transactions.png"
            alt="LogicPay Transactions view"
            className="block w-full"
            draggable={false}
          />
        </div>
      </motion.div>

      {/* Primary screenshot (Overview) — front and center */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10"
      >
        <ScreenshotFrame
          src="/screenshots/01-overview.png"
          alt="LogicPay dashboard — Overview with real-time transaction volume, active devices, and success rate"
          url="app.logicpay.org/overview"
        />
      </motion.div>

      {/* Floating tertiary screenshot (Devices) — front, offset right bottom */}
      <motion.div
        initial={{ opacity: 0, x: 40, rotate: 3 }}
        animate={{ opacity: 1, x: 0, rotate: 3 }}
        transition={{ duration: 0.9, delay: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="absolute -right-4 -bottom-8 z-20 hidden w-[36%] lg:block"
      >
        <div className="overflow-hidden rounded-lg border border-[#1E1E1E] bg-[#0A0A0A] shadow-xl shadow-black/60">
          <div className="flex items-center gap-1.5 border-b border-[#1E1E1E] bg-[#0C0C0C] px-3 py-2">
            <span className="h-2 w-2 rounded-full bg-[#FF5F57]" />
            <span className="h-2 w-2 rounded-full bg-[#FEBC2E]" />
            <span className="h-2 w-2 rounded-full bg-[#28C840]" />
          </div>
          <img
            src="/screenshots/04-devices.png"
            alt="LogicPay Devices view"
            className="block w-full"
            draggable={false}
          />
        </div>
      </motion.div>
    </div>
  );
}

/* ============================================================
 * Navbar
 * ============================================================ */

const NAV_LINKS = [
  { label: "Docs", href: "#docs" },
  { label: "Pricing", href: "#pricing" },
  { label: "Changelog", href: "#changelog" },
  { label: "Blog", href: "#blog" },
];

function Navbar() {
  const setView = useAppStore((s) => s.setView);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className="fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300"
      style={{
        borderColor: scrolled ? "#1E1E1E" : "transparent",
        backgroundColor: scrolled ? "rgba(6,6,6,0.85)" : "transparent",
        backdropFilter: scrolled ? "blur(16px)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(16px)" : "none",
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: full logo image */}
        <motion.button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="flex items-center"
          aria-label="LogicPay home"
          whileHover={{ scale: 1.02 }}
          transition={{ duration: 0.2 }}
        >
          <LogicPayImageLogo height={30} />
        </motion.button>

        {/* Center: nav links (desktop only) */}
        <nav className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="relative rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
        </nav>

        {/* Right: auth CTAs */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setView("login")}
            className="text-muted-foreground hover:text-foreground"
          >
            Login
          </Button>
          <Button
            size="sm"
            onClick={() => setView("signup")}
            className="group relative overflow-hidden rounded-md bg-foreground text-background hover:bg-foreground/90"
          >
            <span className="relative z-10 flex items-center gap-1.5">
              Start Free
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Button>
        </div>
      </div>
    </header>
  );
}

/* ============================================================
 * Hero — 2026 edition with glitch + curvy underline
 * ============================================================ */

function Hero() {
  const setView = useAppStore((s) => s.setView);
  const { scrollY } = useScroll();
  const opacity = useTransform(scrollY, [0, 400], [1, 0]);
  const y = useTransform(scrollY, [0, 400], [0, -50]);

  return (
    <section className="relative overflow-hidden px-4 pt-32 pb-24 sm:px-6 lg:px-8 lg:pt-40">
      <motion.div
        style={{ opacity, y }}
        className="mx-auto flex max-w-4xl flex-col items-center text-center"
      >
        {/* Badge pill — with scan line */}
        <RevealOnScroll delay={0}>
          <div className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-[#1E1E1E] bg-[#0C0C0C] px-4 py-1.5 text-xs">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-foreground opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-foreground" />
            </span>
            <span className="text-muted-foreground">Now Live —</span>
            <span className="font-medium text-foreground">bKash &amp; Nagad</span>
            {/* Scan line sweep */}
            <div className="lp-scan-line pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-foreground/10 to-transparent" />
          </div>
        </RevealOnScroll>

        {/* H1 — with glitch on hover + curvy underline */}
        <RevealOnScroll delay={0.08}>
          <h1
            className="mt-6 text-5xl font-extrabold tracking-tight text-foreground md:text-6xl lg:text-7xl"
            style={{ letterSpacing: "-3px", lineHeight: 1.05 }}
          >
            <GlitchText>Automate Your</GlitchText>
            <br />
            <span className="relative inline-block">
              <GlitchText>Mobile Money.</GlitchText>
              <CurvyUnderline />
            </span>
            <br />
            At Scale.
          </h1>
        </RevealOnScroll>

        {/* Subtitle */}
        <RevealOnScroll delay={0.16}>
          <p className="mx-auto mt-8 max-w-2xl text-lg text-muted-foreground">
            Connect your Android device. Sync bKash and Nagad transactions to your
            application in real-time. Zero manual approvals. Built for Bangladeshi
            businesses that move fast.
          </p>
        </RevealOnScroll>

        {/* CTAs */}
        <RevealOnScroll delay={0.24}>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
            <Button
              size="lg"
              onClick={() => setView("signup")}
              className="group w-full rounded-md bg-foreground text-background hover:bg-foreground/90 sm:w-auto"
            >
              Start Building Free
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => setView("documentation")}
              className="w-full rounded-md border-[#1E1E1E] bg-[#0C0C0C] text-foreground hover:bg-[#141414] sm:w-auto"
            >
              <BookOpen className="size-4" />
              View Documentation
            </Button>
          </div>
        </RevealOnScroll>
      </motion.div>

      {/* Real screenshot stack */}
      <RevealOnScroll delay={0.32} className="mt-16">
        <HeroScreenshotStack />
      </RevealOnScroll>
    </section>
  );
}

/* ============================================================
 * Platform Stats Bar
 * ============================================================ */

interface StatItem {
  value: number;
  format: (n: number) => string;
  caption: string;
}

const STATS: StatItem[] = [
  { value: 10, format: (n) => `৳ ${n.toFixed(0)}M+`, caption: "Processed" },
  { value: 99.9, format: (n) => `${n.toFixed(1)}%`, caption: "Uptime" },
  { value: 200, format: (n) => `< ${Math.round(n)}ms`, caption: "Parse Latency" },
  { value: 50, format: (n) => `${Math.round(n)}+`, caption: "Businesses" },
];

function StatsBar() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });

  return (
    <section ref={ref} className="relative border-y border-[#1E1E1E] bg-[#080808]/50">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-y-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        {STATS.map((s, i) => (
          <motion.div
            key={s.caption}
            initial={{ opacity: 0, y: 16 }}
            animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.6, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center"
          >
            <div className="font-mono text-3xl font-semibold tabular-nums text-foreground md:text-4xl">
              {inView ? <AnimatedNumber value={s.value} format={s.format} /> : "0"}
            </div>
            <div className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
              {s.caption}
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/* ============================================================
 * How It Works
 * ============================================================ */

const STEPS = [
  {
    icon: Building,
    n: "01",
    title: "Register Your Business",
    desc: "Create your LogicPay account, verify your business, and generate your first API key in under two minutes.",
  },
  {
    icon: Smartphone,
    n: "02",
    title: "Deploy the Gateway Device",
    desc: "Install the LogicPay APK on any Android phone with the bKash and Nagad apps installed. Pair it with your dashboard.",
  },
  {
    icon: Code,
    n: "03",
    title: "Integrate Your App",
    desc: "Drop our REST API or webhook delivery into your stack. Receive verified transactions in real-time, every time.",
  },
];

function HowItWorks() {
  return (
    <section id="docs" className="relative px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <RevealOnScroll>
          <div className="mx-auto max-w-2xl text-center">
            <h2
              className="relative inline-block text-4xl font-bold tracking-tight text-foreground md:text-5xl"
              style={{ letterSpacing: "-1.5px" }}
            >
              From SMS to API
              <br />
              <span className="relative inline-block">
                in Milliseconds.
                <CurvyUnderline />
              </span>
            </h2>
            <p className="mt-6 text-lg text-muted-foreground">
              Three steps. No manual work. No missed payments.
            </p>
          </div>
        </RevealOnScroll>

        <div className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <RevealOnScroll key={step.n} delay={i * 0.15}>
              <Card className="group relative h-full overflow-hidden border-[#1E1E1E] bg-[#0C0C0C]/80 p-6 backdrop-blur-sm transition-all hover:border-foreground/20 hover:bg-[#141414]">
                {/* Hover glow */}
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-foreground/5 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100" />
                <div className="relative flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#1E1E1E] bg-[#141414]">
                    <step.icon className="size-5 text-foreground" strokeWidth={2} />
                  </div>
                  <span className="font-mono text-2xl font-bold text-[#1E1E1E] transition-colors group-hover:text-foreground/20">
                    {step.n}
                  </span>
                </div>
                <h3 className="relative mt-5 text-lg font-semibold text-foreground">
                  {step.title}
                </h3>
                <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">
                  {step.desc}
                </p>
              </Card>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
 * Feature Grid
 * ============================================================ */

interface Feature {
  icon: typeof Zap;
  title: string;
  desc: string;
}

const FEATURES: Feature[] = [
  {
    icon: Zap,
    title: "Real-Time Capture",
    desc: "SMS parse → webhook delivery in under 200ms. Your backend never waits for a human to confirm a transaction again.",
  },
  {
    icon: ShieldCheck,
    title: "2FA Security",
    desc: "Every device pair requires a one-time 6-digit code delivered via Telegram. Bcrypt cost-12 hashing on every credential.",
  },
  {
    icon: Smartphone,
    title: "Native Android",
    desc: "A purpose-built APK runs as a foreground service on any Android 8+ device — no root, no ADB, no cloud phone required.",
  },
  {
    icon: Key,
    title: "API Keys",
    desc: "Issue scoped, revocable API keys per environment. HMAC-signed requests with replay-attack protection built-in.",
  },
  {
    icon: ShieldAlert,
    title: "Fraud Prevention",
    desc: "Velocity checks, duplicate detection, and amount-anomaly scoring on every transaction — surfaced in the Fraud & Risk tab.",
  },
  {
    icon: Activity,
    title: "Live Analytics",
    desc: "25+ charts across transactions, devices, merchants, and risk. Filter, drill-down, export to CSV or schedule a recurring report.",
  },
];

function FeatureGrid() {
  return (
    <section className="relative border-t border-[#1E1E1E] px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <RevealOnScroll>
          <div className="mx-auto max-w-2xl text-center">
            <h2
              className="relative inline-block text-4xl font-bold tracking-tight text-foreground md:text-5xl"
              style={{ letterSpacing: "-1.5px" }}
            >
              <GlitchText>Everything You Need</GlitchText>
              <br />
              <span className="relative inline-block">
                to Run a Payment Gateway
                <CurvyUnderline />
              </span>
            </h2>
          </div>
        </RevealOnScroll>

        <div className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <RevealOnScroll key={f.title} delay={(i % 3) * 0.12}>
              <Card className="group relative h-full cursor-default overflow-hidden border-[#1E1E1E] bg-[#0C0C0C]/80 p-6 backdrop-blur-sm transition-all hover:border-foreground/20 hover:bg-[#141414]">
                <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-foreground/5 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100" />
                <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-[#1E1E1E] bg-[#141414]">
                  <f.icon className="size-5 text-foreground" strokeWidth={2} />
                </div>
                <h3 className="relative mt-5 text-base font-semibold text-foreground">
                  {f.title}
                </h3>
                <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">
                  {f.desc}
                </p>
              </Card>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
 * Product Showcase
 * ============================================================ */

interface ShowcaseItem {
  screenshot: string;
  url: string;
  eyebrow: string;
  title: string;
  desc: string;
  bullets: string[];
  reverse?: boolean;
}

const SHOWCASE: ShowcaseItem[] = [
  {
    screenshot: "/screenshots/02-insights.png",
    url: "app.logicpay.org/insights",
    eyebrow: "Analytics",
    title: "25+ Charts. Zero Spreadsheets.",
    desc: "The Insights view aggregates every transaction, device, and merchant signal into a single scrollable dashboard. Filter by platform, date range, or status — the charts re-render in under 100ms.",
    bullets: [
      "Volume trends by platform (bKash vs Nagad)",
      "Success-rate heatmaps by hour-of-day",
      "Top merchants by net volume",
      "Export any chart to CSV with one click",
    ],
  },
  {
    screenshot: "/screenshots/03-transactions.png",
    url: "app.logicpay.org/transactions",
    eyebrow: "Transactions",
    title: "Every Transaction. Searchable Forever.",
    desc: "The Transactions table stores every captured payment with full audit context — raw SMS, parsed amount, device ID, webhook delivery status. Search by trxId, amount, phone, or status in under 50ms.",
    bullets: [
      "Full-text search across 10+ fields",
      "Inline webhook redelivery with one click",
      "Status badges: captured, delivered, failed, refunded",
      "Sticky filters that persist across sessions",
    ],
    reverse: true,
  },
  {
    screenshot: "/screenshots/04-devices.png",
    url: "app.logicpay.org/devices",
    eyebrow: "Devices",
    title: "Pair Once. Sync Forever.",
    desc: "The Devices view shows every Android gateway phone connected to your account — battery level, last heartbeat, SMS parse count, and pairing status. Revoke or re-pair any device instantly.",
    bullets: [
      "Live heartbeat every 30 seconds",
      "Battery & charging status monitoring",
      "Per-device transaction counts",
      "One-tap revocation with audit log",
    ],
  },
  {
    screenshot: "/screenshots/05-api-keys.png",
    url: "app.logicpay.org/api-keys",
    eyebrow: "API Keys",
    title: "Scoped. Revocable. Signed.",
    desc: "Issue environment-scoped API keys with granular permissions — read-only, write, webhook management. Every request is HMAC-signed with replay-attack protection. Revoke any key instantly.",
    bullets: [
      "Per-environment key isolation",
      "HMAC-SHA256 request signing",
      "Replay-attack protection via timestamp window",
      "Full key usage audit trail",
    ],
    reverse: true,
  },
];

function ProductShowcase() {
  return (
    <section className="relative border-t border-[#1E1E1E] px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <RevealOnScroll>
          <div className="mx-auto max-w-2xl text-center">
            <h2
              className="relative inline-block text-4xl font-bold tracking-tight text-foreground md:text-5xl"
              style={{ letterSpacing: "-1.5px" }}
            >
              A Look Inside
              <br />
              <span className="relative inline-block">
                the Dashboard
                <CurvyUnderline />
              </span>
            </h2>
            <p className="mt-6 text-lg text-muted-foreground">
              Real screenshots from a live LogicPay tenant. No mockups, no mock data.
            </p>
          </div>
        </RevealOnScroll>

        <div className="mt-20 flex flex-col gap-28">
          {SHOWCASE.map((item) => (
            <RevealOnScroll key={item.title} delay={0.05}>
              <div
                className={cn(
                  "grid grid-cols-1 items-center gap-12 lg:grid-cols-2",
                  item.reverse && "lg:[&>div:first-child]:order-2",
                )}
              >
                {/* Text column */}
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#1E1E1E] bg-[#0C0C0C] px-3 py-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                    {item.eyebrow}
                  </div>
                  <h3
                    className="mt-4 text-3xl font-bold tracking-tight text-foreground md:text-4xl"
                    style={{ letterSpacing: "-1px" }}
                  >
                    <GlitchText>{item.title}</GlitchText>
                  </h3>
                  <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                    {item.desc}
                  </p>
                  <ul className="mt-6 space-y-3">
                    {item.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-3 text-sm">
                        <Check
                          className="mt-0.5 size-4 shrink-0 text-foreground"
                          strokeWidth={2.5}
                        />
                        <span className="text-foreground/90">{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Screenshot column */}
                <div>
                  <ScreenshotFrame
                    src={item.screenshot}
                    alt={`LogicPay ${item.eyebrow} view — ${item.title}`}
                    url={item.url}
                  />
                </div>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
 * Pricing
 * ============================================================ */

interface Plan {
  name: string;
  price: string;
  cadence?: string;
  desc: string;
  features: string[];
  cta: string;
  popular?: boolean;
}

const PLANS: Plan[] = [
  {
    name: "FREE",
    price: "৳ 0",
    cadence: "/mo",
    desc: "For solo founders evaluating mobile-money automation.",
    features: ["1 Device", "500 Txns / mo", "1 API Key", "Community Support", "Basic Logs"],
    cta: "Start Free",
  },
  {
    name: "PRO",
    price: "৳ 999",
    cadence: "/mo",
    desc: "For growing Bangladeshi businesses running real volume.",
    features: ["10 Devices", "Unlimited Txns", "10 API Keys", "Webhook Delivery", "Priority Support"],
    cta: "Upgrade to Pro",
    popular: true,
  },
  {
    name: "ENTERPRISE",
    price: "Custom",
    desc: "For banks, MFIs, and aggregators with compliance requirements.",
    features: ["Unlimited Devices", "Dedicated Support", "Custom SLA", "On-premise Option"],
    cta: "Contact Sales",
  },
];

function PricingSection() {
  const setView = useAppStore((s) => s.setView);

  return (
    <section id="pricing" className="relative border-t border-[#1E1E1E] px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <RevealOnScroll>
          <div className="mx-auto max-w-2xl text-center">
            <h2
              className="relative inline-block text-4xl font-bold tracking-tight text-foreground md:text-5xl"
              style={{ letterSpacing: "-1.5px" }}
            >
              Simple, Transparent
              <br />
              <span className="relative inline-block">
                Pricing.
                <CurvyUnderline />
              </span>
            </h2>
            <p className="mt-6 text-lg text-muted-foreground">
              Start free. Upgrade when your volume does. No hidden fees, ever.
            </p>
          </div>
        </RevealOnScroll>

        <div className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-3">
          {PLANS.map((plan, i) => (
            <RevealOnScroll key={plan.name} delay={i * 0.12}>
              <Card
                className={cn(
                  "relative flex h-full flex-col overflow-hidden border bg-[#0C0C0C]/80 p-6 backdrop-blur-sm",
                  plan.popular
                    ? "border-foreground/40 ring-1 ring-foreground/20"
                    : "border-[#1E1E1E]",
                )}
              >
                {plan.popular && (
                  <>
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-foreground/5 to-transparent" />
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-foreground px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-background">
                      Popular
                    </div>
                  </>
                )}
                <div className="relative text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  {plan.name}
                </div>
                <div className="relative mt-3 flex items-baseline gap-1">
                  <span className="font-mono text-4xl font-bold text-foreground">
                    {plan.price}
                  </span>
                  {plan.cadence && (
                    <span className="text-sm text-muted-foreground">{plan.cadence}</span>
                  )}
                </div>
                <p className="relative mt-3 text-sm text-muted-foreground">{plan.desc}</p>
                <ul className="relative mt-6 flex-1 space-y-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-foreground" strokeWidth={2.5} />
                      <span className="text-foreground">{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  className={cn(
                    "relative mt-6 w-full rounded-md",
                    plan.popular
                      ? "bg-foreground text-background hover:bg-foreground/90"
                      : "border border-[#1E1E1E] bg-[#141414] text-foreground hover:bg-[#1A1A1A]",
                  )}
                  variant={plan.popular ? "default" : "outline"}
                  onClick={() => setView("signup")}
                >
                  {plan.cta}
                  <ArrowRight className="size-3.5" />
                </Button>
              </Card>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
 * Final CTA
 * ============================================================ */

function FinalCTA() {
  const setView = useAppStore((s) => s.setView);
  return (
    <section className="relative px-4 py-24 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <RevealOnScroll>
          <div className="relative overflow-hidden rounded-2xl border border-[#1E1E1E] bg-[#0C0C0C]/80 px-8 py-16 text-center backdrop-blur-sm">
            {/* Glow */}
            <div className="lp-breathe pointer-events-none absolute inset-0 -z-10">
              <div
                className="absolute left-1/2 top-1/2 h-[40vh] w-[40vh] -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(255,255,255,0.06) 0%, transparent 70%)",
                }}
              />
            </div>
            {/* Grid */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.03]"
              style={{
                backgroundImage:
                  "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
                backgroundSize: "32px 32px",
              }}
              aria-hidden
            />
            <h2
              className="relative text-4xl font-bold tracking-tight text-foreground md:text-5xl"
              style={{ letterSpacing: "-1.5px" }}
            >
              <GlitchText>Start Automating in 2 Minutes.</GlitchText>
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-lg text-muted-foreground">
              Create your account, pair your first device, and capture your first
              transaction before your next cup of chai.
            </p>
            <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                onClick={() => setView("signup")}
                className="w-full rounded-md bg-foreground text-background hover:bg-foreground/90 sm:w-auto"
              >
                Start Building Free
                <ArrowRight className="size-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => setView("login")}
                className="w-full rounded-md border-[#1E1E1E] bg-[#0C0C0C] text-foreground hover:bg-[#141414] sm:w-auto"
              >
                Login to Dashboard
              </Button>
            </div>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

/* ============================================================
 * Footer
 * ============================================================ */

const FOOTER_LINKS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Dashboard", href: "#" },
      { label: "Pricing", href: "#pricing" },
      { label: "Changelog", href: "#changelog" },
      { label: "Download APK", href: "#" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "API Reference", href: "#docs" },
      { label: "Webhooks", href: "#docs" },
      { label: "SDKs", href: "#docs" },
      { label: "Status Page", href: "#" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "#" },
      { label: "Blog", href: "#blog" },
      { label: "Careers", href: "#" },
      { label: "Contact", href: "#" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "#" },
      { label: "Terms of Service", href: "#" },
      { label: "Security", href: "#" },
    ],
  },
];

function Footer() {
  return (
    <footer className="mt-auto border-t border-[#1E1E1E] bg-[#060606]/80 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-6">
          <div className="col-span-2">
            <LogicPayImageLogo height={32} />
            <p className="mt-4 max-w-xs text-sm text-muted-foreground">
              Automate Your Mobile Money. At Scale.
            </p>
          </div>
          {FOOTER_LINKS.map((col) => (
            <div key={col.title}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                {col.title}
              </h4>
              <ul className="mt-4 space-y-3">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[#1E1E1E] pt-6 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            © 2026 LogicPay. Built for Bangladesh.
          </p>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#1E1E1E] bg-[#0C0C0C] px-3 py-1">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-foreground opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-foreground" />
            </span>
            <span className="text-xs text-muted-foreground">Live</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ============================================================
 * LandingView — main exported component
 * ============================================================ */

export function LandingView() {
  return (
    <div className="relative flex min-h-screen flex-col">
      <AnimatedGradientBG />
      <Navbar />
      <main className="relative flex-1">
        <Hero />
        <StatsBar />
        <HowItWorks />
        <FeatureGrid />
        <ProductShowcase />
        <PricingSection />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}

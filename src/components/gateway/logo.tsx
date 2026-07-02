"use client";

import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * LogicPayMark — compact square brand mark.
 *
 * NOTE: This used to render a teal→blue gradient square with a Zap icon.
 * The user requested a pure black & white UI, so it now renders a
 * monochrome dark square with the Zap glyph. Used only in places that
 * need a tiny square icon (sidebar header when collapsed, favicons, etc).
 */
export function LogicPayMark({
  size = 32,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg border border-foreground/15 bg-foreground text-background",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Zap
        style={{ width: size * 0.55, height: size * 0.55 }}
        className="fill-background"
        strokeWidth={2.2}
      />
    </span>
  );
}

/**
 * LogicPayImageLogo — the REAL full logo.
 *
 * Renders the uploaded wide logo image (`/logo-full.png`, 2088×478) which
 * already contains the "LOGICPAY" wordmark baked into the image itself.
 * The image IS both the logo mark AND the title text at the same time —
 * no separate text label is rendered.
 *
 * Pass `height` to control the rendered size; width auto-scales to keep
 * the 2088:478 ≈ 4.37:1 aspect ratio.
 */
export function LogicPayImageLogo({
  height = 36,
  className,
  invert = false,
}: {
  height?: number;
  className?: string;
  /** Invert the image colors (for dark backgrounds when the source is light). */
  invert?: boolean;
}) {
  return (
    <img
      src="/logo-full.png"
      alt="LogicPay"
      height={height}
      width={height * (2088 / 478)}
      style={{
        height,
        width: "auto",
        filter: invert ? "invert(1)" : undefined,
      }}
      className={cn("select-none", className)}
      draggable={false}
    />
  );
}

/**
 * LogicPayWordmark — legacy wordmark using the full image logo.
 *
 * Kept for backward compat with existing imports. Renders the full
 * logo image; when `collapsed` is true, renders only the compact mark.
 */
export function LogicPayWordmark({
  collapsed = false,
  size = 32,
  className,
}: {
  collapsed?: boolean;
  size?: number;
  className?: string;
}) {
  if (collapsed) {
    return <LogicPayMark size={size} className={className} />;
  }
  return <LogicPayImageLogo height={size} className={className} />;
}

/**
 * LogicPayFullLogo — legacy alias. Renders the full image logo.
 */
export function LogicPayFullLogo({
  collapsed = false,
  className,
}: {
  collapsed?: boolean;
  className?: string;
}) {
  if (collapsed) {
    return <LogicPayMark size={32} className={className} />;
  }
  return <LogicPayImageLogo height={36} className={className} />;
}

/* ============================================================
   Legacy aliases — keep existing imports working.
   ============================================================ */

/**
 * Legacy alias — renders the new LogicPayWordmark.
 * @deprecated Use {@link LogicPayWordmark} directly.
 */
export function GatewayLogo({
  collapsed = false,
  className,
}: {
  collapsed?: boolean;
  className?: string;
}) {
  return <LogicPayWordmark collapsed={collapsed} className={className} />;
}

/**
 * Legacy alias — renders the new LogicPayMark at its default size.
 * @deprecated Use {@link LogicPayMark} directly.
 */
export function GatewayMark({ className }: { className?: string }) {
  return <LogicPayMark size={32} className={className} />;
}

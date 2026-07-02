"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useMotionValue, useTransform, motion } from "framer-motion";

interface AnimatedNumberProps {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
}

/**
 * Animates a numeric value from its previous value to the new value
 * using spring physics. Renders the formatted string at each frame.
 *
 * Usage: <AnimatedNumber value={1234.56} format={formatBDT} />
 */
export function AnimatedNumber({
  value,
  format = (n) => n.toString(),
  duration = 0.8,
  className,
}: AnimatedNumberProps) {
  const motionValue = useMotionValue(0);
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(() => format(0));
  const prevValue = useRef(0);

  useEffect(() => {
    const controls = animate(motionValue, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        if (ref.current) {
          ref.current.textContent = format(latest);
        }
        setDisplay(format(latest));
      },
    });
    prevValue.current = value;
    return () => controls.stop();
  }, [value, duration, format, motionValue]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
}

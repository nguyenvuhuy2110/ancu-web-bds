"use client";

import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
}

export function ScrollReveal({
  children,
  className,
  delay = 0,
  distance = 18,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  distance?: number;
  as?: "div" | "section" | "article";
}) {
  const reducedMotion = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (reducedMotion || revealed) return;
    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      const raf = requestAnimationFrame(() => setRevealed(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.06,
        rootMargin: "0px 0px -24px 0px",
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [reducedMotion, revealed]);

  const isVisible = reducedMotion || revealed;

  return (
    <Tag
      ref={ref as never}
      className={cn("motion-reduce:transform-none motion-reduce:transition-none", className)}
      style={
        reducedMotion
          ? undefined
          : {
              transform: isVisible ? "translate3d(0, 0, 0)" : `translate3d(0, ${distance}px, 0)`,
              willChange: isVisible ? "auto" : "transform",
              transitionProperty: "transform",
              transitionDuration: "520ms",
              transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
              transitionDelay: delay > 0 ? `${delay}ms` : undefined,
            }
      }
    >
      {children}
    </Tag>
  );
}

export function AnimatedCounter({
  target,
  prefix = "",
  suffix = "",
  duration = 1150,
  formatLocale,
  className,
}: {
  target: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  formatLocale?: "vi-VN" | "en-US";
  className?: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const [animatedValue, setAnimatedValue] = useState<number | null>(null);
  const animatedForTargetRef = useRef<number | null>(null);
  const lastValueRef = useRef<number>(0);

  useEffect(() => {
    if (reducedMotion || animatedForTargetRef.current === target) return;
    const node = ref.current;
    if (!node) return;

    let rafId: number | null = null;
    const startCount = () => {
      if (animatedForTargetRef.current === target) return;
      const fromVal = animatedForTargetRef.current === null ? 0 : lastValueRef.current;
      animatedForTargetRef.current = target;
      const startTime = performance.now();

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        // Cubic-out easing: 1 - (1 - t)^3
        const eased = 1 - Math.pow(1 - progress, 3);
        const nextVal = Math.round(fromVal + (target - fromVal) * eased);
        lastValueRef.current = nextVal;
        setAnimatedValue(nextVal);
        if (progress < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          lastValueRef.current = target;
          setAnimatedValue(target);
        }
      };

      rafId = requestAnimationFrame(step);
    };

    if (typeof IntersectionObserver === "undefined") {
      rafId = requestAnimationFrame(startCount);
      return () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.disconnect();
            startCount();
            break;
          }
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [target, duration, reducedMotion]);

  const shown = reducedMotion ? target : (animatedValue ?? target);
  const formattedShown = formatLocale ? shown.toLocaleString(formatLocale) : String(shown);
  const formattedTarget = formatLocale ? target.toLocaleString(formatLocale) : String(target);

  return (
    <span
      ref={ref}
      aria-label={`${prefix}${formattedTarget}${suffix}`}
      className={cn("tabular-nums", className)}
    >
      {prefix}
      {formattedShown}
      {suffix}
    </span>
  );
}

export function SpotlightCard({
  children,
  href,
  tone = "surface",
  className,
}: {
  children: ReactNode;
  href?: string;
  tone?: "surface" | "dark";
  className?: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const nodeRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (reducedMotion || e.pointerType === "touch") return;
    const el = e.currentTarget;
    nodeRef.current = el;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const targetEl = nodeRef.current;
      if (!targetEl) return;
      const rect = targetEl.getBoundingClientRect();
      targetEl.style.setProperty("--spot-x", `${Math.round(clientX - rect.left)}px`);
      targetEl.style.setProperty("--spot-y", `${Math.round(clientY - rect.top)}px`);
    });
  }

  if (href) {
    return (
      <Link
        href={href}
        data-spotlight={tone}
        onPointerMove={handlePointerMove}
        className={cn("spotlight-card", className)}
      >
        {children}
      </Link>
    );
  }

  return (
    <div
      data-spotlight={tone}
      onPointerMove={handlePointerMove}
      className={cn("spotlight-card", className)}
    >
      {children}
    </div>
  );
}

export function FloatingCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("animate-float-subtle", className)}>{children}</div>;
}

export function HoverLift({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:transform-none",
        className,
      )}
    >
      {children}
    </div>
  );
}

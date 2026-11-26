"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const SEEN_KEY = "thrift-hub-intro-seen";

function subscribe() {
  return () => {};
}

function getSnapshot() {
  if (typeof window === "undefined") return false;
  try {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduceMotion) return false;

    const alreadySeen =
      localStorage.getItem(SEEN_KEY) != null ||
      sessionStorage.getItem(SEEN_KEY) != null;
    return !alreadySeen;
  } catch {
    return false;
  }
}

function getServerSnapshot() {
  return false;
}

/**
 * Plays the brand's animated logo reveal only ONCE for a visitor when they
 * land on the homepage. Stores the seen state in localStorage so subsequent
 * visits and page refreshes do NOT show the full-screen takeover again.
 */
export default function IntroSplash() {
  const shouldPlay = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
  const [dismissed, setDismissed] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (shouldPlay) {
      try {
        localStorage.setItem(SEEN_KEY, "1");
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {}
    }
  }, [shouldPlay]);

  function dismiss() {
    try {
      localStorage.setItem(SEEN_KEY, "1");
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {}
    setFading(true);
    window.setTimeout(() => setDismissed(true), 300);
  }

  if (!shouldPlay || dismissed) return null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Skip intro"
      onClick={dismiss}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") dismiss();
      }}
      className={`fixed inset-0 z-[100] flex cursor-pointer items-center justify-center bg-paper transition-opacity duration-300 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
    >
      <video
        src="/brand/intro.mp4"
        autoPlay
        muted
        playsInline
        onEnded={dismiss}
        className="h-full w-full object-cover"
      />
      <span className="absolute bottom-10 font-tag text-xs uppercase tracking-wide text-ink/40">
        Tap to skip
      </span>
    </div>
  );
}

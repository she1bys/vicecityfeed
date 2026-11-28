"use client";

import { useEffect, useRef, useState } from "react";
import { useSitePath } from "@/lib/use-site-path";
import { LoadingScreen, preloadLoadingArt } from "@/components/LoadingScreen";
import { setPendingPath } from "@/lib/pending-nav";

/** A page change still going after this long shows the loading screen. */
const SLOW_MS = 600;

/**
 * Thin accent-coloured bar at the top of the page that starts the moment an
 * internal link is clicked and finishes when the new route renders, so every
 * navigation gives instant feedback. A slow one also gets the game-style
 * loading screen (art and a Leonida tip).
 */
export function NavigationProgress() {
  const pathname = useSitePath();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const startedFrom = useRef<string | null>(null);
  // Each page change has a number; the loading screen shows for the one that is slow.
  const [navigation, setNavigation] = useState(0);
  const [slowNavigation, setSlowNavigation] = useState(-1);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      startedFrom.current = window.location.pathname;
      setPendingPath(url.pathname);
      setState("loading");
      setNavigation((value) => value + 1);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (startedFrom.current === null || startedFrom.current === pathname) return;
    startedFrom.current = null;
    setPendingPath(null);
    // Route changed: finish the bar, then hide it.
    const finish = window.setTimeout(() => setState("done"), 0);
    const hide = window.setTimeout(() => setState("idle"), 260);
    return () => {
      window.clearTimeout(finish);
      window.clearTimeout(hide);
    };
  }, [pathname]);

  // Still loading after SLOW_MS: show the loading screen for this page change.
  useEffect(() => {
    if (state !== "loading") return;
    const timer = window.setTimeout(() => setSlowNavigation(navigation), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, [state, navigation]);

  // When the browser is idle, fetch the next loading screen's art, so it shows at once.
  useEffect(() => {
    const warm = () => preloadLoadingArt(navigation + 1);
    if (typeof window.requestIdleCallback !== "function") {
      const timer = setTimeout(warm, 3000);
      return () => clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(warm, { timeout: 5000 });
    return () => window.cancelIdleCallback(idle);
  }, [navigation]);

  useEffect(() => {
    if (state !== "loading") return;
    // Safety net if a navigation is cancelled or fails.
    const timeout = window.setTimeout(() => {
      setPendingPath(null);
      setState("idle");
    }, 10000);
    return () => window.clearTimeout(timeout);
  }, [state]);

  return (
    <>
      <div aria-hidden className="nav-progress" data-state={state} />
      <LoadingScreen show={state === "loading" && slowNavigation === navigation} seed={navigation} />
    </>
  );
}

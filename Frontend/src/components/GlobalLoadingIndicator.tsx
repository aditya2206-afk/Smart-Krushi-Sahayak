import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Logo } from "@/components/skl/common";
import { useStore } from "@/lib/skl/store";
import {
  getPendingApiRequests,
  subscribeToApiLoading,
} from "@/lib/api-loading";

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

function isDashboardRouteActive(pathname: string) {
  if (typeof document === "undefined") return false;
  const escaped = CSS.escape(pathname);
  const desktopLink = document.querySelector(`aside a[href="${escaped}"]`);
  const mobileLink = document.querySelector(`nav.fixed a[href="${escaped}"]`);
  return (
    desktopLink?.classList.contains("bg-pale") === true ||
    mobileLink?.classList.contains("text-primary") === true
  );
}

function StartupScreen({ progress }: { progress: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] grid place-items-center bg-background px-6"
    >
      <div className="w-full max-w-sm text-center">
        <div className="flex justify-center">
          <div className="animate-pulse motion-reduce:animate-none">
            <Logo />
          </div>
        </div>
        <p className="mt-8 text-sm font-medium text-foreground">Preparing Smart Krushi Sahayak</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-[#1B6B38] transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-2 text-xs font-semibold tabular-nums text-[#1B6B38]">{progress}%</p>
      </div>
    </div>
  );
}

export function StartupGate({ children }: { children: React.ReactNode }) {
  const { authChecked } = useStore();
  const reducedMotion = useReducedMotion();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (authChecked) {
      setProgress(100);
      const timer = window.setTimeout(() => setVisible(false), reducedMotion ? 0 : 180);
      return () => window.clearTimeout(timer);
    }
    if (reducedMotion) {
      setProgress(20);
      return undefined;
    }
    const timer = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 92) return current;
        const step = current < 50 ? 4 : current < 75 ? 2 : 1;
        return Math.min(92, current + step);
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [authChecked, reducedMotion]);

  return (
    <>
      {visible && <StartupScreen progress={progress} />}
      {(!visible || authChecked) && children}
    </>
  );
}

function NavigationProgress() {
  const routerState = useRouterState({
    select: (state) => ({
      isLoading: state.isLoading,
      isTransitioning: state.isTransitioning,
      href: state.location.href,
      pathname: state.location.pathname,
      routeReady: state.matches.every((match) => match.status === "success"),
    }),
  });
  const reducedMotion = useReducedMotion();
  const [pendingApi, setPendingApi] = useState(getPendingApiRequests);
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeHref, setActiveHref] = useState(routerState.href);

  useEffect(
    () => subscribeToApiLoading(() => setPendingApi(getPendingApiRequests())),
    [],
  );

  useEffect(() => {
    if (!routerState.pathname.startsWith("/app")) return undefined;
    if (routerState.href !== activeHref) {
      setActiveHref(routerState.href);
      setVisible(true);
      setProgress(8);
      return undefined;
    }
    const routeReady =
      routerState.routeReady ||
      isDashboardRouteActive(window.location.pathname);
    if (!routeReady && (routerState.isLoading || routerState.isTransitioning)) {
      setVisible(true);
      setProgress(8);
      return undefined;
    }
    if (routeReady && visible && activeHref) {
      if (getPendingApiRequests() === 0) setProgress(100);
      return undefined;
    }
    return undefined;
  }, [
    routerState.href,
    routerState.pathname,
    routerState.isLoading,
    routerState.isTransitioning,
    routerState.routeReady,
    activeHref,
    visible,
  ]);

  useEffect(() => {
    if (!visible || progress >= 92 || reducedMotion) return;
    const timer = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 92) return current;
        const step = current < 55 ? 3 : current < 78 ? 2 : 1;
        return Math.min(92, current + step);
      });
    }, 160);
    return () => window.clearInterval(timer);
  }, [progress, reducedMotion, visible]);

  useEffect(() => {
    if (!visible) return;
    if (pendingApi > 0 && progress === 100) {
      setProgress(92);
      return;
    }
    if (pendingApi === 0 && progress >= 92) setProgress(100);
  }, [pendingApi, progress, visible]);

  useEffect(() => {
    if (progress !== 100 || !visible) return;
    const timer = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, reducedMotion ? 0 : 180);
    return () => window.clearTimeout(timer);
  }, [pendingApi, progress, reducedMotion, visible]);

  if (!visible) return null;
  return (
    <div
      role="progressbar"
      aria-label="Dashboard loading"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      className="fixed top-16 right-0 left-0 z-[60] h-1 bg-muted/70 lg:left-[17rem]"
    >
      <div
        className="h-full bg-[#1B6B38] transition-[width] duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `${progress}%` }}
      />
      <span className="absolute top-2 right-3 rounded-full bg-card px-2 py-1 text-[10px] font-bold tabular-nums text-[#1B6B38] shadow-soft">
        {progress}%
      </span>
    </div>
  );
}

export function GlobalLoadingIndicator() {
  return <NavigationProgress />;
}

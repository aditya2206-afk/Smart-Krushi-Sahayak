import { useCallback, useEffect, useState, type ComponentType } from "react";
import { Link } from "@tanstack/react-router";
import { io } from "socket.io-client";
import {
  Bookmark,
  ClipboardList,
  CloudSun,
  Loader2,
  MessageSquare,
  RefreshCw,
  Timer,
  type LucideProps,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader, SectionCard } from "@/components/skl/common";
import { useStore } from "@/lib/skl/store";
import {
  fetchFarmerDashboardSummary,
  fetchUnreadChatCount,
  type FarmerDashboardSummary,
} from "@/lib/skl/queries";
import {
  getMandiPrices,
  mandiErrorMessage,
  type MandiPrice,
} from "@/lib/skl/mandi";
import {
  getWeatherForecast,
  weatherCodeDescription,
  type WeatherForecastResult,
} from "@/lib/skl/weather";
import { loadManualLocation } from "@/lib/skl/location";
import { API_BASE_URL, getStoredToken } from "@/lib/skl/auth";
import heroImg from "@/assets/hero-farmer.jpg";

interface StatisticCardProps {
  icon: ComponentType<LucideProps>;
  label: string;
  value: number | null;
  hint: string;
  loading?: boolean;
  error?: string | null;
  retry?: () => void;
  tone?: "primary" | "warning" | "harvest";
}

function StatisticCard({
  icon: Icon,
  label,
  value,
  hint,
  loading = false,
  error = null,
  retry,
  tone = "primary",
}: StatisticCardProps) {
  const toneClasses = {
    primary: "bg-pale text-primary",
    warning: "bg-warning/15 text-warning",
    harvest: "bg-harvest/15 text-harvest",
  };

  return (
    <Card className="h-full min-h-36 gap-0 p-5">
      <div className="flex items-start gap-4">
        <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${toneClasses[tone]}`}>
          <Icon className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {loading ? (
            <div className="mt-2 h-8 w-16 animate-pulse rounded-md bg-muted" />
          ) : error ? (
            <div className="mt-2">
              <p className="text-sm font-semibold text-destructive">Unavailable</p>
              {retry && (
                <Button size="sm" variant="outline" className="mt-2" onClick={retry}>
                  <RefreshCw className="mr-2 size-3.5" />
                  Retry
                </Button>
              )}
            </div>
          ) : (
            <p className="mt-1 text-3xl font-bold tracking-tight">{value ?? 0}</p>
          )}
        </div>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">{error ?? hint}</p>
    </Card>
  );
}

function ErrorPanel({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm">
      <p className="text-destructive">{message}</p>
      <Button size="sm" variant="outline" className="mt-3" onClick={retry}>
        <RefreshCw className="mr-2 size-3.5" /> Retry
      </Button>
    </div>
  );
}

export function FarmerDashboard() {
  const { t, authUser } = useStore();
  const displayName = authUser?.name?.trim() ?? "";
  const [summary, setSummary] = useState<FarmerDashboardSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [unreadMessages, setUnreadMessages] = useState<number | null>(null);
  const [unreadLoading, setUnreadLoading] = useState(true);
  const [unreadError, setUnreadError] = useState<string | null>(null);
  const [mandi, setMandi] = useState<MandiPrice[]>([]);
  const [mandiLoading, setMandiLoading] = useState(true);
  const [mandiError, setMandiError] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherForecastResult | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherUnavailable, setWeatherUnavailable] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      setSummary(await fetchFarmerDashboardSummary());
    } catch (error) {
      setSummaryError(error instanceof Error ? error.message : "Failed to load dashboard.");
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadUnread = useCallback(async () => {
    setUnreadLoading(true);
    setUnreadError(null);
    try {
      setUnreadMessages(await fetchUnreadChatCount());
    } catch (error) {
      setUnreadError(error instanceof Error ? error.message : "Failed to load unread messages.");
    } finally {
      setUnreadLoading(false);
    }
  }, []);

  const loadMandi = useCallback(async () => {
    setMandiLoading(true);
    setMandiError(null);
    try {
      const params = new URLSearchParams({
        state: "Maharashtra",
        page: "1",
        limit: "4",
        sortBy: "arrivalDate",
      });
      const response = await getMandiPrices(params);
      setMandi(response.data);
    } catch (error) {
      setMandiError(mandiErrorMessage(error));
    } finally {
      setMandiLoading(false);
    }
  }, []);

  const loadWeather = useCallback(async () => {
    setWeatherLoading(true);
    setWeatherError(null);
    setWeatherUnavailable(false);
    const location = loadManualLocation();
    if (!location) {
      setWeather(null);
      setWeatherUnavailable(true);
      setWeatherLoading(false);
      return;
    }
    try {
      setWeather(await getWeatherForecast(location.latitude, location.longitude, 1));
    } catch (error) {
      setWeatherError(error instanceof Error ? error.message : "Failed to load weather.");
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadSummary(), loadUnread(), loadMandi(), loadWeather()]);
    setLastUpdated(new Date());
    setRefreshing(false);
  }, [loadMandi, loadSummary, loadUnread, loadWeather]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    const interval = window.setInterval(() => void refreshAll(), 45_000);
    const onFocus = () => void refreshAll();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshAll();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshAll]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    const socket = io(API_BASE_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });
    socket.on("unread:update", () => void loadUnread());
    return () => {
      socket.off("unread:update");
      socket.disconnect();
    };
  }, [loadUnread]);

  const currentWeather = weather?.current;
  const weatherDescription = currentWeather
    ? weatherCodeDescription(currentWeather.weatherCode)
    : "";

  return (
    <>
      <PageHeader
        title={displayName ? `${t("welcome")}, ${displayName}! 👋` : `${t("welcome")}! 👋`}
        subtitle={t("Get expert advice for your crops, diseases, pesticides, fertilizers and more.")}
        action={
          <Button variant="outline" size="sm" onClick={() => void refreshAll()} disabled={refreshing}>
            <RefreshCw className={`mr-2 size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : "Refresh"}
          </Button>
        }
      />

      <Card className="relative mb-6 gap-0 overflow-hidden border-0 p-0">
        <img
          src={heroImg}
          alt="Farmer field"
          width={1200}
          height={1008}
          className="absolute inset-0 size-full object-cover"
        />
        <div className="relative bg-gradient-to-r from-forest/95 via-forest/80 to-forest/20 p-6 sm:p-8">
          <Badge variant="outline" className="rounded-full border-white/30 bg-white/15 text-white">
            Farmer Dashboard
          </Badge>
          <h2 className="mt-3 max-w-lg text-2xl font-bold text-white sm:text-3xl">
            Ask an expert for practical crop help
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/85">
            Submit crop photos, audio and a description for an officer to review.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/app/$" params={{ _splat: "farmer/crop-help" }} search={{ tab: "ask" }}>
              <Button size="lg" className="rounded-full">Ask an Expert</Button>
            </Link>
            <Link to="/app/$" params={{ _splat: "farmer/crop-help" }} search={{ tab: "diagnose" }}>
              <Button
                size="lg"
                variant="outline"
                className="rounded-full border-white/50 bg-white/10 text-white hover:bg-white/20"
              >
                Diagnose Crop
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatisticCard
          icon={ClipboardList}
          label="Total Queries"
          value={summary?.queries.total ?? null}
          hint="All queries submitted by you"
          loading={summaryLoading}
          error={summaryError}
          retry={() => void loadSummary()}
        />
        <StatisticCard
          icon={Timer}
          label="Pending Queries"
          value={summary?.queries.pending ?? null}
          hint="Waiting for officer action"
          loading={summaryLoading}
          error={summaryError}
          retry={() => void loadSummary()}
          tone="warning"
        />
        <StatisticCard
          icon={Bookmark}
          label="Saved Schemes"
          value={summary?.savedSchemes ?? null}
          hint="Schemes saved to your account"
          loading={summaryLoading}
          error={summaryError}
          retry={() => void loadSummary()}
          tone="harvest"
        />
        <StatisticCard
          icon={MessageSquare}
          label="Unread Messages"
          value={unreadMessages}
          hint="Unread expert chat messages"
          loading={unreadLoading}
          error={unreadError}
          retry={() => void loadUnread()}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="brand-gradient gap-0 p-5 text-primary-foreground">
          {weatherLoading ? (
            <Loader2 className="size-6 animate-spin" />
          ) : weatherError ? (
            <ErrorPanel message={weatherError} retry={() => void loadWeather()} />
          ) : weatherUnavailable ? (
            <p className="text-sm">Weather location not set. Set a location on the Weather page.</p>
          ) : currentWeather ? (
            <>
              <div className="flex items-center gap-3">
                <CloudSun className="size-10" />
                <div>
                  <p className="text-2xl font-bold">
                    {currentWeather.temperatureC === null
                      ? "—"
                      : `${Math.round(currentWeather.temperatureC)}°C`}
                  </p>
                  <p className="text-xs text-white/80">{weatherDescription}</p>
                </div>
              </div>
              <p className="mt-4 text-xs text-white/85">
                Data from the existing Open-Meteo backend integration.
              </p>
            </>
          ) : (
            <p className="text-sm">Weather unavailable.</p>
          )}
          <Link to="/app/$" params={{ _splat: "farmer/weather" }}>
            <Button
              size="sm"
              variant="outline"
              className="mt-3 w-full border-white/40 bg-white/10 text-white hover:bg-white/20"
            >
              Open Forecast
            </Button>
          </Link>
        </Card>

        <SectionCard
          title="Latest Mandi Rates"
          desc="Actual Maharashtra mandi records"
          action={
            <Link to="/app/$" params={{ _splat: "farmer/mandi-prices" }}>
              <Button size="sm" variant="outline">View all</Button>
            </Link>
          }
          className="lg:col-span-2"
        >
          {mandiLoading ? (
            <div className="h-28 animate-pulse rounded-xl bg-muted" />
          ) : mandiError ? (
            <ErrorPanel message={mandiError} retry={() => void loadMandi()} />
          ) : mandi.length ? (
            <div className="space-y-2.5">
              {mandi.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-sm">
                  <span>
                    {m.commodity}{" "}
                    <span className="text-xs text-muted-foreground">• {m.market}</span>
                  </span>
                  <span className="font-semibold">
                    {m.modalPrice === null
                      ? "—"
                      : `₹${Number(m.modalPrice).toLocaleString("en-IN")}`}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No mandi records available.</p>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="My Crops"
        desc="Database-backed crop profiles"
        className="mt-6"
        action={
          <Link to="/app/$" params={{ _splat: "farmer/crops" }}>
            <Button size="sm" variant="outline">Manage crops</Button>
          </Link>
        }
      >
        <div className="rounded-xl border p-5 text-sm text-muted-foreground">
          Crop profiles are not database-backed yet. The existing My Crops page uses local demo
          state, so dashboard crop cards are unavailable rather than fabricated.
        </div>
      </SectionCard>
    </>
  );
}

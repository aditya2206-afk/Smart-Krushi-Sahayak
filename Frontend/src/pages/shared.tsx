import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  Bell,
  BellOff,
  Bookmark,
  BookOpen,
  Bug,
  CheckCheck,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Droplets,
  FlaskConical,
  Gauge,
  Landmark,
  Loader2,
  Locate,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorState,
  LoaderState,
  PageHeader,
  SectionCard,
  StatCard,
  StatusBadge,
} from "@/components/skl/common";
import { useStore } from "@/lib/skl/store";
import {
  ARTICLES,
  FERTILIZERS,
  PESTICIDES,
  WEATHER,
  type Role,
  certProgress,
  officerVerification,
} from "@/lib/skl/data";
import {
  formatDate,
  formatPercent,
  formatPrecip,
  formatTemp,
  formatTime,
  formatWind,
  getWeatherForecast,
  searchWeatherLocations,
  type CurrentWeather,
  type DailyForecast,
  type GeocodingResult,
  type HourlyForecast,
  type WeatherForecastResult,
  weatherCodeDescription,
  weatherIconFor,
  WEATHER_ATTRIBUTION,
} from "@/lib/skl/weather";
import { LANGS, t } from "@/lib/skl/i18n";

const typeIcon: Record<string, string> = {
  chat: "💬",
  weather: "🌦",
  scheme: "🏛",
  order: "🛒",
  announcement: "📢",
};

const NOTIFICATION_TARGET: Record<string, Partial<Record<Role, string>>> = {
  order: { seller: "seller/orders", buyer: "buyer/orders", admin: "admin/orders" },
  chat: {
    farmer: "farmer/questions",
    seller: "seller/enquiries",
    officer: "officer/queries",
    buyer: "buyer/messages",
  },
  weather: {
    farmer: "farmer/weather",
    seller: "seller/market-prices",
    officer: "officer/weather",
    buyer: "buyer/market-prices",
    admin: "admin/weather",
  },
  scheme: { farmer: "farmer/schemes", admin: "admin/schemes" },
  announcement: {
    farmer: "farmer/dashboard",
    seller: "seller/dashboard",
    officer: "officer/queries",
    buyer: "buyer/dashboard",
    admin: "admin/dashboard",
  },
};

const WEATHER_ICONS: Record<string, React.ElementType> = {
  Sun,
  Moon,
  CloudSun,
  CloudMoon,
  Cloud,
  Wind,
  CloudDrizzle,
  CloudRain,
  CloudSnow: Cloud,
  CloudLightning,
};

function WeatherIcon({ code, isDay, className }: { code: number | null; isDay: number | null; className?: string }) {
  const Icon = WEATHER_ICONS[weatherIconFor(code, isDay)] || Sun;
  return <Icon className={className} />;
}

export function NotificationsPage({ role }: { role: Role }) {
  const { notifications, markRead, markAllRead } = useStore();
  const navigate = useNavigate();
  const list = notifications.filter((n) => n.role === role);
  const openNotification = (id: string, type: string) => {
    markRead(id);
    const target = NOTIFICATION_TARGET[type]?.[role] ?? `${role}/dashboard`;
    navigate({ to: "/app/$", params: { _splat: target } });
  };
  return (
    <>
      <PageHeader
        title={t("Notifications")}
        subtitle={t("Query replies, weather alerts, scheme updates and order activity.")}
        breadcrumb={["Dashboard", "Notifications"]}
        action={
          <Button variant="outline" onClick={() => markAllRead(role)} className="gap-2">
            <CheckCheck className="size-4" /> {t("Mark all as read")}
          </Button>
        }
      />
      {list.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={t("No notifications yet")}
          desc={t("Platform updates will appear here.")}
        />
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <Card
              key={n.id}
              onClick={() => openNotification(n.id, n.type)}
              className={`hover-lift cursor-pointer gap-0 p-4 ${n.read ? "" : "border-primary/30 bg-pale/40"}`}
            >
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-pale text-lg">
                  {typeIcon[n.type]}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{t(n.title)}</p>
                    {!n.read && <Badge className="rounded-full text-[10px]">{t("New")}</Badge>}
                    <span className="ml-auto text-xs text-muted-foreground">{n.time}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{t(n.body)}</p>
                </div>
                {!n.read && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      markRead(n.id);
                    }}
                  >
                    {t("Mark as read")}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

export function SettingsPage() {
  const { lang, setLang } = useStore();
  return (
    <>
      <PageHeader
        title={t("Settings")}
        subtitle={t("Language, notifications, privacy and security preferences.")}
        breadcrumb={["Dashboard", "Settings"]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title={t("Language")}
          desc={t("Applies across navigation and content labels.")}
        >
          <div className="flex flex-wrap gap-2">
            {LANGS.map((l) => (
              <Button
                key={l.code}
                variant={lang === l.code ? "default" : "outline"}
                onClick={() => setLang(l.code)}
              >
                {t(l.label)}
              </Button>
            ))}
          </div>
        </SectionCard>
        <SectionCard
          title={t("Notification Preferences")}
          desc={t("Choose what you want to be alerted about.")}
        >
          <div className="space-y-4">
            {[
              "Expert replies",
              "Weather alerts",
              "Scheme updates",
              "Order updates",
              "Platform announcements",
            ].map((x, i) => (
              <div key={x} className="flex items-center justify-between">
                <Label className="text-sm font-normal">{x}</Label>
                <Switch defaultChecked={i < 4} />
              </div>
            ))}
          </div>
        </SectionCard>
        <SectionCard title={t("Password & Security")} desc={t("Keep your account secure.")}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              toast.success(t("Password updated successfully"));
            }}
          >
            <div>
              <Label>{t("Current Password")}</Label>
              <Input type="password" className="mt-1.5" maxLength={64} />
            </div>
            <div>
              <Label>{t("New Password")}</Label>
              <Input type="password" className="mt-1.5" maxLength={64} />
            </div>
            <Button type="submit">{t("Update Password")}</Button>
          </form>
        </SectionCard>
        <SectionCard
          title={t("Accessibility")}
          desc={t("Make the app easier to use in the field.")}
        >
          <div className="space-y-4">
            {["Large text mode", "High contrast", "Voice guidance", "Data saver"].map((x, i) => (
              <div key={x} className="flex items-center justify-between">
                <Label className="text-sm font-normal">{x}</Label>
                <Switch defaultChecked={i === 0} />
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </>
  );
}

export function WeatherPage() {
  const { t } = useStore();
  const navigate = useNavigate();

  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
    name: string;
  } | null>(null);

  const [forecast, setForecast] = useState<WeatherForecastResult | null>(null);
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geoDenied, setGeoDenied] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  const DEFAULT_LOCATION = {
    latitude: 17.6599,
    longitude: 75.9064,
    name: "Solapur, Maharashtra, India",
  };

  const fetchForecast = async (lat: number, lon: number, name: string) => {
    setLoading(true);
    setError(null);
    setForecast(null);
    setLocation(null);
    try {
      const data = await getWeatherForecast(lat, lon, 7);
      setLocation({ latitude: lat, longitude: lon, name });
      setForecast(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load weather forecast.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForecast(DEFAULT_LOCATION.latitude, DEFAULT_LOCATION.longitude, DEFAULT_LOCATION.name);
  }, []);

  const handleSearch = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    try {
      const results = await searchWeatherLocations(trimmed);
      setSearchResults(results);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Location search failed.";
      setError(message);
      toast.error(message);
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    setGeoDenied(false);
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        fetchForecast(latitude, longitude, "Current location");
      },
      () => {
        setGeoDenied(true);
        setLoading(false);
        setError("Location access denied. Please search for your village or city manually.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const selectLocation = (result: GeocodingResult) => {
    const displayName = result.admin1
      ? `${result.name}, ${result.admin1}, ${result.country}`
      : `${result.name}, ${result.country}`;
    setSearchQuery(result.name);
    setSearchResults([]);
    fetchForecast(result.latitude, result.longitude, displayName);
  };

  const hourly24 = forecast?.hourly.slice(0, 24) ?? [];
  const daily7 = forecast?.daily.slice(0, 7) ?? [];
  const current = forecast?.current;

  const locationName = location?.name ?? DEFAULT_LOCATION.name;

  if (error && !forecast) {
    return (
      <>
        <PageHeader title={t("Weather Forecast")} breadcrumb={["Dashboard", "Weather"]} />
        <ErrorState
          title={t("Unable to load weather")}
          desc={error}
          onRetry={() => {
            setError(null);
            fetchForecast(
              DEFAULT_LOCATION.latitude,
              DEFAULT_LOCATION.longitude,
              DEFAULT_LOCATION.name,
            );
          }}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t("Weather Forecast")}
        subtitle={locationName}
        breadcrumb={["Dashboard", "Weather"]}
      />

      <Card className="mb-4 gap-0 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Label className="text-sm font-medium shrink-0">{t("Location")}</Label>
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              handleSearch(e.target.value);
            }}
            placeholder={t("Search village, town or district")}
            className="flex-1 min-w-[200px]"
          />
          {searchLoading && <Loader2 className="size-4 animate-spin" />}
          <Button
            onClick={handleUseMyLocation}
            disabled={loading || geoDenied}
            className="shrink-0"
          >
            <Locate className="size-4 mr-2" />
            {t("Use My Current Location")}
          </Button>
        </div>
        {geoDenied && (
          <div className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <p>{t("Location permission denied. Search manually above.")}</p>
          </div>
        )}
        {searchResults.length > 0 && !searchLoading && (
          <div className="mt-3 max-h-48 overflow-y-auto border rounded-lg bg-card">
            {searchResults.map((r) => (
              <Button
                key={`${r.latitude}-${r.longitude}`}
                variant="ghost"
                onClick={() => selectLocation(r)}
                className="w-full text-left text-sm px-3 py-2 hover:bg-pale"
              >
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-muted-foreground">
                  {r.admin1 ? `${r.admin1}, ` : ""}{r.country}
                </div>
              </Button>
            ))}
          </div>
        )}
      </Card>
      {loading && !forecast ? (
        <LoaderState label={t("Loading weather...")} />
      ) : forecast && current ? (
        <>
          <Card className="brand-gradient gap-0 p-6 text-primary-foreground mb-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <p className="text-sm text-white/80">{locationName}</p>
              </div>
              <div className="flex items-center gap-4">
                <WeatherIcon code={current.weatherCode} isDay={current.isDay} className="size-16" />
                <div>
                  <p className="text-5xl font-bold">{formatTemp(current.temperatureC)}</p>
                  <p className="text-sm text-white/85">{weatherCodeDescription(current.weatherCode)}</p>
                </div>
              </div>
              <div className="flex items-end gap-2">
                <p className="text-3xl font-bold">{formatTemp(current.feelsLikeC)}</p>
                <span className="text-sm text-white/70">{t("feels like")}</span>
              </div>
            </div>
            <p className="mt-6 text-xs text-white/70">{t("Weather data by Open-Meteo")}</p>
          </Card>
          <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-6 mb-4">
            <StatCard icon={Droplets} label={t("Humidity")} value={formatPercent(current.humidityPercent)} />
            <StatCard icon={Wind} label={t("Wind Speed")} value={formatWind(current.windSpeedKmh)} />
            {current.windDirectionDegrees !== null && (
              <StatCard icon={Wind} label={t("Wind Direction")} value={`${Math.round(current.windDirectionDegrees)}°`} />
            )}
            <StatCard icon={CloudRain} label={t("Precipitation")} value={formatPrecip(current.precipitationMm)} />
            <StatCard icon={Sunrise} label={t("Sunrise")} value={formatTime(daily7[0]?.sunrise ?? null)} />
            <StatCard icon={Sunset} label={t("Sunset")} value={formatTime(daily7[0]?.sunset ?? null)} />
          </div>

          <SectionCard title={t("Next 24 Hours")} className="mb-4">
            {hourly24.length === 0 ? (
              <EmptyState icon={Cloud} title={t("No hourly data")} desc={t("Hourly forecast is not available.")} />
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="flex gap-2 min-w-full">
                  {hourly24.map((h) => (
                    <div key={h.time} className="shrink-0 w-20 flex flex-col items-center gap-2 px-2">
                      <p className="text-xs text-muted-foreground">{formatTime(h.time)}</p>
                      <WeatherIcon code={h.weatherCode} isDay={1} className="size-5" />
                      <p className="text-xs font-semibold">{formatTemp(h.temperatureC)}</p>
                      <p className="text-[10px] text-muted-foreground">{formatPercent(h.precipitationProbability)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SectionCard>

      <SectionCard title={t("7-Day Forecast")} className="mt-4">
        <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {daily7.map((d) => (
            <div key={d.date} className="rounded-xl border bg-card p-3 text-center">
              <p className="text-sm font-semibold">{formatDate(d.date)}</p>
              <WeatherIcon code={d.weatherCode} isDay={1} className="mx-auto my-2 size-6" />
              <p className="text-sm font-bold">{formatTemp(d.temperatureMaxC)}</p>
              <p className="text-xs text-muted-foreground">{formatTemp(d.temperatureMinC)} • {formatPercent(d.precipitationProbabilityMax)}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="gap-0 border bg-card p-5">
          <p className="font-semibold text-muted-foreground">{t("Planning Note")}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "Weather information is intended for planning. Consult your Krushi Adhikari before making crop treatment decisions.",
            )}
          </p>
        </Card>
        <div className="col-span-2 flex items-center justify-center py-8">
          <a
            href={WEATHER_ATTRIBUTION.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            <Cloud className="size-3.5" />
            {WEATHER_ATTRIBUTION.label}
          </a>
        </div>
      </div>
    </>
  ) : null}
</>
);
}

export function PesticidesPage() {
  const [q, setQ] = useState("");
  const list = PESTICIDES.filter((p) =>
    (p.name + p.target + p.crops).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title={t("Pesticides")}
        subtitle={t("Approved pesticide options with dose and safety precautions.")}
        breadcrumb={["Dashboard", "Pesticides"]}
      />
      <Card className="mb-4 gap-0 p-4">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search pesticide, pest or crop")}
            className="pl-9"
          />
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((p) => (
          <Card key={p.name} className="hover-lift gap-0 p-5">
            <div className="flex items-center gap-2">
              <span className="grid size-10 place-items-center rounded-xl bg-pale text-primary">
                <Bug className="size-5" />
              </span>
              <h3 className="font-semibold">{p.name}</h3>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">{t("Target")}</dt>
                <dd>{p.target}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("Dose")}</dt>
                <dd className="font-medium text-forest">{p.dose}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("Suitable crops")}</dt>
                <dd>{p.crops}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("Safety")}</dt>
                <dd>{p.safety}</dd>
              </div>
            </dl>
          </Card>
        ))}
        {list.length === 0 && (
          <EmptyState
            icon={Bug}
            title={t("No match found")}
            desc={t("Try a different pesticide, pest or crop name.")}
          />
        )}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        {t(
          "Always confirm the final pesticide choice and dose with a verified Krushi Adhikari before spraying.",
        )}
      </p>
    </>
  );
}

export function FertilizersPage() {
  return (
    <>
      <PageHeader
        title={t("Fertilizers")}
        subtitle={t("Nutrient-wise fertilizer guidance for major Maharashtra crops.")}
        breadcrumb={["Dashboard", "Fertilizers"]}
      />
      <Card className="gap-0 p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Fertilizer")}</TableHead>
              <TableHead>{t("Nutrient")}</TableHead>
              <TableHead>{t("Recommended Dose")}</TableHead>
              <TableHead className="hidden md:table-cell">{t("Suitable Crops")}</TableHead>
              <TableHead className="hidden lg:table-cell">{t("Application Note")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {FERTILIZERS.map((f) => (
              <TableRow key={f.name}>
                <TableCell className="font-medium">
                  <span className="flex items-center gap-2">
                    <FlaskConical className="size-4 text-primary" />
                    {f.name}
                  </span>
                </TableCell>
                <TableCell>{f.nutrient}</TableCell>
                <TableCell className="font-medium text-forest">{f.dose}</TableCell>
                <TableCell className="hidden md:table-cell">{f.crops}</TableCell>
                <TableCell className="hidden lg:table-cell text-muted-foreground">
                  {f.note}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <Card className="mt-4 gap-0 bg-pale/60 p-4 text-sm">
        {t(
          "\ud83d\udca1 Doses shown are general guidance. Soil Health Card results and Krushi Adhikari advice take priority.",
        )}
      </Card>
    </>
  );
}

const ARTICLE_CATS = [
  "All",
  "Crop Guides",
  "Pest Management",
  "Fertilizers",
  "Pesticides",
  "Soil Health",
  "Irrigation",
  "Organic Farming",
  "Government Programs",
];

export function LibraryPage() {
  const { bookmarks, toggleBookmark } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [open, setOpen] = useState<(typeof ARTICLES)[number] | null>(null);
  const list = ARTICLES.filter(
    (a) =>
      (cat === "All" || a.category === cat) &&
      (a.title + a.excerpt).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title={t("Knowledge Library")}
        subtitle={t("Practical guides written for Indian field conditions.")}
        breadcrumb={["Dashboard", "Knowledge Library"]}
      />
      <Card className="mb-4 gap-0 p-4">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search articles")}
            className="pl-9"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {ARTICLE_CATS.map((c) => (
            <Button
              key={c}
              size="sm"
              variant={cat === c ? "default" : "outline"}
              className="rounded-full"
              onClick={() => setCat(c)}
            >
              {c}
            </Button>
          ))}
        </div>
      </Card>
      {list.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={t("No articles found")}
          desc={t("Try another keyword or category.")}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {list.map((a) => (
            <Card key={a.id} className="hover-lift gap-0 p-5">
              <div className="flex items-center justify-between">
                <Badge variant="secondary">{a.category}</Badge>
                <button onClick={() => toggleBookmark(a.id)} aria-label={t("Bookmark")}>
                  <Bookmark
                    className={`size-4 ${bookmarks.includes(a.id) ? "fill-primary text-primary" : "text-muted-foreground"}`}
                  />
                </button>
              </div>
              <h3 className="mt-3 font-semibold">{t(a.title)}</h3>
              <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{a.excerpt}</p>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{a.read}</span>
                <Button size="sm" variant="outline" onClick={() => setOpen(a)}>
                  {t("Read Article")}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={!!open} onOpenChange={() => setOpen(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{open?.title}</DialogTitle>
          </DialogHeader>
          <Badge variant="secondary" className="w-fit">
            {open?.category}
          </Badge>
          <p className="text-sm text-muted-foreground">{open?.excerpt}</p>
          <Separator />
          <div className="space-y-3 text-sm">
            <p>
              <b>{t("Why it happens:")}</b>{" "}
              {t(
                "Field symptoms usually appear from a combination of nutrient availability, soil moisture and pest pressure. Confirm the cause before spending on inputs.",
              )}
            </p>
            <p>
              <b>{t("What to check first:")}</b>{" "}
              {t(
                "Inspect 10 random plants across the affected patch, note leaf position of symptoms, check soil moisture at 15 cm depth and recall the last fertilizer or spray applied.",
              )}
            </p>
            <p>
              <b>{t("Recommended practice:")}</b>{" "}
              {t(
                "Follow the Soil Health Card dose, split nitrogen applications, maintain field drainage and use protective sprays only at economic threshold levels.",
              )}
            </p>
            <p>
              <b>{t("When to consult:")}</b>{" "}
              {t(
                "If symptoms spread beyond 10% of the plot within a week, submit a query with photographs to your Krushi Adhikari.",
              )}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SimpleTabsPage({
  title,
  subtitle,
  tabs,
}: {
  title: string;
  subtitle: string;
  tabs: { value: string; label: string; content: React.ReactNode }[];
}) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} breadcrumb={["Dashboard", title]} />
      <Tabs defaultValue={tabs[0]?.value ?? ""}>
        <TabsList className="flex-wrap">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {t(tab.label)}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((t) => (
          <TabsContent key={t.value} value={t.value} className="mt-4">
            {t.content}
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

export const sharedIcons = { Bell, Landmark, ShoppingBag };

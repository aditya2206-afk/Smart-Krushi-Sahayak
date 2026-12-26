import { useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw, Search, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, PageHeader, SectionCard } from "@/components/skl/common";
import { useStore } from "@/lib/skl/store";
import {
  getMandiFilters,
  getMandiLatestUpdate,
  getMandiPrices,
  getMandiPriceHistory,
  mandiErrorMessage,
  type MandiFilters,
  type MandiLatestUpdate,
  type MandiPrice,
} from "@/lib/skl/mandi";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function price(value: string | number | null): string {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number) ? `₹${number.toLocaleString("en-IN")}` : "—";
}

function dateLabel(value: string | null, locale: string, unavailable: string): string {
  if (!value) return unavailable;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });
}

export function MandiPricesPage() {
  const { t, lang } = useStore();
  const [filters, setFilters] = useState<MandiFilters | null>(null);
  const [latest, setLatest] = useState<MandiLatestUpdate | null>(null);
  const [rows, setRows] = useState<MandiPrice[]>([]);
  const [history, setHistory] = useState<MandiPrice[]>([]);
  const [district, setDistrict] = useState("All");
  const [market, setMarket] = useState("All");
  const [commodity, setCommodity] = useState("All");
  const [variety, setVariety] = useState("All");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("arrivalDate");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dateLocale = lang === "mr" ? "mr-IN" : lang === "hi" ? "hi-IN" : "en-IN";
  const notAvailable = t("Not available");

  async function loadPrices(): Promise<string | null> {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        state: "Maharashtra",
        page: String(page),
        limit: "25",
        sortBy,
      });
      if (district !== "All") params.set("district", district);
      if (market !== "All") params.set("market", market);
      if (commodity !== "All") params.set("commodity", commodity);
      if (variety !== "All") params.set("variety", variety);
      if (search.trim()) {
        const searchTerm = search.trim().toLocaleLowerCase();
        const canonicalCommodity = filters?.commodities.find(
          (value) =>
            value.toLocaleLowerCase() === searchTerm ||
            t(value).toLocaleLowerCase() === searchTerm,
        );
        params.set("commodity", canonicalCommodity ?? search.trim());
      }
      const response = await getMandiPrices(params);
      setRows(response.data);
      setPagination(response.pagination);
      return null;
    } catch (err) {
      const message = mandiErrorMessage(err);
      console.error("Failed to load Mandi prices", { message });
      setError(message);
      return message;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void Promise.all([getMandiFilters(), getMandiLatestUpdate()])
      .then(([filterData, latestData]) => {
        setFilters(filterData);
        setLatest(latestData);
      })
      .catch((err) => {
        const message = mandiErrorMessage(err);
        console.error("Failed to load Mandi metadata", { message });
        setError(message);
      });
  }, []);

  async function refreshMandiData() {
    setRefreshing(true);
    setError(null);
    const [priceError, filterError, latestError] = await Promise.all([
      loadPrices(),
      getMandiFilters()
        .then((data) => {
          setFilters(data);
          return null;
        })
        .catch((err: unknown) => {
          const message = mandiErrorMessage(err);
          console.error("Failed to refresh Mandi filters", { message });
          return message;
        }),
      getMandiLatestUpdate()
        .then((data) => {
          setLatest(data);
          return null;
        })
        .catch((err: unknown) => {
          const message = mandiErrorMessage(err);
          console.error("Failed to refresh Mandi metadata", { message });
          return message;
        }),
    ]);
    setError([priceError, filterError, latestError].filter(Boolean).join(" ") || null);
    setRefreshing(false);
  }

  useEffect(() => {
    void loadPrices();
  }, [district, market, commodity, variety, sortBy, page]);

  useEffect(() => {
    if (rows.length === 0) {
      setHistory([]);
      return;
    }
    const selected = rows[0];
    if (!selected) {
      setHistory([]);
      return;
    }
    void getMandiPriceHistory(selected.commodity, selected.market, selected.district ?? undefined)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [rows]);

  const chartData = useMemo(
    () => history.map((row) => ({
      date: dateLabel(row.arrivalDate, dateLocale, notAvailable),
      modal: row.modalPrice === null ? null : Number(row.modalPrice),
    })),
    [history, dateLocale, notAvailable],
  );

  const indiaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const latestMaharashtraDate = latest?.latestMaharashtraReportingDate
    ? new Date(latest.latestMaharashtraReportingDate).toISOString().slice(0, 10)
    : null;
  const showingHistoricalFallback =
    Boolean(latestMaharashtraDate) && latestMaharashtraDate !== indiaToday;

  return (
    <>
      <PageHeader
        title={t("Mandi Bhav")}
        subtitle={t("Latest available reported wholesale market prices from Maharashtra (not live)")}
        breadcrumb={[t("Dashboard"), t("Mandi Bhav")]}
      />

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <Card className="gap-0 p-4">
          <p className="text-xs text-muted-foreground">{t("State")}</p>
          <p className="font-semibold">{t("Maharashtra")}</p>
        </Card>
        <Card className="gap-0 p-4">
          <p className="text-xs text-muted-foreground">{t("Official source")}</p>
          <p className="font-semibold">{latest?.sourceName ?? t("AGMARKNET-derived data from data.gov.in")}</p>
        </Card>
        <Card className="gap-0 p-4">
          <p className="text-xs text-muted-foreground">{t("Latest Maharashtra reporting date")}</p>
          <p className="font-semibold">{dateLabel(latest?.latestMaharashtraReportingDate ?? null, dateLocale, notAvailable)}</p>
        </Card>
        <Card className="gap-0 p-4">
          <p className="text-xs text-muted-foreground">{t("Last successful import")}</p>
          <p className="font-semibold">{latest?.latestSuccessfulImportAt ? dateLabel(latest.latestSuccessfulImportAt, dateLocale, notAvailable) : notAvailable}</p>
        </Card>
      </div>

      {showingHistoricalFallback ? (
        <Card className="mb-4 gap-0 border-amber-300 bg-amber-50 p-4 text-sm">
          {t("Today's Mandi prices are not yet available. Showing the latest available Maharashtra prices from")}{" "}
          {latestMaharashtraDate ? dateLabel(latestMaharashtraDate, dateLocale, notAvailable) : notAvailable}.
        </Card>
      ) : null}

      <Card className="mb-4 gap-0 p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <Select value={district} onValueChange={(value) => { setDistrict(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder={t("District")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">{t("All Districts")}</SelectItem>
              {(filters?.districts ?? []).map((value) => <SelectItem key={value} value={value}>{t(value)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={market} onValueChange={(value) => { setMarket(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder={t("Market/APMC")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">{t("All Markets")}</SelectItem>
              {(filters?.markets ?? []).map((value) => <SelectItem key={value} value={value}>{t(value)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={commodity} onValueChange={(value) => { setCommodity(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder={t("Crop/commodity")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">{t("All Crops")}</SelectItem>
              {(filters?.commodities ?? []).map((value) => <SelectItem key={value} value={value}>{t(value)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={variety} onValueChange={(value) => { setVariety(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder={t("Variety")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">{t("All Varieties")}</SelectItem>
              {(filters?.varieties ?? []).map((value) => <SelectItem key={value} value={value}>{t(value)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={(value) => { setSortBy(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder={t("Latest reporting date")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="arrivalDate">{t("Latest reporting date")}</SelectItem>
              <SelectItem value="modalPrice">{t("Modal price: high first")}</SelectItem>
              <SelectItem value="minPrice">{t("Minimum price: high first")}</SelectItem>
              <SelectItem value="maxPrice">{t("Maximum price: high first")}</SelectItem>
              <SelectItem value="commodity">{t("Crop name")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label={t("Search crop")} value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { setCommodity("All"); setPage(1); void loadPrices(); } }} placeholder={t("Search crop")} className="pl-9" />
          </div>
          <Button variant="outline" disabled={refreshing || loading} onClick={() => void refreshMandiData()}>
            <RefreshCw className={`mr-2 size-4 ${refreshing ? "animate-spin" : ""}`} />{t("Refresh")}
          </Button>
        </div>
      </Card>

      <p className="mb-4 text-sm text-muted-foreground">
        {t("Prices are based on the latest available official market report.")} {t("Reporting dates may differ by market.")}
        {" "}{t("These are indicative reported wholesale prices; actual transaction prices can vary.")} {t("This page does not show real-time prices.")}
      </p>

      {error ? (
        <Card className="mb-4 p-5">
          <p className="font-semibold text-destructive">{t("Mandi data unavailable")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t(error)}</p>
          <Button className="mt-3" variant="outline" onClick={() => void refreshMandiData()}>{t("Try again")}</Button>
        </Card>
      ) : null}

      <SectionCard title={t("Reported Mandi Prices")} desc={t("Actual reporting date and source units are shown with each observation.")}>
        {loading ? (
          <div className="p-6 text-sm text-muted-foreground">{t("Loading mandi prices...")}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={TrendingUp} title={t("No mandi price records are currently available for these filters.")} desc={t("Try another district, market, crop or variety.")} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Crop / variety")}</TableHead>
                  <TableHead>{t("Market / district")}</TableHead>
                  <TableHead>{t("Minimum price")}</TableHead>
                  <TableHead>{t("Maximum price")}</TableHead>
                  <TableHead>{t("Modal price")}</TableHead>
                  <TableHead>{t("Reporting date")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">
                      {t(row.commodity)}
                      {row.variety ? <span className="block text-xs text-muted-foreground">{t(row.variety)}</span> : null}
                    </TableCell>
                    <TableCell>{t(row.market)}<span className="block text-xs text-muted-foreground">{row.district ? t(row.district) : t("District unavailable")}</span></TableCell>
                    <TableCell>{price(row.minPrice)}</TableCell>
                    <TableCell>{price(row.maxPrice)}</TableCell>
                    <TableCell className="font-semibold text-forest">{price(row.modalPrice)}</TableCell>
                    <TableCell>
                      {dateLabel(row.arrivalDate, dateLocale, notAvailable)}
                      <span className="block text-xs text-muted-foreground">{row.unit ? t(row.unit) : t("Unit not specified")}</span>
                      <span className="block text-xs text-muted-foreground">
                        {row.officialVerifiedAt
                          ? t("Live-verified official API record")
                          : t("Older record — individual source provenance not independently verified")}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t p-4 text-sm">
            <span>{t("Page")} {pagination.page} {t("out of")} {pagination.totalPages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{t("Previous")}</Button>
              <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>{t("Next")}</Button>
            </div>
          </div>
        ) : null}
      </SectionCard>

      {history.length > 1 && history[0] ? (
        <SectionCard title={t("Price history")} desc={`${t(history[0].commodity)} · ${t(history[0].market)}`}>
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="modal" name={t("Modal price")} stroke="#2f7d32" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      ) : null}

      <Card className="mt-4 gap-0 p-4 text-xs text-muted-foreground">
        {t("Source: Directorate of Marketing and Inspection (DMI), Ministry of Agriculture and Farmers Welfare, Government of India. AGMARKNET-derived data. Published under Government Open Data License – India.")}
        <a className="ml-2 inline-flex items-center text-forest underline" href={latest?.sourceUrl ?? "https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi"} target="_blank" rel="noreferrer">
          {t("Official source")} <ExternalLink className="ml-1 size-3" />
        </a>
        {" · "}
        <a className="text-forest underline" href="https://data.gov.in/Godl" target="_blank" rel="noreferrer">{t("Government Open Data License – India")}</a>
      </Card>
    </>
  );
}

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
import {
  getMandiFilters,
  getMandiLatestUpdate,
  getMandiPrices,
  getMandiPriceHistory,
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

function dateLabel(value: string | null): string {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function MandiPricesPage() {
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
  const [error, setError] = useState<string | null>(null);

  async function loadPrices() {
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
      if (search.trim()) params.set("commodity", search.trim());
      const response = await getMandiPrices(params);
      setRows(response.data);
      setPagination(response.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load mandi prices.");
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
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load mandi metadata."));
  }, []);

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
      date: dateLabel(row.arrivalDate),
      modal: row.modalPrice === null ? null : Number(row.modalPrice),
    })),
    [history],
  );

  return (
    <>
      <PageHeader
        title="Mandi Bhav"
        subtitle="Latest available reported wholesale market prices from Maharashtra (not live)"
        breadcrumb={["Dashboard", "Mandi Bhav"]}
      />

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <Card className="gap-0 p-4">
          <p className="text-xs text-muted-foreground">State</p>
          <p className="font-semibold">Maharashtra</p>
        </Card>
        <Card className="gap-0 p-4">
          <p className="text-xs text-muted-foreground">Latest reporting date</p>
          <p className="font-semibold">{dateLabel(latest?.latestSourceReportingDate ?? null)}</p>
        </Card>
        <Card className="gap-0 p-4">
          <p className="text-xs text-muted-foreground">Last successful import</p>
          <p className="font-semibold">{latest?.latestSuccessfulImportAt ? dateLabel(latest.latestSuccessfulImportAt) : "Not available"}</p>
        </Card>
      </div>

      <Card className="mb-4 gap-0 p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <Select value={district} onValueChange={(value) => { setDistrict(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="District" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Districts</SelectItem>
              {(filters?.districts ?? []).map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={market} onValueChange={(value) => { setMarket(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Market/APMC" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Markets</SelectItem>
              {(filters?.markets ?? []).map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={commodity} onValueChange={(value) => { setCommodity(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Crop/commodity" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Crops</SelectItem>
              {(filters?.commodities ?? []).map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={variety} onValueChange={(value) => { setVariety(value); setPage(1); }}>
            <SelectTrigger><SelectValue placeholder="Variety" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Varieties</SelectItem>
              {(filters?.varieties ?? []).map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger><SelectValue placeholder="Sort" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="arrivalDate">Latest reporting date</SelectItem>
              <SelectItem value="modalPrice">Modal price: high first</SelectItem>
              <SelectItem value="minPrice">Minimum price: high first</SelectItem>
              <SelectItem value="maxPrice">Maximum price: high first</SelectItem>
              <SelectItem value="commodity">Crop name</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { setCommodity("All"); setPage(1); void loadPrices(); } }} placeholder="Search crop" className="pl-9" />
          </div>
          <Button variant="outline" onClick={() => void loadPrices()}><RefreshCw className="mr-2 size-4" />Refresh</Button>
        </div>
      </Card>

      <p className="mb-4 text-sm text-muted-foreground">
        Prices are based on the latest available official market report. Reporting dates may differ by market.
        These are indicative reported wholesale prices; actual transaction prices can vary. This page does not show real-time prices.
      </p>

      {error ? (
        <Card className="mb-4 p-5">
          <p className="font-semibold text-destructive">Mandi source unavailable or import failed</p>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          <Button className="mt-3" variant="outline" onClick={() => void loadPrices()}>Try again</Button>
        </Card>
      ) : null}

      <SectionCard title="Reported Mandi Prices" desc="Actual reporting date and source units are shown with each observation.">
        {loading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading mandi prices...</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={TrendingUp} title="No mandi price records are currently available for these filters." desc="Try another district, market, crop or variety." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Crop / variety</TableHead>
                  <TableHead>Market / district</TableHead>
                  <TableHead>Minimum</TableHead>
                  <TableHead>Maximum</TableHead>
                  <TableHead>Modal</TableHead>
                  <TableHead>Reporting date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">
                      {row.commodity}
                      {row.variety ? <span className="block text-xs text-muted-foreground">{row.variety}</span> : null}
                    </TableCell>
                    <TableCell>{row.market}<span className="block text-xs text-muted-foreground">{row.district ?? "District unavailable"}</span></TableCell>
                    <TableCell>{price(row.minPrice)}</TableCell>
                    <TableCell>{price(row.maxPrice)}</TableCell>
                    <TableCell className="font-semibold text-forest">{price(row.modalPrice)}</TableCell>
                    <TableCell>{dateLabel(row.arrivalDate)}<span className="block text-xs text-muted-foreground">{row.unit ? row.unit : "Unit not specified"}</span></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t p-4 text-sm">
            <span>Page {pagination.page} of {pagination.totalPages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          </div>
        ) : null}
      </SectionCard>

      {history.length > 1 && history[0] ? (
        <SectionCard title="Historical price trend" desc={`${history[0].commodity} at ${history[0].market}`}>
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="modal" name="Modal price" stroke="#2f7d32" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      ) : null}

      <Card className="mt-4 gap-0 p-4 text-xs text-muted-foreground">
        Source: Directorate of Marketing and Inspection (DMI), Ministry of Agriculture and Farmers Welfare, Government of India. AGMARKNET-derived data. Published under Government Open Data License – India.
        <a className="ml-2 inline-flex items-center text-forest underline" href={latest?.sourceUrl ?? "https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi"} target="_blank" rel="noreferrer">
          Official source <ExternalLink className="ml-1 size-3" />
        </a>
        {" · "}
        <a className="text-forest underline" href="https://data.gov.in/Godl" target="_blank" rel="noreferrer">Government Open Data License – India</a>
      </Card>
    </>
  );
}

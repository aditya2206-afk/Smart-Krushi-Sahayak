import { useEffect, useRef, useState, type ComponentType } from "react";
import { Link } from "@tanstack/react-router";
import {
  Bookmark,
  Building2,
  Clock3,
  ExternalLink,
  Landmark,
  LoaderCircle,
  MapPin,
  Navigation,
  Phone,
  Search,
  LocateFixed,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/skl/common";
import { useStore } from "@/lib/skl/store";
import { SCHEMES } from "@/lib/skl/data";
import {
  fetchPublicSchemes,
  fetchEligibleSchemes,
  fetchSavedSchemes,
  removeSavedScheme,
  saveScheme,
  type ApplicationStatus,
  type GovernmentScheme,
} from "@/lib/skl/schemes";
import { formatLocalizedDateLabel, formatT, t, translate } from "@/lib/skl/i18n";
import {
  getNearbyServices,
  NearbyServicesError,
  SERVICE_CATEGORIES,
  type NearbyService,
  type ServiceCategory,
} from "@/lib/skl/nearbyServices";
import {
  reverseGeocodeLocation,
  searchWeatherLocations,
  type GeocodingResult,
} from "@/lib/skl/weather";
import {
  clearManualLocation,
  isPoorLocationAccuracy,
  isMaharashtraLocation,
  isValidCoordinates,
  loadManualLocation,
  LocationDetectionError,
  requestFreshPosition,
  saveManualLocation,
  type NearbyLocation,
} from "@/lib/skl/location";

const FILTERS = [
  "All",
  "Central Government",
  "Maharashtra Government",
  "Crop",
  "Farmer Category",
  "Subsidy",
  "Insurance",
  "Loan",
  "Equipment",
];

function LegacySchemesPage() {
  const { savedSchemes, toggleScheme } = useStore();
  const [f, setF] = useState("All");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<(typeof SCHEMES)[number] | null>(null);

  const list = SCHEMES.filter(
    (s) =>
      (f === "All" || s.gov === f || s.category === f) &&
      (s.name + s.desc + s.benefit).toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <>
      <PageHeader
        title={t("Government Schemes")}
        subtitle={t("Central and Maharashtra schemes with eligibility, benefits and deadlines.")}
        breadcrumb={["Dashboard", "Government Schemes"]}
      />
      <Card className="mb-4 gap-0 p-4">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search schemes")}
            className="pl-9"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {FILTERS.map((x) => (
            <Button
              key={x}
              size="sm"
              variant={f === x ? "default" : "outline"}
              className="rounded-full"
              onClick={() => setF(x)}
            >
              {x}
            </Button>
          ))}
        </div>
      </Card>

      {list.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title={t("No schemes found")}
          desc={t("Try a different filter or keyword.")}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => (
            <Card key={s.id} className="hover-lift gap-0 p-5">
              <div className="flex items-start justify-between gap-2">
                <Badge variant="secondary">{s.gov}</Badge>
                <button
                  onClick={() => {
                    toggleScheme(s.id);
                    toast.success(t(savedSchemes.includes(s.id) ? "Removed from saved" : "Scheme saved"));
                  }}
                  aria-label={t("Save scheme")}
                >
                  <Bookmark
                    className={`size-4 ${savedSchemes.includes(s.id) ? "fill-primary text-primary" : "text-muted-foreground"}`}
                  />
                </button>
              </div>
              <h3 className="mt-3 font-semibold">{s.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(s.desc)}</p>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div>
                  <dt className="inline text-xs text-muted-foreground">{t("Eligibility:")} </dt>
                  <dd className="inline">{s.eligibility}</dd>
                </div>
                <div>
                  <dt className="inline text-xs text-muted-foreground">{t("Benefit:")} </dt>
                  <dd className="inline font-medium text-forest">{s.benefit}</dd>
                </div>
                <div>
                  <dt className="inline text-xs text-muted-foreground">{t("Deadline:")} </dt>
                  <dd className="inline">{s.deadline}</dd>
                </div>
              </dl>
              <div className="mt-4 flex gap-2">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => setOpen(s)}>
                  {t("Learn More")}
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    toggleScheme(s.id);
                    toast.success(t("Saved to your schemes"));
                  }}
                >
                  {t(savedSchemes.includes(s.id) ? "Saved" : "Save Scheme")}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!open} onOpenChange={() => setOpen(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{open?.name}</DialogTitle>
          </DialogHeader>
          {open && (
            <div className="space-y-3 text-sm">
              <Badge variant="secondary">
                {open.gov} • {open.category}
              </Badge>
              <p>{t(open.desc)}</p>
              <p>
                <b>{t("Eligibility:")}</b> {open.eligibility}
              </p>
              <p>
                <b>{t("Benefit:")}</b> {open.benefit}
              </p>
              <p>
                <b>{t("Required documents:")}</b>{" "}
                {t("Aadhaar, 7/12 extract, bank passbook, passport photo.")}
              </p>
              <p>
                <b>{t("Application deadline:")}</b> {open.deadline}
              </p>
              <Button
                className="w-full gap-2"
                onClick={() => toast.info(t("Official portal link opens in the live version."))}
              >
                <ExternalLink className="size-4" /> {t("Apply on Official Portal")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SchemesPage() {
  const { lang } = useStore();
  const localize = (value: string) => translate(lang, value);
  const localizeSchemeText = (
    scheme: GovernmentScheme,
    field: "name" | "description",
    value: string,
  ) => {
    const mapped = field === "name"
      ? scheme.nameTranslations?.[lang]
      : scheme.descriptionTranslations?.[lang];
    return mapped || localize(value);
  };
  const localizeSchemeList = (
    scheme: GovernmentScheme,
    field: "benefits" | "eligibility" | "applicationSteps",
    values: string[],
  ) => {
    const translations = field === "benefits"
      ? scheme.benefitsTranslations?.[lang]
      : field === "eligibility"
        ? scheme.eligibilityTranslations?.[lang]
        : scheme.applicationStepsTranslations?.[lang];
    if (translations && translations.length === values.length) return translations;
    return values.map(localize);
  };
  const [schemes, setSchemes] = useState<GovernmentScheme[]>([]);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [open, setOpen] = useState<GovernmentScheme | null>(null);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<"ALL" | "CENTRAL" | "MAHARASHTRA">("ALL");
  const [category, setCategory] = useState("All Schemes");
  const [status, setStatus] = useState<ApplicationStatus | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [discoveryActive, setDiscoveryActive] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [district, setDistrict] = useState("");
  const [landholding, setLandholding] = useState("");
  const [crop, setCrop] = useState("");
  const [irrigation, setIrrigation] = useState("");
  const [farmerType, setFarmerType] = useState("");
  const [eligibleResults, setEligibleResults] = useState<Array<{ scheme: GovernmentScheme; result: string; reasons: string[] }>>([]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      if (showSaved) {
        const saved = await fetchSavedSchemes();
        setSchemes(saved);
        setSavedIds(saved.map((scheme) => scheme.id));
        setPages(1);
      } else {
        const params: {
          search?: string;
          level?: "CENTRAL" | "MAHARASHTRA";
          category?: string;
          status?: ApplicationStatus;
          page: number;
          limit: number;
        } = { page, limit: 12 };
        if (level !== "ALL") params.level = level;
        if (category !== "All Schemes") params.category = category;
        if (status !== "ALL") params.status = status;
        if (query.trim() && lang === "en") params.search = query.trim();
        if (query.trim() && lang !== "en") {
          params.page = 1;
          params.limit = 100;
          const firstPage = await fetchPublicSchemes(params);
          const allSchemes = [...firstPage.schemes];
          for (let nextPage = 2; nextPage <= firstPage.pagination.pages; nextPage++) {
            const result = await fetchPublicSchemes({ ...params, page: nextPage });
            allSchemes.push(...result.schemes);
          }
          const needle = query.trim().toLocaleLowerCase();
          const filtered = allSchemes.filter((scheme) =>
            [
              scheme.name,
              scheme.officialName ?? "",
              scheme.shortDescription,
              scheme.fullDescription,
              scheme.departmentName,
              ...scheme.categories,
              ...scheme.benefits,
              ...scheme.eligibility,
            ].some((value) => localize(value).toLocaleLowerCase().includes(needle)),
          );
          setSchemes(filtered.slice((page - 1) * 12, page * 12));
          setPages(Math.max(1, Math.ceil(filtered.length / 12)));
        } else {
          params.page = page;
          params.limit = 12;
          const result = await fetchPublicSchemes(params);
          setSchemes(result.schemes);
          setPages(result.pagination.pages);
        }
        const saved = await fetchSavedSchemes();
        setSavedIds(saved.map((scheme) => scheme.id));
      }
    } catch {
      setError(t("Could not load government schemes."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!discoveryActive) void load();
  }, [query, level, category, status, page, showSaved, lang, discoveryActive]);

  async function toggleSaved(scheme: GovernmentScheme) {
    try {
      if (savedIds.includes(scheme.id)) {
        await removeSavedScheme(scheme.id);
        setSavedIds((ids) => ids.filter((id) => id !== scheme.id));
        if (showSaved) setSchemes((items) => items.filter((item) => item.id !== scheme.id));
        toast.success(t("Removed from saved"));
      } else {
        await saveScheme(scheme.id);
        setSavedIds((ids) => [...ids, scheme.id]);
        toast.success(t("Scheme saved"));
      }
    } catch (cause) {
      toast.error(t("Could not update saved schemes."));
    }
  }

  async function findSuitableSchemes() {
    try {
      const filters: Parameters<typeof fetchEligibleSchemes>[0] = {};
      if (district) filters.district = district;
      if (landholding) filters.landholding = Number(landholding);
      if (crop) filters.crops = [crop];
      if (irrigation) filters.irrigation = irrigation;
      if (farmerType) filters.farmerType = farmerType;
      const results = await fetchEligibleSchemes(filters);
      setEligibleResults(results);
      setDiscoveryActive(true);
      setFinderOpen(false);
      setSchemes(results.map((item) => item.scheme));
      setPages(1);
      setShowSaved(false);
    } catch (cause) {
      toast.error(t("Could not check eligible schemes."));
    }
  }

  const statusLabel = (value: ApplicationStatus) => {
    const labels: Record<ApplicationStatus, string> = {
      OPEN: "Open",
      CLOSED: "Closed",
      UPCOMING: "Upcoming",
      NOT_CONFIRMED: "Status Not Confirmed",
    };
    return t(labels[value]);
  };
  const applicationMethodLabel = (value: GovernmentScheme["applicationMethod"]) =>
    t({
      ONLINE: "Online application",
      OFFLINE: "Apply in person",
      THROUGH_DEPARTMENT: "Through government department",
      THROUGH_PORTAL: "Through official portal",
    }[value]);
  const eligibilityResultLabel = (value: string) => {
    if (value === "POTENTIALLY_ELIGIBLE") return t("Potentially eligible");
    if (value === "DOES_NOT_APPEAR_TO_MEET_CRITERIA") return t("Does not appear to meet listed criteria");
    return t("More information required");
  };

  return (
    <>
      <PageHeader title={t("Government Schemes")} subtitle={t("Official Maharashtra and Central Government farmer programmes.")} breadcrumb={["Dashboard", "Government Schemes"]} />
      <Card className="mb-4 gap-0 p-4">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setDiscoveryActive(false); }} placeholder={t("Search scheme name, category or benefit")} className="pl-9" />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["ALL", "CENTRAL", "MAHARASHTRA"] as const).map((value) => (
            <Button key={value} size="sm" variant={level === value ? "default" : "outline"} className="rounded-full" onClick={() => { setLevel(value); setPage(1); setDiscoveryActive(false); }}>
              {value === "ALL" ? t("All Schemes") : value === "CENTRAL" ? t("Central Government") : t("Maharashtra Government")}
            </Button>
          ))}
          <Button size="sm" variant={showSaved ? "default" : "outline"} className="rounded-full" onClick={() => { setShowSaved((value) => !value); setDiscoveryActive(false); }}><Bookmark className="mr-1.5 size-3.5" />{t("Saved Schemes")}</Button>
          <Button size="sm" variant="outline" className="rounded-full" onClick={() => setFinderOpen(true)}><LocateFixed className="mr-1.5 size-3.5" />{t("Find Schemes Suitable for Me")}</Button>
          {(["All Schemes", "Financial Assistance", "Crop Insurance", "Agricultural Equipment", "Irrigation and Water Conservation", "Horticulture and Fruit Farming", "Seeds and Crop Development", "Soil Health", "Organic and Natural Farming", "Dairy and Livestock", "Fisheries", "Storage and Warehousing", "Agricultural Marketing", "Farmer Welfare", "Special Category Schemes"] as const).map((value) => (
            <Button key={value} size="sm" variant={category === value ? "secondary" : "ghost"} className="rounded-full" onClick={() => { setCategory(value); setPage(1); setDiscoveryActive(false); }}>{t(value)}</Button>
          ))}
          {(["ALL", "OPEN", "CLOSED", "UPCOMING", "NOT_CONFIRMED"] as const).map((value) => (
            <Button key={value} size="sm" variant={status === value ? "secondary" : "ghost"} className="rounded-full" onClick={() => { setStatus(value); setPage(1); setDiscoveryActive(false); }}>{value === "ALL" ? t("Any Status") : statusLabel(value)}</Button>
          ))}
        </div>
      </Card>

      {loading ? (
        <Card className="grid min-h-52 place-items-center p-6"><LoaderCircle className="size-7 animate-spin text-primary" /></Card>
      ) : error ? (
        <Card className="p-6"><p className="text-sm text-destructive">{error}</p><Button className="mt-3" variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 size-4" />{t("Retry")}</Button></Card>
      ) : schemes.length === 0 ? (
        <EmptyState icon={Landmark} title={t("No schemes found")} desc={t("Try a different filter or keyword.")} />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {schemes.map((scheme) => (
              <Card key={scheme.id} className="hover-lift gap-0 p-5">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="secondary">{scheme.governmentLevel === "CENTRAL" ? t("Central Government") : scheme.governmentLevel === "MAHARASHTRA" ? t("Maharashtra Government") : t("Other")}</Badge>
                  <button onClick={() => void toggleSaved(scheme)} aria-label={t("Save scheme")}><Bookmark className={`size-4 ${savedIds.includes(scheme.id) ? "fill-primary text-primary" : "text-muted-foreground"}`} /></button>
                </div>
                <h3 className="mt-3 font-semibold">{localizeSchemeText(scheme, "name", scheme.name)}</h3>
                {scheme.categories[0] && <p className="mt-1 text-xs text-muted-foreground">{scheme.categories.map(localize).join(" • ")}</p>}
                <p className="mt-2 text-sm text-muted-foreground">{localizeSchemeText(scheme, "description", scheme.shortDescription)}</p>
                {scheme.benefits[0] && <p className="mt-3 text-sm font-medium text-forest">{localizeSchemeList(scheme, "benefits", scheme.benefits)[0]}</p>}
                {eligibleResults.find((item) => item.scheme.id === scheme.id) && (
                  <div className="mt-3 rounded-lg bg-muted/40 p-2 text-xs">
                    <b>{eligibilityResultLabel(eligibleResults.find((item) => item.scheme.id === scheme.id)?.result ?? "")}</b>
                    <p className="mt-1 text-muted-foreground">{eligibleResults.find((item) => item.scheme.id === scheme.id)?.reasons.map(localize).join(" ")}</p>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <Badge variant="outline">{statusLabel(scheme.applicationStatus)}</Badge>
                  {scheme.verificationStatus !== "VERIFIED" && <Badge variant="outline">{t("Needs official review")}</Badge>}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{t("Last verified:")} {formatLocalizedDateLabel(scheme.lastVerifiedAt)}</p>
                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => setOpen(scheme)}>{t("View Scheme Details")}</Button>
                  {scheme.applicationUrl && <Button size="sm" className="flex-1 gap-1" onClick={() => window.open(scheme.applicationUrl!, "_blank", "noopener,noreferrer")}><ExternalLink className="size-3.5" />{t("Apply Now")}</Button>}
                </div>
              </Card>
            ))}
          </div>
          {pages > 1 && <div className="mt-4 flex justify-center gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{t("Previous")}</Button><span className="grid place-items-center px-3 text-sm">{page} / {pages}</span><Button variant="outline" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>{t("Next")}</Button></div>}
        </>
      )}

      <Dialog open={finderOpen} onOpenChange={setFinderOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{t("Find Schemes Suitable for Me")}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="text-sm">{t("District")}</label><Input className="mt-1" value={district} onChange={(event) => setDistrict(event.target.value)} /></div>
            <div><label className="text-sm">{t("Landholding size (hectares)")}</label><Input className="mt-1" type="number" min="0" value={landholding} onChange={(event) => setLandholding(event.target.value)} /></div>
            <div><label className="text-sm">{t("Main crop")}</label><Input className="mt-1" value={crop} onChange={(event) => setCrop(event.target.value)} /></div>
            <div><label className="text-sm">{t("Irrigation availability")}</label><Input className="mt-1" value={irrigation} onChange={(event) => setIrrigation(event.target.value)} /></div>
            <div className="sm:col-span-2"><label className="text-sm">{t("Farmer type")}</label><Input className="mt-1" value={farmerType} onChange={(event) => setFarmerType(event.target.value)} /></div>
          </div>
          <Button className="mt-2" onClick={() => void findSuitableSchemes()}>{t("Check Matching Schemes")}</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={!!open} onOpenChange={() => setOpen(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{open ? localizeSchemeText(open, "name", open.name) : ""}</DialogTitle></DialogHeader>
          {open && <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2"><Badge>{open.governmentLevel === "CENTRAL" ? t("Central Government") : t("Maharashtra Government")}</Badge><Badge variant="outline">{statusLabel(open.applicationStatus)}</Badge>{open.verificationStatus !== "VERIFIED" && <Badge variant="outline">{t("Needs official review")}</Badge>}</div>
            {open.officialName && open.officialName !== open.name && <p className="text-xs text-muted-foreground">{t("Official scheme name:")} {open.officialName}</p>}
            <section><h4 className="font-semibold">{t("What is this scheme?")}</h4><p className="mt-1 text-muted-foreground">{localizeSchemeText(open, "description", open.fullDescription)}</p></section>
            {open.benefits.length > 0 && <section><h4 className="font-semibold">{t("What benefits are available?")}</h4><ul className="mt-1 list-disc pl-5">{localizeSchemeList(open, "benefits", open.benefits).map((item) => <li key={item}>{item}</li>)}</ul></section>}
            {open.eligibility.length > 0 && <section><h4 className="font-semibold">{t("Who can apply?")}</h4><ul className="mt-1 list-disc pl-5">{localizeSchemeList(open, "eligibility", open.eligibility).map((item) => <li key={item}>{item}</li>)}</ul></section>}
            {open.requiredDocuments.length > 0 && <section><h4 className="font-semibold">{t("Which documents are required?")}</h4><ul className="mt-1 list-disc pl-5">{open.requiredDocuments.map((item) => <li key={item}>{localize(item)}</li>)}</ul></section>}
            {open.applicationSteps.length > 0 && <section><h4 className="font-semibold">{t("How can I apply?")}</h4><ol className="mt-1 list-decimal pl-5">{localizeSchemeList(open, "applicationSteps", open.applicationSteps).map((item) => <li key={item}>{item}</li>)}</ol></section>}
            {(open.eligibleStates.length > 0 || open.eligibleDistricts.length > 0 || open.eligibleCrops.length > 0 || open.farmerCategories.length > 0 || open.landholdingRequirements) && <section><h4 className="font-semibold">{t("Regions and farmer groups")}</h4><div className="mt-1 space-y-1 text-muted-foreground">
              {open.eligibleStates.length > 0 && <p><b>{t("Eligible states:")}</b> {open.eligibleStates.map(localize).join(", ")}</p>}
              {open.eligibleDistricts.length > 0 && <p><b>{t("Eligible districts:")}</b> {open.eligibleDistricts.map(localize).join(", ")}</p>}
              {open.eligibleCrops.length > 0 && <p><b>{t("Eligible crops:")}</b> {open.eligibleCrops.map(localize).join(", ")}</p>}
              {open.farmerCategories.length > 0 && <p><b>{t("Farmer categories:")}</b> {open.farmerCategories.map(localize).join(", ")}</p>}
              {open.landholdingRequirements && <p><b>{t("Landholding requirements:")}</b> {localize(open.landholdingRequirements)}</p>}
            </div></section>}
            {(open.applicationStartDate || open.applicationEndDate) && <p><b>{t("Application period:")}</b> {open.applicationStartDate ? formatLocalizedDateLabel(open.applicationStartDate) : "—"} – {open.applicationEndDate ? formatLocalizedDateLabel(open.applicationEndDate) : "—"}</p>}
            <section className="grid gap-2 rounded-lg bg-muted/40 p-3"><p><b>{t("Responsible department:")}</b> {localize(open.departmentName)}</p><p><b>{t("Application method:")}</b> {applicationMethodLabel(open.applicationMethod)}</p><p><b>{t("Source:")}</b> {localize(open.sourceName)}</p><p><b>{t("Last verified:")}</b> {formatLocalizedDateLabel(open.lastVerifiedAt)}</p></section>
            <p className="text-xs text-muted-foreground">{t("Official wording is shown for reference. Translations are provided to help understand the scheme; confirm legal requirements with the responsible department.")}</p>
            <div className="flex flex-wrap gap-2">
              {open.applicationUrl ? <Button onClick={() => window.open(open.applicationUrl!, "_blank", "noopener,noreferrer")}><ExternalLink className="mr-2 size-4" />{t("Apply Now")}</Button> : <Button variant="outline" disabled>{t("Official application link not confirmed")}</Button>}
              <Button variant="outline" onClick={() => window.open(open.informationUrl, "_blank", "noopener,noreferrer")}>{t("Official information")}</Button>
            </div>
          </div>}
        </DialogContent>
      </Dialog>
    </>
  );
}

const RADII = [5, 10, 25] as const;
type RadiusKm = (typeof RADII)[number];

type SelectedLocation = NearbyLocation;

interface NearbyServicesMapProps {
  services: NearbyService[];
  location: SelectedLocation;
  viewCenter: [number, number];
  radiusKm: number;
  selectedServiceId: string | null;
  onSelectService: (service: NearbyService) => void;
}

export function ServicesPage() {
  const [location, setLocation] = useState<SelectedLocation | null>(null);
  const [radius, setRadius] = useState<RadiusKm>(5);
  const [category, setCategory] = useState<ServiceCategory>("all");
  const [services, setServices] = useState<NearbyService[]>([]);
  const [servicesCached, setServicesCached] = useState(false);
  const [cacheAgeSeconds, setCacheAgeSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorStatus, setLoadErrorStatus] = useState<number | null>(null);
  const [retryAfterUntil, setRetryAfterUntil] = useState<number | null>(null);
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [locationQuery, setLocationQuery] = useState("");
  const [districtQuery, setDistrictQuery] = useState("");
  const [talukaQuery, setTalukaQuery] = useState("");
  const [villageQuery, setVillageQuery] = useState("");
  const [locationResults, setLocationResults] = useState<GeocodingResult[]>([]);
  const [searchingLocations, setSearchingLocations] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [coarseLocation, setCoarseLocation] = useState<NearbyLocation | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [viewCenter, setViewCenter] = useState<[number, number]>([0, 0]);
  const [MapComponent, setMapComponent] = useState<ComponentType<NearbyServicesMapProps> | null>(
    null,
  );
  const [mapLoadError, setMapLoadError] = useState(false);
  const [mapLoadAttempt, setMapLoadAttempt] = useState(0);
  const [searchRevision, setSearchRevision] = useState(0);
  const locationRequestId = useRef(0);
  const servicesRequestId = useRef(0);
  const selectedService = services.find((service) => service.id === selectedServiceId) ?? null;
  const selectedLatitude = location?.latitude ?? null;
  const selectedLongitude = location?.longitude ?? null;

  useEffect(() => {
    let active = true;
    import("./NearbyServicesMap")
      .then(({ NearbyServicesMap }) => {
        if (active) {
          setMapComponent(() => NearbyServicesMap);
          setMapLoadError(false);
        }
      })
      .catch(() => {
        if (active) setMapLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [mapLoadAttempt]);

  useEffect(() => {
    const savedLocation = loadManualLocation();
    if (savedLocation) {
      setLocation(savedLocation);
      setViewCenter([savedLocation.latitude, savedLocation.longitude]);
      return;
    }
    setLocation({
      label: "Solapur, Maharashtra, India",
      latitude: 17.6599,
      longitude: 75.9064,
      isCurrentLocation: false,
      source: "default",
      accuracyMeters: null,
    });
    setViewCenter([17.6599, 75.9064]);
  }, []);

  useEffect(() => {
    const query = locationQuery.trim();
    if (query.length < 2) {
      setLocationResults([]);
      setSearchError(null);
      setSearchingLocations(false);
      return;
    }

    let active = true;
    const timeout = window.setTimeout(() => {
      setSearchingLocations(true);
      setSearchError(null);
      void searchWeatherLocations(query)
        .then((results) => {
          if (!active) return;
          setLocationResults(results);
          if (results.length === 0) {
            setSearchError(
              t("No Maharashtra location was found. Check the spelling or select District, Taluka or Village/City."),
            );
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setSearchError(error instanceof Error ? error.message : "Location search failed.");
            setLocationResults([]);
          }
        })
        .finally(() => {
          if (active) setSearchingLocations(false);
        });
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [locationQuery]);

  useEffect(() => {
    if (selectedLatitude === null || selectedLongitude === null) {
      servicesRequestId.current += 1;
      setLoading(false);
      setLoadError(null);
      setLoadErrorStatus(null);
      setRetryAfterUntil(null);
      setServices([]);
      setServicesCached(false);
      setCacheAgeSeconds(0);
      return;
    }

    const controller = new AbortController();
    const requestId = ++servicesRequestId.current;
    let deadlineReached = false;
    let deadlineTimer: number | undefined;
    setLoading(true);
    setLoadError(null);
    setLoadErrorStatus(null);
    setRetryAfterUntil(null);
    setSelectedServiceId(null);
    setServices([]);
    setServicesCached(false);
    setCacheAgeSeconds(0);
    setViewCenter([selectedLatitude, selectedLongitude]);

    const requestDelay = window.setTimeout(() => {
      deadlineTimer = window.setTimeout(() => {
        deadlineReached = true;
        controller.abort();
        if (servicesRequestId.current !== requestId) return;
        setLoadError(
          t("Nearby services are temporarily unavailable. Please try again later."),
        );
        setLoadErrorStatus(504);
        setServices([]);
        setLoading(false);
      }, 30_000);
      void getNearbyServices({
        latitude: selectedLatitude,
        longitude: selectedLongitude,
        radiusKm: radius,
        category,
        signal: controller.signal,
      })
        .then((result) => {
          if (servicesRequestId.current !== requestId) return;
          setServices(result.services);
          setServicesCached(result.cached);
          setCacheAgeSeconds(result.cacheAgeSeconds);
        })
        .catch((error: unknown) => {
          if (deadlineReached) return;
          if (
            (error instanceof Error && error.name === "AbortError") ||
            servicesRequestId.current !== requestId
          ) return;
          const serviceError = error instanceof NearbyServicesError ? error : null;
          const translatedMessage =
            serviceError?.statusCode === 429
              ? t("The map data provider is receiving too many requests. Please wait before searching again.")
              : serviceError?.statusCode === 422
                ? t("Nearby services are only available for locations in Maharashtra, India.")
              : serviceError?.statusCode === 504
                ? t("This search took too long. Try a smaller radius or a specific service category.")
                : t("Nearby services are temporarily unavailable. Please try again later.");
          setLoadError(translatedMessage);
          setLoadErrorStatus(serviceError?.statusCode ?? null);
          if (serviceError?.retryAfterSeconds !== null && serviceError?.retryAfterSeconds !== undefined) {
            setRetryAfterUntil(Date.now() + serviceError.retryAfterSeconds * 1000);
          }
          setServices([]);
        })
        .finally(() => {
          if (deadlineTimer !== undefined) window.clearTimeout(deadlineTimer);
          if (!deadlineReached && servicesRequestId.current === requestId) {
            setLoading(false);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(requestDelay);
      if (deadlineTimer !== undefined) window.clearTimeout(deadlineTimer);
      controller.abort();
      if (servicesRequestId.current === requestId) {
        servicesRequestId.current += 1;
      }
    };
  }, [selectedLatitude, selectedLongitude, radius, category, searchRevision]);

  useEffect(() => {
    if (retryAfterUntil === null) {
      setRetrySeconds(0);
      return;
    }

    const updateCountdown = () =>
      setRetrySeconds(Math.max(0, Math.ceil((retryAfterUntil - Date.now()) / 1000)));
    updateCountdown();
    const interval = window.setInterval(updateCountdown, 250);
    return () => window.clearInterval(interval);
  }, [retryAfterUntil]);

  const chooseLocation = (result: GeocodingResult) => {
    if (!isValidCoordinates(result.latitude, result.longitude)) {
      setSearchError(t("The location service returned invalid coordinates. Please choose another result."));
      return;
    }
    if (!isMaharashtraLocation(result.admin1, result.country)) {
      setSearchError(
        t("Only locations in Maharashtra, India are supported. Please select a Maharashtra location."),
      );
      return;
    }
    const label = [result.name, result.admin2, result.admin1, result.country]
      .filter((part): part is string => Boolean(part))
      .join(", ");
    setLocation({
      label,
      latitude: result.latitude,
      longitude: result.longitude,
      isCurrentLocation: false,
      source: "manual",
      accuracyMeters: null,
    });
    locationRequestId.current += 1;
    const saved = saveManualLocation({
      label,
      latitude: result.latitude,
      longitude: result.longitude,
      isCurrentLocation: false,
      source: "manual",
      accuracyMeters: null,
    });
    setLocating(false);
    setViewCenter([result.latitude, result.longitude]);
    setLocationQuery("");
    setLocationResults([]);
    setSearchError(
      saved ? null : t("Could not save your selected location for the next visit."),
    );
    setLocationError(null);
  };

  const useCurrentLocation = () => {
    setLocationError(null);
    setCoarseLocation(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError(
        t("This browser does not support location access. Search for a location instead."),
      );
      return;
    }
    if (
      typeof window !== "undefined" &&
      !window.isSecureContext &&
      window.location.hostname !== "localhost"
    ) {
      setLocationError(
        t("Current location requires HTTPS on deployed websites. Search for a location instead."),
      );
      return;
    }

    const requestId = ++locationRequestId.current;
    setLocating(true);
    void requestFreshPosition(navigator.geolocation)
      .then(async ({ latitude, longitude, accuracy, timestamp: positionTimestamp }) => {
        if (locationRequestId.current !== requestId) return;
        const timestamp = new Date(positionTimestamp).toISOString();
        console.info("[nearby-services] fresh geolocation received", {
          latitude,
          longitude,
          accuracyMeters: accuracy,
          timestamp,
        });
        const detectedLocation: NearbyLocation = {
          label: `${t("Current location")} (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`,
          latitude,
          longitude,
          isCurrentLocation: true,
          source: "gps",
          accuracyMeters: accuracy,
        };
        let resolved: GeocodingResult | null = null;
        try {
          resolved = await reverseGeocodeLocation(latitude, longitude);
        } catch (error: unknown) {
          if (locationRequestId.current !== requestId) return;
          setLocationError(
            error instanceof Error
              ? error.message
              : t("Could not verify whether the detected location is in Maharashtra."),
          );
          setLocating(false);
          return;
        }
        if (
          !resolved ||
          !isMaharashtraLocation(resolved.admin1, resolved.country)
        ) {
          if (locationRequestId.current !== requestId) return;
          setLocationError(
            t("The detected location is outside Maharashtra, India. Please select a Maharashtra location manually."),
          );
          setLocating(false);
          return;
        }
        const label = [resolved.name, resolved.admin2, resolved.admin1, resolved.country]
          .filter((part): part is string => Boolean(part))
          .join(", ");
        const verifiedLocation = { ...detectedLocation, label };
        if (isPoorLocationAccuracy(accuracy)) {
          setCoarseLocation(verifiedLocation);
          setLocating(false);
          return;
        }
        clearManualLocation();
        setLocation(verifiedLocation);
        setViewCenter([latitude, longitude]);
        setLocationQuery("");
        setLocationResults([]);
        setLocating(false);
      })
      .catch((error: unknown) => {
        if (locationRequestId.current !== requestId) return;
        if (!(error instanceof LocationDetectionError)) {
          setLocationError(t("Could not get your location. Please search manually."));
        } else if (error.failure === "permission-denied") {
          setLocationError(
            t("Location permission was denied. You can still search for a location manually."),
          );
        } else if (error.failure === "position-unavailable") {
          setLocationError(
            t("Your location is unavailable right now. Please try again or search manually."),
          );
        } else if (error.failure === "timeout") {
          setLocationError(
            t("The location request timed out. Please try again or search manually."),
          );
        } else if (error.failure === "invalid-position") {
          setLocationError(
            t("The browser returned invalid coordinates. Search for a location manually."),
          );
        } else {
          setLocationError(t("Could not get your location. Please search manually."));
        }
        setLocating(false);
      });
  };

  const categoryLabel = (value: ServiceCategory) =>
    SERVICE_CATEGORIES.find((item) => item.value === value)?.label ?? value;

  return (
    <>
      <PageHeader
        title={t("Nearby Services")}
        subtitle={t("Find mapped agricultural markets and essential services around your selected location.")}
        breadcrumb={["Dashboard", "Nearby Services"]}
      />

      <Card className="mb-4 gap-4 p-4">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium text-muted-foreground">{t("Selected location")}</p>
            <p className="flex items-start gap-2 text-sm font-semibold">
              <MapPin className="mt-0.5 size-4 shrink-0 text-forest" />
              <span className="break-words">
                {location ? location.label : t("No location selected")}
              </span>
            </p>
            {location ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  location.source === "gps"
                    ? "GPS-detected current location"
                        : location.source === "gps-approximate"
                          ? "Approximate GPS location"
                    : location.source === "manual"
                      ? "Manually selected location"
                      : location.source === "default"
                        ? "Default location"
                      : "Previously detected location (not refreshed)",
                )}
                    {(location.source === "gps" || location.source === "gps-approximate") &&
                      location.accuracyMeters !== null && (
                <> · {formatT("GPS accuracy: about {meters} m", { meters: Math.round(location.accuracyMeters) })}</>
                      )}
              </p>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("Search for a location or use your current location to find nearby services.")}
              </p>
            )}
            {location?.source === "gps" &&
              location.accuracyMeters !== null &&
              isPoorLocationAccuracy(location.accuracyMeters) && (
                <p className="mt-1 text-xs text-amber-700" role="status">
                  {t("GPS accuracy is low. Search manually for a more precise location.")}
                </p>
              )}
          </div>
          {coarseLocation && (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm" role="alert">
              <p className="font-medium">
                {t("GPS accuracy is insufficient for reliable nearby-services results.")}
              </p>
              <p className="mt-1 text-muted-foreground">
                {t("The detected location is approximate. Search manually for the exact village or choose to continue with this approximate location.")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatT("GPS accuracy: about {meters} m", {
                  meters: Math.round(coarseLocation.accuracyMeters ?? 0),
                })}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setCoarseLocation(null);
                    setLocationQuery(
                      coarseLocation.label.startsWith(t("Current location"))
                        ? ""
                        : coarseLocation.label,
                    );
                  }}
                >
                  {t("Search manually")}
                </Button>
                <Button
                  onClick={() => {
                    clearManualLocation();
                    setLocation({ ...coarseLocation, source: "gps-approximate" });
                    setViewCenter([coarseLocation.latitude, coarseLocation.longitude]);
                    setCoarseLocation(null);
                    setLocationError(null);
                  }}
                >
                  {t("Continue with approximate location")}
                </Button>
              </div>
            </div>
          )}
          <Button
            variant="outline"
            className="w-full gap-2 md:w-auto"
            disabled={locating}
            onClick={useCurrentLocation}
          >
            {locating ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <LocateFixed className="size-4" />
            )}
            {t(locating ? "Getting location…" : "Use My Current Location")}
          </Button>
        </div>
        {locationError && (
          <p className="text-sm text-destructive" role="alert">
            {locationError}
          </p>
        )}

        <div className="grid gap-2 md:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("District")}
            </label>
            <Input
              className="mt-1"
              value={districtQuery}
              onChange={(event) => setDistrictQuery(event.target.value)}
              placeholder={t("District")}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("Taluka")}
            </label>
            <Input
              className="mt-1"
              value={talukaQuery}
              onChange={(event) => setTalukaQuery(event.target.value)}
              placeholder={t("Taluka")}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">
              {t("Village / City")}
            </label>
            <Input
              className="mt-1"
              value={villageQuery}
              onChange={(event) => setVillageQuery(event.target.value)}
              placeholder={t("Village / City")}
            />
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => {
            const parts = [
              villageQuery.trim() || talukaQuery.trim() || districtQuery.trim(),
              talukaQuery.trim(),
              districtQuery.trim(),
              "Maharashtra",
              "India",
            ].filter(Boolean);
            const unique = [...new Set(parts)];
            if (unique.length < 2) {
              setSearchError(t("Enter a district, taluka or village/city in Maharashtra."));
              return;
            }
            setLocationQuery(unique.join(", "));
          }}
        >
          {t("Search Maharashtra locations")}
        </Button>
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={locationQuery}
            onChange={(event) => setLocationQuery(event.target.value)}
            placeholder={t("Search village, town, district or city")}
            aria-label={t("Search location")}
            autoComplete="off"
            className="pl-9"
          />
          {searchingLocations && (
            <LoaderCircle className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          )}
          {locationResults.length > 0 && (
            <div className="absolute top-full z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-md border bg-card p-1 shadow-lg">
              {locationResults.map((result) => (
                <button
                  key={`${result.name}-${result.latitude}-${result.longitude}`}
                  type="button"
                  className="w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-pale focus:bg-pale focus:outline-none"
                  onClick={() => chooseLocation(result)}
                >
                  <span className="block font-medium">{result.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {[result.admin2, result.admin1, result.country].filter(Boolean).join(", ")}
                  </span>
                </button>
              ))}
            </div>
          )}
          {searchError && (
            <p className="mt-2 text-sm text-destructive" role="alert">
              {searchError}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">{t("\r\n            Service category\r\n            ")}<select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={category}
              onChange={(event) => {
                const nextCategory = SERVICE_CATEGORIES.find(
                  (item) => item.value === event.target.value,
                );
                if (nextCategory) setCategory(nextCategory.value);
              }}
            >
              {SERVICE_CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="text-sm font-medium">{t("Search radius")}</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {RADII.map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={radius === value ? "default" : "outline"}
                  aria-pressed={radius === value}
                  onClick={() => setRadius(value)}
                >
                  {value} km
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary" className="rounded-full">
            {radius}{t(" km radius\r\n          ")}</Badge>
          {loading && <span>{t("Searching mapped services…")}</span>}
          {!location ? (
            <span>{t("Select a location to search for nearby services.")}</span>
          ) : !loading && !loadError ? (
            <span>{services.length}{t(" mapped services found")}</span>
          ) : null}
          {!loading && !loadError && servicesCached && (
            <Badge variant="outline" className="rounded-full">
              {formatT("Cached results · about {age} old", {
                age:
                  cacheAgeSeconds < 60
                    ? `${cacheAgeSeconds}s`
                    : `${Math.floor(cacheAgeSeconds / 60)}m`,
              })}
            </Badge>
          )}
        </div>
      </Card>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
        <Card className="gap-0 overflow-hidden p-0">
          {mapLoadError ? (
            <div className="grid min-h-[24rem] place-items-center p-6 text-center">
              <div>
                <p className="font-medium">{t("The map could not be loaded.")}</p>
                <Button
                  className="mt-3"
                  variant="outline"
                  onClick={() => {
                    setMapComponent(null);
                    setMapLoadError(false);
                    setMapLoadAttempt((attempt) => attempt + 1);
                  }}
                >
                  <RefreshCw className="size-4" />{t(" Retry map\r\n                ")}</Button>
              </div>
            </div>
          ) : MapComponent && location ? (
            <MapComponent
              services={services}
              location={location}
              viewCenter={viewCenter}
              radiusKm={radius}
              selectedServiceId={selectedServiceId}
              onSelectService={(service) => {
                setSelectedServiceId(service.id);
                setViewCenter([service.latitude, service.longitude]);
              }}
            />
          ) : (
            <div className="grid min-h-[24rem] place-items-center text-sm text-muted-foreground">
              {location ? (
                <span className="flex items-center gap-2">
                  <LoaderCircle className="size-4 animate-spin" />{t(" Loading interactive map…\r\n              ")}</span>
              ) : (
                <p className="px-6 text-center">
                  {t("Choose a location to display the map and search radius.")}
                </p>
              )}
            </div>
          )}
        </Card>

        <section aria-label={t("Nearby service results")} className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-semibold">{t("Nearby services")}</h2>
            {location && !loading && !loadError && (
              <span className="text-xs text-muted-foreground">{services.length}{t(" results")}</span>
            )}
          </div>
          {!location ? (
            <Card className="grid min-h-40 place-items-center p-6 text-center text-sm text-muted-foreground">
              <p>{t("Choose a location to find nearby services.")}</p>
            </Card>
          ) : loading ? (
            <Card className="grid min-h-40 place-items-center gap-2 p-6 text-center text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-forest" />
              <p>{t("Loading mapped services within ")}{radius}{t(" km…")}</p>
            </Card>
          ) : loadError ? (
            <Card className="gap-3 p-5" role="alert">
              <p className="text-sm text-destructive">{loadError}</p>
              {loadErrorStatus === 504 && (
                <p className="text-sm text-muted-foreground">
                  {t("Provider response timed out. Your map location is still available.")}
                </p>
              )}
              <Button
                variant="outline"
                className="w-fit"
                disabled={retrySeconds > 0}
                onClick={() => setSearchRevision((revision) => revision + 1)}
              >
                <RefreshCw className="size-4" />
                {retrySeconds > 0
                  ? formatT("Retry in {seconds}s", { seconds: retrySeconds })
                  : t("Retry search")}
              </Button>
            </Card>
          ) : services.length === 0 ? (
            <Card className="gap-3 p-5 text-sm text-muted-foreground">
              <p>{t("No mapped services found in this area. Try increasing the search radius.")}</p>
              {radius < 25 && (
                <Button
                  className="w-fit"
                  variant="outline"
                  onClick={() => setRadius(radius === 5 ? 10 : 25)}
                >{t("\r\n                  Search ")}{radius === 5 ? "10" : "25"} km
                </Button>
              )}
              {(category === "soil_testing_agriculture_office" ||
                category === "irrigation_water") && (
                <p className="text-xs">{t("\r\n                  OpenStreetMap coverage for this category is limited and relies on specific tags or\r\n                  service names.\r\n                ")}</p>
              )}
            </Card>
          ) : (
            <div className="max-h-[42rem] space-y-3 overflow-y-auto pr-1">
              {services.map((service) => {
                const isSelected = service.id === selectedServiceId;
                const name =
                  service.name || service.categoryLabel || categoryLabel(service.category);
                const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${service.latitude},${service.longitude}`;
                let websiteUrl: string | null = null;
                if (service.website) {
                  try {
                    const candidate = new URL(
                      /^https?:\/\//i.test(service.website)
                        ? service.website
                        : `https://${service.website}`,
                    );
                    if (candidate.protocol === "https:" || candidate.protocol === "http:") {
                      websiteUrl = candidate.toString();
                    }
                  } catch {
                    websiteUrl = null;
                  }
                }
                return (
                  <Card
                    key={service.id}
                    onClick={() => {
                      setSelectedServiceId(service.id);
                      setViewCenter([service.latitude, service.longitude]);
                    }}
                    className={`cursor-pointer gap-3 p-4 transition-colors ${
                      isSelected
                        ? "border-primary bg-pale/50 ring-1 ring-primary/30"
                        : "hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button type="button" className="text-left" aria-pressed={isSelected}>
                          <h3 className="break-words font-semibold">{name}</h3>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {service.categoryLabel || categoryLabel(service.category)}
                          </p>
                        </button>
                      </div>
                      <Badge variant="outline" className="shrink-0 rounded-full">
                        {service.distanceKm.toFixed(1)} km
                      </Badge>
                    </div>
                    {service.address && (
                      <p className="text-sm text-muted-foreground">{service.address}</p>
                    )}
                    <div className="space-y-1 text-sm text-muted-foreground">
                      {service.phone && (
                        <a
                          href={`tel:${service.phone}`}
                          className="flex w-fit items-center gap-2 hover:text-forest"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Phone className="size-3.5" /> {service.phone}
                        </a>
                      )}
                      {service.website &&
                        (websiteUrl ? (
                          <a
                            href={websiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex w-fit items-center gap-2 break-all hover:text-forest"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <ExternalLink className="size-3.5 shrink-0" /> {service.website}
                          </a>
                        ) : (
                          <p className="flex items-center gap-2 break-all">
                            <ExternalLink className="size-3.5 shrink-0" /> {service.website}
                          </p>
                        ))}
                      {service.openingHours && (
                        <p className="flex items-start gap-2">
                          <Clock3 className="mt-0.5 size-3.5 shrink-0" /> {service.openingHours}
                        </p>
                      )}
                      {!service.address &&
                        !service.phone &&
                        !service.website &&
                        !service.openingHours && (
                          <p className="flex items-center gap-2">
                            <Building2 className="size-3.5" />{t(" Contact details not mapped\r\n                          ")}</p>
                        )}
                    </div>
                    <Button asChild size="sm" variant="outline" className="w-full gap-2">
                      <a href={directionsUrl} target="_blank" rel="noopener noreferrer">
                        <Navigation className="size-4" />{t(" Open in Google Maps\r\n                      ")}</a>
                    </Button>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <p className="mt-4 rounded-lg border border-border bg-pale/40 p-3 text-xs leading-relaxed text-muted-foreground">{t("\r\n        © OpenStreetMap contributors. Locations are based on OpenStreetMap data and may be\r\n        incomplete or outdated. Verify details before travelling.\r\n      ")}</p>
      {selectedService && (
        <span className="sr-only" aria-live="polite">{t("\r\n          Selected")}{" "}
          {selectedService.name ||
            selectedService.categoryLabel ||
            categoryLabel(selectedService.category)}
        </span>
      )}
    </>
  );
}

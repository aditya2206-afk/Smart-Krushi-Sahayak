import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ShoppingBag, Store, UserCog, Wheat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { LanguageSelector, Logo } from "@/components/skl/common";
import { OfficerRegisterForm } from "@/components/skl/OfficerRegisterShell";
import {
  dashboardPathForRole,
  friendlyAuthError,
  googleLoginRequest,
  registerRequest,
  type BackendRole,
} from "@/lib/skl/auth";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { useStore } from "@/lib/skl/store";
import { formatT, t } from "@/lib/skl/i18n";
import {
  districtsForState,
  PREFERRED_LANGUAGES,
  STATES_AND_UTS,
} from "@/lib/skl/farmerLocations";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Register — Smart Krushi Sahayak" },
      {
        name: "description",
        content:
          "Create a farmer, produce seller, Krushi Adhikari or buyer account on Smart Krushi Sahayak.",
      },
      { property: "og:title", content: "Register — Smart Krushi Sahayak" },
      {
        property: "og:description",
        content: "Join India's farmer assistance and expert consultation platform.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RegisterPage,
});

type Kind = null | "farmer" | "seller" | "officer" | "buyer";

function RegisterPage() {
  const [kind, setKind] = useState<Kind>(null);
  const [done, setDone] = useState<string | null>(null);
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Logo />
          <div className="flex items-center gap-2">
            <LanguageSelector />
            <Link to="/login">
              <Button variant="outline" size="sm">
                {t("Login")}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10">
        {done ? (
          <Card className="gap-0 p-8 text-center">
            <CheckCircle2 className="mx-auto size-14 text-primary" />
            <h1 className="mt-4 text-2xl font-bold">{t("Registration successful")}</h1>
            <p className="mt-2 text-muted-foreground">{done}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button onClick={() => navigate({ to: "/login" })}>
                {t("Go to Login")}
              </Button>
            </div>
          </Card>
        ) : !kind ? (
          <>
            <h1 className="text-center text-3xl font-bold">{t("Who are you?")}</h1>
            <p className="mt-2 text-center text-muted-foreground">
              {t("Choose your role to start registration. Admin registration is not public.")}
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  k: "farmer" as const,
                  icon: Wheat,
                  title: "Farmer",
                  desc: "Get expert agricultural assistance.",
                },
                {
                  k: "seller" as const,
                  icon: Store,
                  title: "Seller",
                  desc: "Sell agricultural produce and manage orders.",
                },
                {
                  k: "officer" as const,
                  icon: UserCog,
                  title: "Krushi Adhikari",
                  desc: "Answer farmer queries in your district",
                },
                {
                  k: "buyer" as const,
                  icon: ShoppingBag,
                  title: "Buyer",
                  desc: "Buy agricultural produce directly from sellers.",
                },
              ].map((c) => (
                <button
                  key={c.k}
                  onClick={() => setKind(c.k)}
                  className="hover-lift rounded-2xl border bg-card p-6 text-left"
                >
                  <span className="grid size-12 place-items-center rounded-xl bg-pale text-primary">
                    <c.icon className="size-6" />
                  </span>
                  <h2 className="mt-4 font-semibold">{t(c.title)}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{t(c.desc)}</p>
                </button>
              ))}
            </div>
            <Card className="mt-6 gap-0 p-4 text-sm text-muted-foreground">
              {t(
                "\ud83d\udee1 Admin accounts are created internally by the platform team and cannot be registered publicly.",
              )}
            </Card>
          </>
        ) : (
          <>
            <button
              onClick={() => setKind(null)}
              className="mb-4 flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> {t("Change role")}
            </button>
            {kind === "farmer" && <AuthRegisterForm role="FARMER" title={t("Farmer Registration")} onDone={setDone} />}
            {kind === "seller" && <AuthRegisterForm role="SELLER" title={t("Seller Registration")} onDone={setDone} />}
            {kind === "officer" && <OfficerRegisterForm onDone={setDone} />}
            {kind === "buyer" && <AuthRegisterForm role="BUYER" title={t("Buyer Registration")} onDone={setDone} />}
          </>
        )}
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function AuthRegisterForm({
  role,
  title,
  onDone,
}: {
  role: BackendRole;
  title: string;
  onDone: (m: string) => void;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState("");
  const [village, setVillage] = useState("");
  const [district, setDistrict] = useState("");
  const [state, setState] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("");
  const [farmSize, setFarmSize] = useState("");
  const [farmSizeUnit, setFarmSizeUnit] = useState<"Acres" | "Hectares">("Acres");
  const [mainCrops, setMainCrops] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { setSession } = useStore();
  const googleRequestInFlight = useRef(false);

  const authenticateWithGoogle = useCallback(async (credential: string) => {
    if (googleRequestInFlight.current) return;
    googleRequestInFlight.current = true;
    setGoogleLoading(true);
    setError(null);
    try {
      if (role !== "FARMER" && role !== "SELLER" && role !== "BUYER") {
        throw new Error("Only Farmer, Seller, and Buyer accounts can self-register with Google.");
      }
      const result = await googleLoginRequest(credential, role);
      setSession(result.token, result.user);
      if (result.requiresVerification) {
        navigate({ to: "/app/$", params: { _splat: "officer/verification-status" } });
        return;
      }
      toast.success(t("Login successful"));
      navigate({
        to: "/app/$",
        params: { _splat: dashboardPathForRole(result.user.role) },
      });
    } catch (err) {
      setError(friendlyAuthError(err, "Google registration failed. Please try again."));
    } finally {
      googleRequestInFlight.current = false;
      setGoogleLoading(false);
    }
  }, [navigate, role, setSession]);

  const validateAccount = (): boolean => {
    if (!name.trim()) {
      setError("Please enter your full name.");
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return false;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return false;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return false;
    }
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAccount()) return;
    if (role === "FARMER" && step === 1) {
      setError(null);
      setStep(2);
      return;
    }
    const crops = mainCrops.split(",").map((crop) => crop.trim()).filter(Boolean);
    if (role === "FARMER") {
      if (!/^[6-9]\d{9}$/.test(phone.trim())) {
        setError("Enter a valid 10-digit mobile number.");
        return;
      }
      if (!village.trim() || !district.trim() || !state) {
        setError("Please complete your village, district, and state.");
        return;
      }
      if (!preferredLanguage) {
        setError("Please select your preferred language.");
        return;
      }
      const size = Number(farmSize);
      if (
        !Number.isFinite(size) ||
        size <= 0 ||
        size > 100000 ||
        !/^\d+(?:\.\d{1,2})?$/.test(farmSize)
      ) {
        setError("Enter a farm size greater than zero and no more than 100,000.");
        return;
      }
      if (crops.length === 0 || crops.length > 30 || crops.some((crop) => crop.length > 60)) {
        setError("Enter between 1 and 30 main crops, with each crop no longer than 60 characters.");
        return;
      }
    }
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const user = await registerRequest({
        name,
        email,
        password,
        role,
        ...(role === "FARMER"
          ? {
              farmerProfile: {
                phone: phone.trim(),
                village: village.trim(),
                district: district.trim(),
                state,
                preferredLanguage,
                farmSize: `${Number(farmSize)} ${farmSizeUnit}`,
                mainCrops: crops,
              },
            }
          : {}),
      });
      toast.success(t("Registration successful"));
      onDone(`Account created for ${user.email} as ${user.role}. Please login.`);
      navigate({ to: "/login" });
    } catch (err) {
      setError(friendlyAuthError(err, "Registration failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="gap-0 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{title}</h1>
        <Badge variant="outline" className="rounded-full">
          {role}
        </Badge>
      </div>
      {role === "FARMER" ? (
        <div className="mt-5">
          <div className="flex items-center gap-3 text-sm">
            {[1, 2].map((stepNumber) => (
              <div key={stepNumber} className="flex items-center gap-2">
                <span className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${step === stepNumber ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                  {stepNumber}
                </span>
                <span className={step === stepNumber ? "font-medium" : "text-muted-foreground"}>
                  {stepNumber === 1 ? t("Account Information") : t("Farmer Information")}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {step === 1 ? t("Create your account to continue.") : t("Add your contact, location, and farm details.")}
          </p>
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">{t("Admin accounts cannot be registered publicly.")}</p>
      )}
      <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        {role === "FARMER" && step === 2 ? (
          <>
            <Field label={t("Mobile Number")}>
              <Input type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={10} pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
            </Field>
            <Field label={t("State")}>
              <select required value={state} onChange={(e) => { setState(e.target.value); setDistrict(""); }} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                <option value="">{t("Select state or union territory")}</option>
                {STATES_AND_UTS.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
            <Field label={t("District")}>
              {state === "Maharashtra" ? (
                <select required value={district} onChange={(e) => setDistrict(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="">{t("Select district")}</option>
                  {districtsForState(state).map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              ) : (
                <Input required maxLength={120} placeholder={t("Enter district")} value={district} onChange={(e) => setDistrict(e.target.value)} />
              )}
            </Field>
            <Field label={t("Village")}>
              <Input required maxLength={120} autoComplete="address-level3" placeholder={t("Enter village")} value={village} onChange={(e) => setVillage(e.target.value)} />
            </Field>
            <Field label={t("Preferred Language")}>
              <select required value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                <option value="">{t("Select language")}</option>
                {PREFERRED_LANGUAGES.map((item) => <option key={item} value={item}>{t(item)}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-[1fr_125px] gap-3">
              <Field label={t("Farm Size")}>
                <Input type="number" required min="0.01" max="100000" step="0.01" value={farmSize} onChange={(e) => setFarmSize(e.target.value)} />
              </Field>
              <Field label={t("Unit")}>
                <select value={farmSizeUnit} onChange={(e) => setFarmSizeUnit(e.target.value as "Acres" | "Hectares")} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="Acres">{t("Acres")}</option>
                  <option value="Hectares">{t("Hectares")}</option>
                </select>
              </Field>
            </div>
            <Field label={t("Main Crops")}>
              <Input required maxLength={600} placeholder={t("e.g. Cotton, Soybean, Tur")}
                value={mainCrops} onChange={(e) => setMainCrops(e.target.value)} />
              <p className="mt-1 text-xs text-muted-foreground">{t("Enter multiple crops separated by commas.")}</p>
            </Field>
          </>
        ) : (
          <>
            <Field label={t("Full Name")}>
              <Input required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t("Email")}>
              <Input type="email" autoComplete="email" required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t("Password")}>
              <Input type="password" autoComplete="new-password" required minLength={8} maxLength={64} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label={t("Confirm Password")}>
              <Input type="password" autoComplete="new-password" required minLength={8} maxLength={64} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive sm:col-span-2">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          {role === "FARMER" && step === 2 ? (
            <Button type="button" variant="outline" className="h-11" disabled={loading} onClick={() => { setError(null); setStep(1); }}>
              {t("Back")}
            </Button>
          ) : null}
          <Button type="submit" className="h-11 w-full sm:w-auto sm:px-10" disabled={loading}>
            {loading
              ? t("Creating account...")
              : role === "FARMER" && step === 1
                ? t("Continue")
              : formatT("Create {role} Account", {
                  role: t(
                    role === "FARMER"
                      ? "Farmer"
                      : role === "SELLER"
                        ? "Seller"
                        : role === "BUYER"
                          ? "Buyer"
                          : role === "OFFICER"
                            ? "Officer"
                            : "Admin",
                  ),
                })}
          </Button>
        </div>
      </form>
      {role !== "FARMER" || step === 1 ? <>
      <div className="mt-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs font-medium text-muted-foreground">OR</span>
        <div className="h-px flex-1 bg-border" />
      </div>
      {googleLoading ? (
        <Button type="button" className="mt-4 h-11 w-full" disabled>
          Authenticating with Google...
        </Button>
      ) : (
        <div className="mt-4">
          <GoogleSignInButton
            disabled={loading || googleLoading}
            onCredential={(credential) => void authenticateWithGoogle(credential)}
            onError={(message) => setError(message)}
          />
        </div>
      )}
      </> : null}
    </Card>
  );
}

// Legacy mock prototype forms removed: registration now calls POST /api/auth/register.


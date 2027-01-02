import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useCallback, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  ShoppingBag,
  Store,
  UserCog,
  Wheat,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
} from "@/lib/skl/farmerLocations";
import { MAHARASHTRA_DISTRICTS, talukasForDistrict } from "@/lib/skl/maharashtraLocations";

const PRODUCT_CATEGORIES = [
  ["VEGETABLE", "Vegetables"],
  ["FRUIT", "Fruits"],
  ["GRAIN", "Grains"],
  ["PULSE", "Pulses"],
  ["COMMERCIAL_CROP", "Commercial Crops"],
  ["OTHER", "Other"],
] as const;

function FarmerSelect({
  id,
  value,
  placeholder,
  options,
  error,
  onValueChange,
  onBlur,
  className,
}: {
  id: string;
  value: string;
  placeholder: string;
  options: readonly string[];
  error: string;
  onValueChange: (value: string) => void;
  onBlur: () => void;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger
        id={id}
        aria-invalid={Boolean(error)}
        onBlur={onBlur}
        className={`farmer-select-trigger h-10 w-full border bg-background px-3 text-sm ${error ? "border-destructive" : ""} ${className ?? ""}`}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        position="popper"
        sideOffset={4}
        className="farmer-select-content rounded-lg border shadow-soft"
      >
        {options.map((option) => (
          <SelectItem
            key={option}
            value={option}
            className="farmer-select-item cursor-pointer rounded-sm py-2 text-sm"
          >
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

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

function Field({
  label,
  error,
  success,
  required,
  children,
}: {
  label: string;
  error?: string;
  success?: boolean;
  required?: boolean;
  children: React.ReactNode;
}) {
  const renderElement = (element: React.ReactNode): React.ReactNode => {
    if (!React.isValidElement<{ className?: string }>(element)) return element;
    const props = element.props as {
      className?: string;
      type?: string;
    };
    const passwordInput = element.type === PasswordInput;
    const nativeSelect = element.type === "select";
    const farmerSelect = element.type === FarmerSelect;
    const nativeInput = element.type === "input";
    const textarea = element.type === "textarea";
    const needsRightPadding = nativeInput || nativeSelect || textarea || farmerSelect;
    const feedbackClass =
      error
        ? "border-destructive"
        : success
          ? "border-green-600"
          : "";
    const paddingClass =
      passwordInput
        ? ""
        : needsRightPadding
          ? nativeSelect || farmerSelect
            ? "pr-10"
            : "pr-8"
          : "";
    const enhanced = React.cloneElement(element, {
      className: `${props.className ?? ""} ${feedbackClass} ${paddingClass}`.trim(),
      ...(passwordInput
        ? {
            success,
            invalid: Boolean(error),
          }
        : {}),
    });
    const iconRight = passwordInput || nativeSelect || farmerSelect ? "right-2.25" : "right-2";
    const iconTop = textarea ? "top-2.5" : "top-1/2 -translate-y-1/2";
    return (
      <div className="relative">
        {enhanced}
        {error ? (
          <CircleAlert
            aria-hidden="true"
            className={`absolute ${iconRight} ${iconTop} size-4 text-destructive`}
          />
        ) : success ? (
          <CheckCircle2
            aria-hidden="true"
            className={`absolute ${iconRight} ${iconTop} size-4 text-green-600`}
          />
        ) : null}
      </div>
    );
  };
  const enhancedChildren =
    React.isValidElement(children) && children.type === React.Fragment
      ? React.Children.map(
          (children.props as { children?: React.ReactNode }).children,
          renderElement,
        )
      : renderElement(children);
  return (
    <div className="relative">
      <Label className="text-sm">
        {label}{required ? <span className="ml-1 text-destructive">*</span> : null}
      </Label>
      <div className="mt-1.5">{enhancedChildren}</div>
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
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
  const [businessName, setBusinessName] = useState("");
  const [village, setVillage] = useState("");
  const [district, setDistrict] = useState("");
  const [taluka, setTaluka] = useState("");
  const [pincode, setPincode] = useState("");
  const [address, setAddress] = useState("");
  const [productCategories, setProductCategories] = useState<string[]>([]);
  const [state, setState] = useState(role === "FARMER" || role === "SELLER" || role === "BUYER" ? "Maharashtra" : "");
  const [preferredLanguage, setPreferredLanguage] = useState("");
  const [farmSize, setFarmSize] = useState("");
  const [farmSizeUnit, setFarmSizeUnit] = useState<"Acres" | "Hectares">("Acres");
  const [mainCrops, setMainCrops] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { setSession } = useStore();
  const googleRequestInFlight = useRef(false);

  const touch = (field: string) => setTouched((current) => ({ ...current, [field]: true }));

  const validationError = (field: string): string => {
    const text = (value: string) => value.trim();
    if (field === "name") {
      if (!text(name)) return "Please enter your full name.";
      if (text(name).length < 2) return "Full name must have at least 2 characters.";
      if (!/^[\p{L}][\p{L} .'’-]*$/u.test(text(name))) return "Use letters, spaces, apostrophes or hyphens.";
    }
    if (field === "email") {
      if (!text(email)) return "Email is required.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(email))) return "Enter a valid email address.";
    }
    if (field === "password") {
      if (!password) return "Password is required.";
      if (password.length < 8) return "Password must be at least 8 characters.";
    }
    if (field === "confirm") {
      if (!confirm) return "Confirm your password.";
      if (password !== confirm) return "Passwords do not match.";
    }
    if (field === "phone") {
      if (!phone) return "Mobile number is required.";
      if (!/^[6-9]\d{9}$/.test(phone)) return "Enter a valid 10-digit Indian mobile number.";
    }
    if (field === "businessName" && role === "SELLER" && !text(businessName)) return "Shop / Business Name is required.";
    if (field === "district" && !district) return "Please select a district.";
    if (field === "taluka" && !taluka) return "Please select a taluka.";
    if (field === "village" && !text(village)) return "Village is required.";
    if (field === "pincode") {
      if (!pincode) return "Pincode is required.";
      if (!/^\d{6}$/.test(pincode)) return "Pincode must be exactly 6 digits.";
    }
    if (field === "address" && !text(address)) return "Complete Address is required.";
    if (field === "productCategories" && role === "SELLER" && productCategories.length === 0) {
      return "Select at least one product category.";
    }
    if (field === "state" && role === "FARMER" && !state) return "Please select a state.";
    if (field === "preferredLanguage" && role === "FARMER" && !preferredLanguage) return "Please select a preferred language.";
    if (field === "farmSize" && role === "FARMER") {
      const size = Number(farmSize);
      if (!farmSize || !Number.isFinite(size) || size <= 0 || size > 100000 || !/^\d+(?:\.\d{1,2})?$/.test(farmSize)) {
        return "Enter a farm size greater than zero and no more than 100,000.";
      }
    }
    if (field === "mainCrops" && role === "FARMER") {
      const crops = mainCrops.split(",").map((crop) => crop.trim()).filter(Boolean);
      if (crops.length === 0 || crops.length > 30 || crops.some((crop) => crop.length > 60)) {
        return "Enter 1-30 crops separated by commas.";
      }
    }
    return "";
  };

  const visibleError = (field: string): string => {
    if (!touched[field] && !submitted) return "";
    const problem = validationError(field);
    if (problem) return problem;
    return submitted ? "" : fieldErrors[field] || "";
  };
  const valid = (field: string): boolean => {
    if (!touched[field] && !submitted) return false;
    if (validationError(field)) return false;
    const values: Record<string, unknown> = {
      name, email, password, confirm, phone, businessName, district, taluka, village, pincode, address,
      state, preferredLanguage, farmSize, mainCrops,
    };
    return field === "productCategories" ? productCategories.length > 0 : Boolean(values[field]);
  };

  const focusFirst = (fields: string[]) => {
    const field = fields.find((item) => validationError(item));
    if (field) requestAnimationFrame(() => document.getElementById(field)?.focus());
  };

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
    const next: Record<string, string> = {};
    if (!name.trim()) {
      next["name"] = "Please enter your full name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next["email"] = "Please enter a valid email address.";
    }
    if (password.length < 8) {
      next["password"] = "Password must be at least 8 characters long.";
    }
    if (password !== confirm) {
      next["confirm"] = "Passwords do not match.";
    }
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return false;
    return true;
  };

  const validateSellerBuyer = (): boolean => {
    const next: Record<string, string> = {};
    if (!/^[6-9]\d{9}$/.test(phone.trim())) next["phone"] = "Enter a valid 10-digit mobile number.";
    if (role === "SELLER" && !businessName.trim()) next["businessName"] = "Shop / Business Name is required.";
    if (!district) next["district"] = "Please select a district.";
    if (!taluka) next["taluka"] = "Please select a taluka.";
    if (!village.trim()) next["village"] = "Village is required.";
    if (!/^\d{6}$/.test(pincode)) next["pincode"] = "Pincode must be exactly 6 digits.";
    if (!address.trim()) next["address"] = "Complete Address is required.";
    if (role === "SELLER" && productCategories.length === 0) next["productCategories"] = "Select at least one product category.";
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return false;
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!validateAccount()) {
      focusFirst(["name", "email", "password", "confirm"]);
      return;
    }
    if ((role === "FARMER" || role === "SELLER" || role === "BUYER") && step === 1) {
      setError(null);
      setSubmitted(false);
      setStep(2);
      return;
    }
    if ((role === "SELLER" || role === "BUYER") && !validateSellerBuyer()) {
      focusFirst(["phone", "businessName", "district", "taluka", "village", "pincode", "address", "productCategories"]);
      return;
    }
    const crops = mainCrops.split(",").map((crop) => crop.trim()).filter(Boolean);
    if (role === "FARMER") {
      if (!/^[6-9]\d{9}$/.test(phone.trim())) {
        setError("Enter a valid 10-digit mobile number.");
        focusFirst(["phone"]);
        return;
      }
      if (!village.trim() || !district.trim() || !state) {
        setError("Please complete your village, district, and state.");
        focusFirst(["state", "district", "village"]);
        return;
      }
      if (!preferredLanguage) {
        setError("Please select your preferred language.");
        focusFirst(["preferredLanguage"]);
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
        focusFirst(["farmSize"]);
        return;
      }
      if (crops.length === 0 || crops.length > 30 || crops.some((crop) => crop.length > 60)) {
        setError("Enter between 1 and 30 main crops, with each crop no longer than 60 characters.");
        focusFirst(["mainCrops"]);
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
          : role === "SELLER"
            ? {
                sellerProfile: {
                  phone: phone.trim(),
                  businessName: businessName.trim(),
                  state,
                  district,
                  taluka,
                  village: village.trim(),
                  pincode,
                  address: address.trim(),
                  productCategories,
                },
              }
            : role === "BUYER"
              ? {
                  buyerProfile: {
                    phone: phone.trim(),
                    state,
                    district,
                    taluka,
                    village: village.trim(),
                    pincode,
                    address: address.trim(),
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
      <p className="mt-2 text-xs text-muted-foreground"><span className="text-destructive">*</span> Required fields</p>
      {(role === "FARMER" || role === "SELLER" || role === "BUYER") ? (
        <div className="mt-5">
          <div className="flex items-center gap-3 text-sm">
            {[1, 2].map((stepNumber) => (
              <div key={stepNumber} className="flex items-center gap-2">
                <span className={`grid size-7 place-items-center rounded-full text-xs font-semibold ${step === stepNumber ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                  {stepNumber}
                </span>
                <span className={step === stepNumber ? "font-medium" : "text-muted-foreground"}>
                  {stepNumber === 1
                    ? t("Account Information")
                    : role === "SELLER"
                      ? t("Seller Information")
                      : role === "BUYER"
                        ? t("Buyer Information")
                        : t("Farmer Information")}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {step === 1
              ? t("Create your account to continue.")
              : role === "SELLER"
                ? t("Add your contact, location, and business details.")
                : role === "BUYER"
                  ? t("Add your contact and location details.")
                : t("Add your contact, location, and farm details.")}
          </p>
        </div>
      ) : null}
      <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        {role === "FARMER" && step === 2 ? (
          <>
            <Field label={t("Mobile Number")} required error={visibleError("phone")} success={valid("phone")}>
              <Input id="phone" aria-invalid={Boolean(visibleError("phone"))} type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={10} pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number" value={phone} onInput={() => touch("phone")} onBlur={() => touch("phone")} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
            </Field>
            <Field label={t("State")} required>
              <Input id="state" name="state" required readOnly value={state} className="h-10 w-full rounded-md border bg-muted px-3 text-sm" />
            </Field>
            <Field label={t("District")} required error={visibleError("district")} success={valid("district")}>
              {state === "Maharashtra" ? (
                <FarmerSelect
                  id="district"
                  value={district}
                  placeholder={t("Select district")}
                  options={districtsForState(state)}
                  error={visibleError("district")}
                  onValueChange={(value) => { touch("district"); setDistrict(value); }}
                  onBlur={() => touch("district")}
                />
              ) : (
                <Input id="district" aria-invalid={Boolean(visibleError("district"))} required maxLength={120} placeholder={t("Enter district")} value={district} onInput={() => touch("district")} onBlur={() => touch("district")} onChange={(e) => setDistrict(e.target.value)} />
              )}
            </Field>
            <Field label={t("Village")} required error={visibleError("village")} success={valid("village")}>
              <Input id="village" aria-invalid={Boolean(visibleError("village"))} required maxLength={120} autoComplete="address-level3" placeholder={t("Enter village")} value={village} onInput={() => touch("village")} onBlur={() => touch("village")} onChange={(e) => setVillage(e.target.value)} />
            </Field>
            <Field label={t("Preferred Language")} required error={visibleError("preferredLanguage")} success={valid("preferredLanguage")}>
              <FarmerSelect
                id="preferredLanguage"
                value={preferredLanguage}
                placeholder={t("Select language")}
                options={PREFERRED_LANGUAGES}
                error={visibleError("preferredLanguage")}
                onValueChange={(value) => { touch("preferredLanguage"); setPreferredLanguage(value); }}
                onBlur={() => touch("preferredLanguage")}
              />
            </Field>
            <div className="grid grid-cols-[1fr_125px] gap-3">
              <Field label={t("Farm Size")} required error={visibleError("farmSize")} success={valid("farmSize")}>
                <Input id="farmSize" aria-invalid={Boolean(visibleError("farmSize"))} type="number" required min="0.01" max="100000" step="0.01" value={farmSize} onInput={() => touch("farmSize")} onBlur={() => touch("farmSize")} onChange={(e) => setFarmSize(e.target.value)} />
              </Field>
              <Field label={t("Unit")} required>
                <select value={farmSizeUnit} onChange={(e) => setFarmSizeUnit(e.target.value as "Acres" | "Hectares")} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                  <option value="Acres">{t("Acres")}</option>
                  <option value="Hectares">{t("Hectares")}</option>
                </select>
              </Field>
            </div>
            <Field label={t("Main Crops")} required error={visibleError("mainCrops")} success={valid("mainCrops")}>
              <Input id="mainCrops" aria-invalid={Boolean(visibleError("mainCrops"))} required maxLength={600} placeholder={t("e.g. Cotton, Soybean, Tur")}
                value={mainCrops} onInput={() => touch("mainCrops")} onBlur={() => touch("mainCrops")} onChange={(e) => setMainCrops(e.target.value)} />
              <p className="mt-1 text-xs text-muted-foreground">{t("Enter multiple crops separated by commas.")}</p>
            </Field>
          </>
        ) : (
          <>
          {!((role === "SELLER" || role === "BUYER") && step === 2) ? (
          <>
            {(role === "SELLER" || role === "BUYER") && step === 1 ? (
              <div className="sm:col-span-2 mb-2">
                <h2 className="font-semibold">{t("Account Information")}</h2>
              </div>
            ) : null}
            <Field label={t("Full Name")} required error={visibleError("name")} success={valid("name")}>
              <Input id="name" aria-invalid={Boolean(visibleError("name"))} required maxLength={100} autoComplete="name" value={name} onInput={() => touch("name")} onBlur={() => touch("name")} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label={t("Email")} required error={visibleError("email")} success={valid("email")}>
              <Input id="email" aria-invalid={Boolean(visibleError("email"))} type="email" autoComplete="email" required maxLength={255} value={email} onInput={() => touch("email")} onBlur={() => touch("email")} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t("Password")} required error={visibleError("password")} success={valid("password")}>
              <PasswordInput id="password" aria-invalid={Boolean(visibleError("password"))} success={valid("password")} invalid={Boolean(visibleError("password"))} autoComplete="new-password" required minLength={8} maxLength={64} value={password} onInput={() => touch("password")} onBlur={() => touch("password")} onChange={(e) => setPassword(e.target.value)} />
              <p className="mt-1 text-xs text-muted-foreground">{password.length >= 8 ? "✓" : "○"} At least 8 characters</p>
            </Field>
            <Field label={t("Confirm Password")} required error={visibleError("confirm")} success={valid("confirm")}>
              <PasswordInput confirm id="confirm" aria-invalid={Boolean(visibleError("confirm"))} success={valid("confirm")} invalid={Boolean(visibleError("confirm"))} autoComplete="new-password" required minLength={8} maxLength={64} value={confirm} onInput={() => touch("confirm")} onBlur={() => touch("confirm")} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          </>
          ) : null}
            {(role === "SELLER" || role === "BUYER") && step === 2 ? (
              <>
                <div className="sm:col-span-2 mt-2 border-t pt-5">
                  <h2 className="font-semibold">{t("Personal Details")}</h2>
                </div>
                <Field label={t("Mobile Number")} required error={visibleError("phone")} success={valid("phone")}>
                  <Input id="phone" aria-invalid={Boolean(visibleError("phone"))} type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={10} pattern="[6-9][0-9]{9}" value={phone} onInput={() => touch("phone")} onBlur={() => touch("phone")} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
                </Field>
                {role === "SELLER" ? (
                  <Field label={t("Shop / Business Name")} required error={visibleError("businessName")} success={valid("businessName")}>
                    <Input id="businessName" aria-invalid={Boolean(visibleError("businessName"))} required maxLength={120} value={businessName} onInput={() => touch("businessName")} onBlur={() => touch("businessName")} onChange={(e) => setBusinessName(e.target.value)} />
                  </Field>
                ) : null}
                <div className="sm:col-span-2 mt-2 border-t pt-5">
                  <h2 className="font-semibold">{t("Location Details")}</h2>
                </div>
                <Field label={t("State")} required>
                  <Input id="state" name="state" required readOnly value={state} className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
                </Field>
                <Field label={t("District")} required error={visibleError("district")} success={valid("district")}>
                  <select id="district" aria-invalid={Boolean(visibleError("district"))} required value={district} onBlur={() => touch("district")} onChange={(e) => { touch("district"); setDistrict(e.target.value); setTaluka(""); }} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                    <option value="">{t("Select district")}</option>
                    {MAHARASHTRA_DISTRICTS.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </Field>
                <Field label={t("Taluka")} required error={visibleError("taluka")} success={valid("taluka")}>
                  <select id="taluka" aria-invalid={Boolean(visibleError("taluka"))} required value={taluka} onBlur={() => touch("taluka")} onChange={(e) => { touch("taluka"); setTaluka(e.target.value); }} disabled={!district} className="h-10 w-full rounded-md border bg-background px-3 text-sm disabled:bg-muted">
                    <option value="">{t("Select taluka")}</option>
                    {talukasForDistrict(district).map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </Field>
                <Field label={t("Village")} required error={visibleError("village")} success={valid("village")}>
                  <Input id="village" aria-invalid={Boolean(visibleError("village"))} required maxLength={120} autoComplete="address-level3" value={village} onInput={() => touch("village")} onBlur={() => touch("village")} onChange={(e) => setVillage(e.target.value)} />
                </Field>
                <Field label={t("Pincode")} required error={visibleError("pincode")} success={valid("pincode")}>
                  <Input id="pincode" aria-invalid={Boolean(visibleError("pincode"))} type="text" inputMode="numeric" required maxLength={6} pattern="[0-9]{6}" value={pincode} onInput={() => touch("pincode")} onBlur={() => touch("pincode")} onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
                </Field>
                <Field label={t("Complete Address")} required error={visibleError("address")} success={valid("address")}>
                  <textarea id="address" aria-invalid={Boolean(visibleError("address"))} required maxLength={300} value={address} onInput={() => touch("address")} onBlur={() => touch("address")} onChange={(e) => setAddress(e.target.value)} className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </Field>
                {role === "SELLER" ? (
                  <>
                    <div className="sm:col-span-2 mt-2 border-t pt-5">
                      <h2 className="font-semibold">{t("Business Details")}</h2>
                    </div>
                    <Field label={t("Product Categories")} required error={visibleError("productCategories")} success={valid("productCategories")}>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {PRODUCT_CATEGORIES.map(([value, label]) => (
                          <label key={value} className="flex items-center gap-2 text-sm">
                            <input id={value === "VEGETABLE" ? "productCategories" : undefined} type="checkbox" checked={productCategories.includes(value)} onInput={() => touch("productCategories")} onBlur={() => touch("productCategories")} onChange={(e) => setProductCategories((current) => e.target.checked ? [...current, value] : current.filter((item) => item !== value))} />
                            {t(label)}
                          </label>
                        ))}
                      </div>
                    </Field>
                  </>
                ) : null}
              </>
            ) : null}
          </>
        )}
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive sm:col-span-2">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          {(role === "FARMER" || role === "SELLER" || role === "BUYER") && step === 2 ? (
            <Button type="button" variant="outline" className="h-11" disabled={loading} onClick={() => { setError(null); setSubmitted(false); setStep(1); }}>
              {t("Back")}
            </Button>
          ) : null}
          <Button type="submit" className="h-11 w-full sm:w-auto sm:px-10" disabled={loading}>
            {loading
              ? t("Creating account...")
              : (role === "FARMER" || role === "SELLER" || role === "BUYER") && step === 1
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
      {step === 1 ? <>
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


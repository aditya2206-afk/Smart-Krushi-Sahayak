import { t } from "@/lib/skl/i18n";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/skl/OfficerRegisterForm";
import { useState } from "react";

export function OfficerRegisterFields(props: {
  name: string;
  setName: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  confirm: string;
  setConfirm: (v: string) => void;
  attempted?: boolean;
}) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (field: string) => setTouched((current) => ({ ...current, [field]: true }));
  const error = (field: string): string => {
    if (field === "name") {
      if (!props.name.trim()) return "Please enter your full name.";
      if (props.name.trim().length < 2) return "Full name must have at least 2 characters.";
      if (!/^[\p{L}][\p{L} .'’-]*$/u.test(props.name.trim())) return "Use letters, spaces, apostrophes or hyphens.";
    }
    if (field === "email") {
      if (!props.email.trim()) return "Email is required.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(props.email.trim())) return "Enter a valid email address.";
    }
    if (field === "phone") {
      if (!props.phone.trim()) return "Phone number is required.";
      if (!/^[6-9]\d{9}$/.test(props.phone.trim())) return "Enter a valid 10-digit Indian mobile number.";
    }
    if (field === "password") {
      if (!props.password) return "Password is required.";
      if (props.password.length < 8) return "Password must be at least 8 characters.";
    }
    if (field === "confirm") {
      if (!props.confirm) return "Confirm your password.";
      if (props.password !== props.confirm) return "Passwords do not match.";
    }
    return "";
  };
  const show = (field: string) => (props.attempted || touched[field]) ? error(field) : "";
  const valid = (field: string) => (props.attempted || touched[field]) && !error(field);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <h2 className="text-base font-semibold sm:col-span-2">{t("Step 1 — Account Details")}</h2>
      <FormField label={t("Full Name")} required error={show("name")} success={Boolean(valid("name"))}>
        <Input id="name" aria-invalid={Boolean(show("name"))} required maxLength={100} value={props.name} onInput={() => touch("name")} onBlur={() => touch("name")} onChange={(e) => props.setName(e.target.value)} placeholder="Dr. Anita Deshmukh" />
      </FormField>
      <FormField label={t("Email")} required error={show("email")} success={Boolean(valid("email"))}>
        <Input id="email" aria-invalid={Boolean(show("email"))} type="email" required maxLength={255} value={props.email} onInput={() => touch("email")} onBlur={() => touch("email")} onChange={(e) => props.setEmail(e.target.value)} placeholder="officer@example.com" />
      </FormField>
      <FormField label={t("Phone Number")} required error={show("phone")} success={Boolean(valid("phone"))}>
        <Input id="phone" aria-invalid={Boolean(show("phone"))} required inputMode="numeric" maxLength={10} value={props.phone} onInput={() => touch("phone")} onBlur={() => touch("phone")} onChange={(e) => props.setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="9876543210" />
      </FormField>
      <FormField label={t("Password")} required error={show("password")} success={Boolean(valid("password"))}>
        <PasswordInput id="password" aria-invalid={Boolean(show("password"))} success={Boolean(valid("password"))} invalid={Boolean(show("password"))} required minLength={8} maxLength={64} value={props.password} onInput={() => touch("password")} onBlur={() => touch("password")} onChange={(e) => props.setPassword(e.target.value)} />
        <p className="mt-1 text-xs text-muted-foreground">{props.password.length >= 8 ? "✓" : "○"} At least 8 characters</p>
      </FormField>
      <FormField label={t("Confirm Password")} required error={show("confirm")} success={Boolean(valid("confirm"))}>
        <PasswordInput confirm id="confirm" aria-invalid={Boolean(show("confirm"))} success={Boolean(valid("confirm"))} invalid={Boolean(show("confirm"))} required minLength={8} maxLength={64} value={props.confirm} onInput={() => touch("confirm")} onBlur={() => touch("confirm")} onChange={(e) => props.setConfirm(e.target.value)} />
      </FormField>
    </div>
  );
}

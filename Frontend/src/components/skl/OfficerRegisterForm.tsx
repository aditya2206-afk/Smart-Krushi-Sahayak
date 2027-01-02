import { CheckCircle2, CircleAlert, FileText, Upload, X } from "lucide-react";
import * as React from "react";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function FormField({
  label,
  required,
  error,
  success,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  success?: boolean;
  children: React.ReactNode;
}) {
  const renderElement = (element: React.ReactNode): React.ReactNode => {
    if (!React.isValidElement<{ className?: string }>(element)) return element;
    const props = element.props as { className?: string; type?: string };
    const passwordInput = element.type === PasswordInput;
    const nativeInput = element.type === "input";
    const nativeSelect = element.type === "select";
    const textarea = element.type === "textarea";
    const feedbackClass = error
      ? "border-destructive"
      : success
        ? "border-green-600"
        : "";
    const paddingClass =
      passwordInput
        ? ""
        : nativeInput || nativeSelect || textarea
          ? nativeSelect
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
    const iconRight = passwordInput || nativeSelect ? "right-2.25" : "right-2";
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
  return (
    <div>
      <Label className="text-sm">
        {label}{required ? <span className="ml-1 text-destructive">*</span> : null}
      </Label>
      <div className="mt-1.5">{renderElement(children)}</div>
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export const OFFICER_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const OFFICER_ACCEPT_ATTR = ".pdf,.jpg,.jpeg,.png";
const ACCEPTED_EXT = [".pdf", ".jpg", ".jpeg", ".png"];

export type OfficerDocKey =
  | "degreeCertificate"
  | "appointmentCertificate"
  | "officerIdDocument"
  | "experienceCertificate"
  | "otherDocument";

export const OFFICER_DOC_SLOTS: { key: OfficerDocKey; label: string; required: boolean }[] = [
  { key: "degreeCertificate", label: "Degree Certificate", required: true },
  { key: "appointmentCertificate", label: "Appointment Certificate", required: true },
  { key: "officerIdDocument", label: "Officer ID / Registration ID", required: true },
  { key: "experienceCertificate", label: "Experience Certificate", required: false },
  { key: "otherDocument", label: "Other Supporting Document", required: false },
];

export function officerValidFile(file: File): string | null {
  const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
  if (!ACCEPTED_EXT.includes(ext)) return "Only PDF, JPG, JPEG and PNG files are allowed.";
  if (file.size > OFFICER_MAX_FILE_BYTES) return "File too large. Maximum size is 5MB per file.";
  if (file.size <= 0) return "Selected file is empty. Please choose a valid file.";
  return null;
}

export const OFFICER_STEP_LABELS = [
  "Account Details",
  "Professional Details",
  "Verification Documents",
  "Review & Submit",
];


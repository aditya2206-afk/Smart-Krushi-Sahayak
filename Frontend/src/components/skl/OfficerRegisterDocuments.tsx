import { t } from "@/lib/skl/i18n";
import { OFFICER_ACCEPT_ATTR } from "@/components/skl/OfficerRegisterForm";
import { OFFICER_DOC_SLOTS } from "@/components/skl/OfficerRegisterForm";
import type { OfficerDocKey } from "@/components/skl/OfficerRegisterForm";
import { OfficerDocRow } from "@/components/skl/OfficerRegisterWidgets";

export function OfficerRegisterDocuments(props: {
  files: Record<OfficerDocKey, File | null>;
  onPick: (key: OfficerDocKey, file: File | undefined) => void;
  onRemove: (key: OfficerDocKey) => void;
  attempted?: boolean;
}) {
  return (
    <div className="grid gap-4">
      <h2 className="text-base font-semibold">{t("Step 3 — Verification Documents")}</h2>
      <p className="text-xs text-muted-foreground">{t("Accepted formats: PDF, JPG, JPEG, PNG. Max 5MB per file.")}</p>
      {OFFICER_DOC_SLOTS.map((slot) => (
        <OfficerDocRow
          key={slot.key}
          slotKey={slot.key}
          label={slot.label}
          required={slot.required}
          file={props.files[slot.key]}
          accept={OFFICER_ACCEPT_ATTR}
          onPick={props.onPick}
          onRemove={props.onRemove}
          error={props.attempted && slot.required && !props.files[slot.key] ? `${slot.label} is required.` : undefined}
        />
      ))}
    </div>
  );
}

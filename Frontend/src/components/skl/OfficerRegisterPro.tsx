import { t } from "@/lib/skl/i18n";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/skl/OfficerRegisterForm";
import { useState } from "react";

export function OfficerRegisterProFields(props: {
  qualification: string;
  setQualification: (v: string) => void;
  designation: string;
  setDesignation: (v: string) => void;
  department: string;
  setDepartment: (v: string) => void;
  specialization: string;
  setSpecialization: (v: string) => void;
  experienceYears: string;
  setExperienceYears: (v: string) => void;
  officerId: string;
  setOfficerId: (v: string) => void;
  district: string;
  setDistrict: (v: string) => void;
  stateVal: string;
  setStateVal: (v: string) => void;
  attempted?: boolean;
}) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (field: string) => setTouched((current) => ({ ...current, [field]: true }));
  const error = (field: string): string => {
    const value = (field === "qualification" ? props.qualification : field === "designation" ? props.designation : field === "department" ? props.department : field === "specialization" ? props.specialization : field === "officerId" ? props.officerId : "").trim();
    if (field === "qualification" && !value) return "Qualification is required.";
    if (field === "designation" && !value) return "Designation is required.";
    if (field === "department" && !value) return "Department / Organization is required.";
    if (field === "specialization" && !value) return "Specialization is required.";
    if (field === "officerId" && !value) return "Officer ID / Registration ID is required.";
    if (field === "experienceYears") {
      const years = Number(props.experienceYears);
      if (!props.experienceYears.trim() || !Number.isInteger(years) || years < 0 || years > 60) return "Enter valid years of experience (0-60).";
    }
    return "";
  };
  const show = (field: string) => (props.attempted || touched[field]) ? error(field) : "";
  const valid = (field: string) => (props.attempted || touched[field]) && !error(field);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <h2 className="text-base font-semibold sm:col-span-2">{t("Step 2 — Professional Details")}</h2>
      <FormField label={t("Qualification")} required error={show("qualification")} success={Boolean(valid("qualification"))}>
        <Input id="qualification" aria-invalid={Boolean(show("qualification"))} required maxLength={120} value={props.qualification} onInput={() => touch("qualification")} onBlur={() => touch("qualification")} onChange={(e) => props.setQualification(e.target.value)} placeholder={t("B.Sc. Agriculture")} />
      </FormField>
      <FormField label={t("Designation")} required error={show("designation")} success={Boolean(valid("designation"))}>
        <Input id="designation" aria-invalid={Boolean(show("designation"))} required maxLength={120} value={props.designation} onInput={() => touch("designation")} onBlur={() => touch("designation")} onChange={(e) => props.setDesignation(e.target.value)} placeholder={t("Agriculture Officer")} />
      </FormField>
      <FormField label={t("Department / Organization")} required error={show("department")} success={Boolean(valid("department"))}>
        <Input id="department" aria-invalid={Boolean(show("department"))} required maxLength={120} value={props.department} onInput={() => touch("department")} onBlur={() => touch("department")} onChange={(e) => props.setDepartment(e.target.value)} placeholder={t("Dept. of Agriculture, Nashik")} />
      </FormField>
      <FormField label={t("Specialization")} required error={show("specialization")} success={Boolean(valid("specialization"))}>
        <Input id="specialization" aria-invalid={Boolean(show("specialization"))} required maxLength={120} value={props.specialization} onInput={() => touch("specialization")} onBlur={() => touch("specialization")} onChange={(e) => props.setSpecialization(e.target.value)} placeholder={t("Crop Protection")} />
      </FormField>
      <FormField label={t("Years of Experience")} required error={show("experienceYears")} success={Boolean(valid("experienceYears"))}>
        <Input id="experienceYears" aria-invalid={Boolean(show("experienceYears"))} required type="number" min={0} max={60} step={1} value={props.experienceYears} onInput={() => touch("experienceYears")} onBlur={() => touch("experienceYears")} onChange={(e) => props.setExperienceYears(e.target.value)} placeholder="5" />
      </FormField>
      <FormField label={t("Officer ID / Registration ID")} required error={show("officerId")} success={Boolean(valid("officerId"))}>
        <Input id="officerId" aria-invalid={Boolean(show("officerId"))} required maxLength={60} value={props.officerId} onInput={() => touch("officerId")} onBlur={() => touch("officerId")} onChange={(e) => props.setOfficerId(e.target.value)} placeholder="MH-AGRI-12345" />
      </FormField>
      <FormField label={t("District")}>
        <Input maxLength={120} value={props.district} onChange={(e) => props.setDistrict(e.target.value)} placeholder={t("Nashik")} />
      </FormField>
      <FormField label={t("State")}>
        <Input maxLength={120} value={props.stateVal} onChange={(e) => props.setStateVal(e.target.value)} placeholder={t("Maharashtra")} />
      </FormField>
    </div>
  );
}

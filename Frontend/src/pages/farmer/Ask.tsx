import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CheckCircle2,
  Info,
  LoaderCircle,
  Scan,
  Upload,
  X,
  ImagePlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import { PageHeader, SectionCard } from "@/components/skl/common";
import { CROPS, STAGES } from "@/lib/skl/data";
import { QUERY_CATEGORIES } from "@/lib/skl/queries";
import {
  createFarmerQuery,
  type BackendQueryPriority,
} from "@/lib/skl/queries";
import {
  uploadMediaFile,
  acceptForMediaType,
  maxSizeForMediaType,
} from "@/lib/skl/media";
import {
  VoiceAdvisoryRecorder,
  type VoiceAdvisoryNotice,
} from "@/components/skl/VoiceAdvisory";
import { formatT, t } from "@/lib/skl/i18n";

interface UploadedImage {
  url: string;
  assetId: number;
}

interface PendingImageUpload {
  id: number;
  file: File;
  previewUrl: string;
  status: "queued" | "uploading" | "failed";
  progress: number;
}

interface UploadedAudio {
  url: string;
  assetId?: number;
  duration: string;
}

/** Image uploader that tracks both preview URLs and backend asset IDs. */
export function ImageUploader({
  images,
  setImages,
  onUploadingChange,
}: {
  images: UploadedImage[];
  setImages: Dispatch<SetStateAction<UploadedImage[]>>;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [pendingUploads, setPendingUploads] = useState<PendingImageUpload[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingUploadsRef = useRef<PendingImageUpload[]>([]);
  const nextUploadId = useRef(0);

  const updatePendingUploads = (
    update: (current: PendingImageUpload[]) => PendingImageUpload[],
  ) => {
    const next = update(pendingUploadsRef.current);
    pendingUploadsRef.current = next;
    setPendingUploads(next);
    onUploadingChange?.(next.some(({ status }) => status !== "failed"));
  };

  const uploadImage = async (upload: PendingImageUpload) => {
    const current = pendingUploadsRef.current.find(({ id }) => id === upload.id);
    if (!current || current.status === "uploading") return;

    updatePendingUploads((pending) =>
      pending.map((item) =>
        item.id === upload.id ? { ...item, status: "uploading", progress: 0 } : item,
      ),
    );
    try {
      const asset = await uploadMediaFile({
        file: upload.file,
        mediaType: "IMAGE",
        purpose: "crop-images",
        onProgress: (progress) =>
          updatePendingUploads((pending) =>
            pending.map((item) =>
              item.id === upload.id ? { ...item, progress } : item,
            ),
          ),
      });
      setImages((currentImages) => [
        ...currentImages,
        { url: asset.secureUrl, assetId: asset.id },
      ]);
      updatePendingUploads((pending) => pending.filter(({ id }) => id !== upload.id));
      URL.revokeObjectURL(upload.previewUrl);
    } catch {
      updatePendingUploads((pending) =>
        pending.map((item) =>
          item.id === upload.id ? { ...item, status: "failed", progress: 0 } : item,
        ),
      );
    }
  };

  const handleFiles = async (selected: FileList | null) => {
    if (!selected || selected.length === 0) return;
    const selectedFiles = Array.from(selected);
    if (fileInput.current) fileInput.current.value = "";
    const availableSlots = Math.max(
      0,
      4 - images.length - pendingUploadsRef.current.length,
    );
    const errors: string[] = [];
    const uploads: PendingImageUpload[] = [];
    const maxBytes = maxSizeForMediaType("IMAGE");

    for (const file of selectedFiles) {
      if (file.size > maxBytes) {
        errors.push(t("Image too large. Maximum size is 5MB."));
        continue;
      }
      if (!file.type.toLowerCase().startsWith("image/")) {
        errors.push(t("Only image files (JPG, JPEG, PNG, WEBP) are allowed."));
        continue;
      }
      if (uploads.length >= availableSlots) {
        errors.push(formatT("You can upload up to {count} images", { count: 4 }));
        continue;
      }
      uploads.push({
        id: nextUploadId.current++,
        file,
        previewUrl: URL.createObjectURL(file),
        status: "queued",
        progress: 0,
      });
    }
    setFileError(errors.length > 0 ? [...new Set(errors)].join(" ") : null);
    if (uploads.length === 0) return;

    updatePendingUploads((pending) => [...pending, ...uploads]);
    for (const upload of uploads) {
      await uploadImage(upload);
    }
  };
  const pickFile = () => {
    if (fileInput.current) fileInput.current.click();
  };
  const removeImage = (index: number) => {
    setImages((currentImages) => currentImages.filter((_, i) => i !== index));
  };
  const removePendingUpload = (upload: PendingImageUpload) => {
    updatePendingUploads((pending) => pending.filter(({ id }) => id !== upload.id));
    URL.revokeObjectURL(upload.previewUrl);
  };
  return (
    <div>
      <input
        ref={fileInput}
        type="file"
        accept={acceptForMediaType("IMAGE")}
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <div
        onClick={pickFile}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
        className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed bg-muted/30 px-6 py-8 text-center hover:bg-muted/60"
      >
        <Upload className="size-6 text-primary" />
        <p className="mt-2 text-sm font-medium">
          {t("Drag & drop crop images here, or tap to select")}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("Upload clear close-up images of affected leaves, fruits or plants.")}
        </p>
      </div>
      {fileError && (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {fileError}
        </p>
      )}
      {images.length > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-green-700" role="status">
          <CheckCircle2 className="size-4 shrink-0" />
          {t("Image uploaded successfully!")}
        </p>
      )}
      {(images.length > 0 || pendingUploads.length > 0) && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((img, i) => (
            <div key={img.assetId} className="group relative overflow-hidden rounded-xl border bg-card">
              <img
                src={img.url}
                alt={formatT("crop upload {index}", { index: i + 1 })}
                loading="lazy"
                width={800}
                height={600}
                className="h-24 w-full cursor-pointer object-cover"
                onClick={() => setPreview(img.url)}
              />
              <button
                onClick={() => removeImage(i)}
                aria-label={t("Remove image")}
                className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-background/90 text-destructive"
              >
                <X className="size-3.5" />
              </button>
              <p className="flex items-center justify-center gap-1 px-1 py-2 text-center text-xs font-medium text-green-700">
                <CheckCircle2 className="size-3.5 shrink-0" />
                {t("Uploaded successfully")}
              </p>
            </div>
          ))}
          {pendingUploads.map((upload) => (
            <div key={upload.id} className="relative overflow-hidden rounded-xl border bg-card">
              <img
                src={upload.previewUrl}
                alt={upload.file.name}
                className="h-24 w-full object-cover"
              />
              {upload.status === "failed" && (
                <button
                  onClick={() => removePendingUpload(upload)}
                  aria-label={t("Remove image")}
                  className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-background/90 text-destructive"
                >
                  <X className="size-3.5" />
                </button>
              )}
              <div className="min-h-16 px-2 py-2 text-center text-xs">
                {upload.status === "failed" ? (
                  <div className="space-y-2">
                    <p className="text-destructive" role="alert">
                      {t("Image upload failed. Please try again.")}
                    </p>
                    <Button size="sm" variant="outline" onClick={() => uploadImage(upload)}>
                      {t("Retry upload")}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1.5 text-muted-foreground" role="status">
                    <p className="flex items-center justify-center gap-1.5">
                      {upload.status === "uploading" && (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      )}
                      {upload.status === "uploading"
                        ? t("Uploading image...")
                        : t("Waiting to upload...")}
                    </p>
                    {upload.status === "uploading" && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${upload.progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {images.length + pendingUploads.length < 4 && (
            <button
              onClick={pickFile}
              className="flex h-24 flex-col items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground hover:bg-muted"
            >
              <ImagePlus className="mb-1 size-5" /> {t("Add another")}
            </button>
          )}
        </div>
      )}
      <Dialog open={!!preview} onOpenChange={() => setPreview(null)}>
        <DialogContent className="sm:max-w-xl">
          {preview && <img src={preview} alt={t("Crop preview")} className="w-full rounded-lg" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Ask an Expert form — reused by the combined Crop Help page and the standalone page. */
export function AskQuestionForm({
  inlineNotifications = false,
}: {
  inlineNotifications?: boolean;
} = {}) {
  const navigate = useNavigate();
  const [crop, setCrop] = useState("Soybean");
  const [category, setCategory] = useState("Crop Disease");
  const [priority, setPriority] = useState<BackendQueryPriority>("MEDIUM");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descError, setDescError] = useState<string | null>(null);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [audio, setAudio] = useState<UploadedAudio | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<VoiceAdvisoryNotice | null>(null);
  const [submitNotice, setSubmitNotice] = useState<{
    level: "success" | "error";
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const invalidTitle = title.trim().length < 5;
    const invalidDesc = desc.trim().length < 10;
    if (inlineNotifications) {
      setTitleError(invalidTitle ? t("Please enter a problem title (min 5 characters)") : null);
      setDescError(invalidDesc ? t("Please describe the problem in at least 10 characters") : null);
      setSubmitNotice(null);
      setDone(null);
    }
    if (invalidTitle || invalidDesc) {
      if (!inlineNotifications) {
        toast.error(
          t(
            invalidTitle
              ? "Please enter a problem title (min 5 characters)"
              : "Please describe the problem in at least 10 characters",
          ),
        );
      }
      return;
    }

    setSubmitting(true);
    try {
      const mediaAssetIds = [
        ...images.map((img) => img.assetId),
        audio ? audio.assetId : null,
      ].filter((id): id is number => id !== null);

      const created = await createFarmerQuery({
        title: title.trim(),
        cropName: crop.trim(),
        category: category.trim(),
        description: desc.trim(),
        priority,
        mediaAssetIds,
      });
      setDone(created.id);
      if (inlineNotifications) {
        setSubmitNotice({ level: "success", message: t("Query submitted successfully") });
      } else {
        toast.success(t("Query submitted successfully"));
      }
    } catch (err) {
      const message = t(err instanceof Error ? err.message : "Failed to submit query.");
      if (inlineNotifications) {
        setSubmitNotice({ level: "error", message });
      } else {
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title={t("Describe Your Problem")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>{t("Select Crop")}</Label>
                <Select value={crop} onValueChange={setCrop}>
                  <SelectTrigger className="mt-1.5 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CROPS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("Category")}</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="mt-1.5 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUERY_CATEGORIES.map((s: string) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("Priority")}</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as BackendQueryPriority)}>
                  <SelectTrigger className="mt-1.5 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">{t("Low")}</SelectItem>
                    <SelectItem value="MEDIUM">{t("Medium")}</SelectItem>
                    <SelectItem value="HIGH">{t("High")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="qtitle">{t("Problem Title")}</Label>
                <Input
                  id="qtitle"
                  value={title}
                  maxLength={200}
                  aria-invalid={inlineNotifications && Boolean(titleError)}
                  aria-describedby={inlineNotifications && titleError ? "qtitle-error" : undefined}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleError(null);
                  }}
                  className="mt-1.5"
                  placeholder={t("Leaves are turning yellow")}
                />
                {inlineNotifications && titleError && (
                  <p id="qtitle-error" className="mt-1 text-sm text-destructive" role="alert">
                    {titleError}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="qdesc">{t("Describe Your Problem in Detail")}</Label>
                <Textarea
                  id="qdesc"
                  value={desc}
                  maxLength={5000}
                  rows={6}
                  aria-invalid={inlineNotifications && Boolean(descError)}
                  aria-describedby={inlineNotifications && descError ? "qdesc-error" : undefined}
                  onChange={(e) => {
                    setDesc(e.target.value);
                    setDescError(null);
                  }}
                  className="mt-1.5"
                  placeholder={t(
                    "Describe symptoms, when they started, area affected, recent weather, pesticide/fertilizer usage, etc.",
                  )}
                />
                <p className="mt-1 text-right text-xs text-muted-foreground">
                  {desc.length}{t("/5000 characters\r\n                ")}</p>
                {inlineNotifications && descError && (
                  <p id="qdesc-error" className="mt-1 text-sm text-destructive" role="alert">
                    {descError}
                  </p>
                )}
              </div>
            </div>
          </SectionCard>

          <SectionCard title={t("Crop Images")} desc={t("Upload photos of affected leaves, fruits, or plants (max 4 images, 5MB each).")}>
            <ImageUploader
              images={images}
              setImages={setImages}
              onUploadingChange={setUploadingImages}
            />
          </SectionCard>

          <SectionCard title={t("Voice Query")} desc={t("Record or upload an audio description of your problem (max 15MB).")}>
            <VoiceAdvisoryRecorder
              value={audio ? { url: audio.url, duration: audio.duration } : null}
              onNotification={inlineNotifications ? setVoiceNotice : undefined}
              onChange={(v) => {
                if (!v) {
                  setAudio(null);
                  setVoiceNotice(null);
                  return;
                }
                setAudio((prev) => ({ ...prev, url: v.url, duration: v.duration }));
              }}
              onAssetAdded={(assetId) => {
                setAudio((prev) => (prev ? { ...prev, assetId } : null));
              }}
            />
            {inlineNotifications && voiceNotice && (
              <p
                className={`mt-2 text-sm ${
                  voiceNotice.level === "success"
                    ? "text-green-700"
                    : voiceNotice.level === "error"
                      ? "text-destructive"
                      : voiceNotice.level === "warning"
                        ? "text-amber-700"
                        : "text-muted-foreground"
                }`}
                role={voiceNotice.level === "error" ? "alert" : "status"}
              >
                {voiceNotice.message}
              </p>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <Card className="gap-0 border-primary/30 bg-pale/60 p-4">
            <p className="flex items-start gap-2 text-sm">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" />
              {t("Our Krushi Adhikari will review your question and get back to you soon.")}
            </p>
          </Card>

          {images.length > 0 && (
            <Card className="gap-0 p-4">
              <p className="text-xs text-muted-foreground mb-2">
                {images.length}{t(" image(s) attached\r\n              ")}</p>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {images.map((img, i) => (
                  <img
                    key={i}
                    src={img.url}
                    alt={formatT("crop {index}", { index: i + 1 })}
                    className="h-12 w-12 rounded object-cover border"
                  />
                ))}
              </div>
            </Card>
          )}

          {audio && (
            <Card className="gap-0 p-4">
              <p className="text-xs text-muted-foreground mb-2">{t("\r\n                Voice recording attached\r\n              ")}</p>
              <div className="flex items-center gap-3">
                <audio src={audio.url} className="w-full" />
                <span className="text-xs text-muted-foreground">{audio.duration}</span>
              </div>
            </Card>
          )}

          <Button size="lg" className="h-12 w-full text-base" onClick={submit} disabled={submitting || uploadingImages}>
            {submitting ? t("Submitting...") : uploadingImages ? t("Uploading image...") : t("Submit Question")}
          </Button>
          {inlineNotifications && submitNotice && (
            <div
              className={`rounded-lg border px-3 py-2 text-sm ${
                submitNotice.level === "success"
                  ? "border-green-700/20 bg-green-700/5 text-green-700"
                  : "border-destructive/20 bg-destructive/5 text-destructive"
              }`}
              role={submitNotice.level === "error" ? "alert" : "status"}
            >
              <p>{submitNotice.message}</p>
              {done !== null && (
                <div className="mt-2 space-y-2">
                  <p className="font-medium">
                    {t("Query ID")}: #{done}
                  </p>
                  <Badge
                    variant="outline"
                    className="rounded-full border-warning/40 bg-warning/10 text-warning"
                  >
                    {t("Status: Pending Expert Review")}
                  </Badge>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() =>
                        navigate({ to: "/app/$", params: { _splat: "farmer/questions" } })
                      }
                    >
                      {t("View Question")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() =>
                        navigate({ to: "/app/$", params: { _splat: "farmer/dashboard" } })
                      }
                    >
                      {t("Back to Dashboard")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <SectionCard title={t("Tips for a faster reply")}>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>{t("Mention when the symptoms first appeared.")}</li>
              <li>{t("Share irrigation type and last fertilizer used.")}</li>
              <li>{t("Attach clear photos of the affected plant parts.")}</li>
              <li>{t("You can also record a voice description of the problem.")}</li>
            </ul>
          </SectionCard>
        </div>
      </div>
      <Dialog open={!inlineNotifications && done !== null} onOpenChange={() => setDone(null)}>
        <DialogContent className="text-center sm:max-w-md">
          <CheckCircle2 className="mx-auto size-14 text-primary" />
          <h2 className="text-xl font-bold">{t("Question Submitted Successfully")}</h2>
          <p className="text-sm text-muted-foreground">{t("Query ID")}</p>
          <p className="text-lg font-bold text-forest">#{done}</p>
          <Badge
            variant="outline"
            className="mx-auto rounded-full border-warning/40 bg-warning/10 text-warning"
          >
            {t("Status: Pending Expert Review")}
          </Badge>
          <div className="mt-2 flex gap-2">
            <Button
              className="flex-1"
              onClick={() => navigate({ to: "/app/$", params: { _splat: "farmer/questions" } })}
            >
              {t("View Question")}
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => navigate({ to: "/app/$", params: { _splat: "farmer/dashboard" } })}
            >
              {t("Back to Dashboard")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Standalone Ask Question page (kept for backward compatibility — the
 * /app/farmer/ask route now redirects to the combined Crop Help page).
 */
export function AskQuestionPage() {
  return (
    <>
      <PageHeader
        title={t("Ask a Question")}
        subtitle={t("Describe your crop problem \u2014 a verified Krushi Adhikari will review it.")}
        breadcrumb={["Dashboard", "Ask Question"]}
      />
      <AskQuestionForm />
    </>
  );
}

/** Diagnose Crop form — reused by the combined Crop Help page and the standalone page. */
export function DiagnoseForm({
  onAskExpert,
  inlineNotifications = false,
}: {
  onAskExpert: () => void;
  inlineNotifications?: boolean;
}) {
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [crop, setCrop] = useState("Soybean");
  const [stage, setStage] = useState("Vegetative");
  const [symptoms, setSymptoms] = useState("");
  const [result, setResult] = useState(false);
  const [loading, setLoading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const run = async () => {
    if (images.length === 0) {
      if (inlineNotifications) {
        setImageError(t("Please upload at least one crop image."));
      } else {
        toast.error(t("Please upload at least one crop image."));
      }
      return;
    }
    setImageError(null);
    setLoading(true);
    setResult(false);
    // Simulate preliminary image analysis
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setResult(true);
    setLoading(false);
  };








  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title={t("Upload Crop Image")}>
          <ImageUploader
            images={images}
            setImages={(nextImages) => {
              setImages(nextImages);
              setImageError(null);
            }}
          />
          {inlineNotifications && imageError && (
            <p className="mt-2 text-sm text-destructive" role="alert">
              {imageError}
            </p>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label>{t("Crop")}</Label>
              <Select value={crop} onValueChange={setCrop}>
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CROPS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("Crop Stage")}</Label>
              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STAGES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label>{t("Symptoms")}</Label>
              <Textarea
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                maxLength={500}
                rows={3}
                className="mt-1.5"
                placeholder={t("Yellowing between veins, curling of new leaves, brown spots...")}
              />
            </div>
          </div>
          <Button className="mt-4 w-full gap-2" onClick={run} disabled={loading}>
            <Scan className="size-4" /> {t(loading ? "Analysing image..." : "Run Preliminary Check")}
          </Button>
        </SectionCard>

        <div className="space-y-4">
          {loading && (
            <Card className="gap-0 p-5">
              <div className="space-y-3">
                <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
                <div className="h-20 animate-pulse rounded bg-muted" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            </Card>
          )}
          {result && !loading && (
            <SectionCard
              title={t("Preliminary Visual Assessment")}
              desc={t("Not a confirmed diagnosis")}
            >
              <Badge
                variant="outline"
                className="rounded-full border-warning/40 bg-warning/10 text-warning"
              >
                {t("Preliminary visual assessment")}
              </Badge>
              <h3 className="mt-3 text-lg font-semibold">
                {t("Possible Issue: Leaf Spot / Nutrient Deficiency")}
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">{t("\r\n                Image patterns on ")}{crop}{t(" at ")}{stage}{t(" stage resemble early leaf spot with possible\r\n                nitrogen deficiency. Field verification is required before applying any input.\r\n              ")}</p>
              <div className="mt-4 space-y-2 text-sm">
                <p>{t("• Check lower leaves for uniform yellowing (nutrient) vs spots (fungal).")}</p>
                <p>{t("\u2022 Inspect soil moisture and drainage in the affected patch.")}</p>
                <p>{t("\u2022 Do not spray before officer verification.")}</p>
              </div>
              <Button className="mt-4 w-full" onClick={onAskExpert}>
                {t("Send to Krushi Adhikari for Verification")}
              </Button>
            </SectionCard>
          )}
          {!result && !loading && (
            <Card className="gap-0 border-dashed p-8 text-center">
              <Scan className="mx-auto size-8 text-primary" />
              <p className="mt-3 font-medium">{t("No assessment yet")}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("Upload a photo and run the preliminary check.")}
              </p>
            </Card>
          )}
          <Card className="gap-0 border-primary/30 bg-pale/60 p-4 text-sm">
            {t(
              "\ud83d\udee1 Automated output is supportive only. Official diagnosis and treatment is provided by a\n            verified Krushi Adhikari after reviewing your query.",
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

/**
 * Standalone Diagnose Crop page (kept for backward compatibility — the
 * /app/farmer/diagnose route now redirects to the combined Crop Help page).
 */
export function DiagnosePage() {
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title={t("Crop Problem Identification")}
        subtitle={t(
          "This preliminary check helps describe your problem. The final recommendation always comes from a Krushi Adhikari.",
        )}
        breadcrumb={["Dashboard", "Diagnose Crop"]}
      />
      <DiagnoseForm
        onAskExpert={() =>
          navigate({ to: "/app/$", params: { _splat: "farmer/crop-help" }, search: { tab: "ask" } })
        }
      />
    </>
  );
}

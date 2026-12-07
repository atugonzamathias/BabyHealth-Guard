"use client";

import { useState, useRef, type ChangeEvent } from "react";
import { ArrowRight2, Camera, CloseCircle, Scan, ShieldTick, TickCircle, Warning2 } from "iconsax-reactjs";
import { type MotherProfile } from "@/lib/care-data";
import { auth } from "@/lib/firebase";
import { successMessage, swalError } from "@/lib/success-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";

type AnalysisResult = {
  status: "success" | "rejected";
  is_newborn_valid: boolean;
  rejection_reason?: string;
  message?: string;
  message_luganda?: string;
  message_swahili?: string;
  modality?: "skin" | "eyes";
  condition_id?: string;
  condition_name?: string;
  confidence?: number;
  severity?: "SAFE" | "MONITOR" | "URGENT_CLINIC" | "EMERGENCY_DANGER";
  danger_sign_triggered?: boolean;
  clinical_explanation?: string;
  mother_guidance?: string;
  translations?: {
    luganda?: string;
    swahili?: string;
  };
  top_predictions?: Array<{
    class_id: string;
    label: string;
    probability: number;
  }>;
};

type Props = {
  mothers: MotherProfile[];
  currentStaffName?: string;
  currentFacilityName?: string;
  onSaveToHealthLog?: (motherId: string, result: AnalysisResult) => Promise<void>;
  onEscalateDangerSign?: (motherId: string, result: AnalysisResult) => Promise<void>;
};

export function BabyVisionScanner({
  mothers,
  onSaveToHealthLog,
  onEscalateDangerSign,
}: Props) {
  const [selectedMotherId, setSelectedMotherId] = useState<string>("");
  const [modality, setModality] = useState<string>("auto");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [languageTab, setLanguageTab] = useState<"en" | "lg" | "sw">("en");
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [escalatedSuccess, setEscalatedSuccess] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setSelectedImage(URL.createObjectURL(file));
      setResult(null);
      setSavedSuccess(false);
      setEscalatedSuccess(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (!imageFile) return;
    setAnalyzing(true);
    setResult(null);
    setSavedSuccess(false);
    setEscalatedSuccess(false);

    try {
      const formData = new FormData();
      formData.append("file", imageFile);
      formData.append("modality", modality);

      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error("Sign in again to analyze images.");
      const response = await fetch("/api/ml/analyze", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(
          errorBody?.error || `Image analysis failed (HTTP ${response.status}).`,
        );
      }

      const data: AnalysisResult = await response.json();
      setResult(data);
    } catch (err) {
      console.error(err);
      void swalError(
        err instanceof Error
          ? err.message
          : "Failed to analyze image. Please check the ML service connection.",
        "Image analysis failed",
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveLog = async () => {
    if (!selectedMotherId || !result || !onSaveToHealthLog) return;
    try {
      await onSaveToHealthLog(selectedMotherId, result);
      setSavedSuccess(true);
      successMessage("Screening result saved to the mother's health log.");
    } catch (err) {
      console.error(err);
      void swalError("Could not save to health log.");
    }
  };

  const handleEscalate = async () => {
    if (!selectedMotherId || !result || !onEscalateDangerSign) return;
    try {
      await onEscalateDangerSign(selectedMotherId, result);
      setEscalatedSuccess(true);
      successMessage("Danger sign escalated to emergency triage.");
    } catch (err) {
      console.error(err);
      void swalError("Could not escalate emergency triage.");
    }
  };

  const loadSyntheticDemo = (
    type: "jaundice" | "normal" | "conjunctivitis" | "invalid",
  ) => {
    const canvas = document.createElement("canvas");
    canvas.width = 224;
    canvas.height = 224;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (type === "jaundice") {
      ctx.fillStyle = "#ffdb4d";
      ctx.fillRect(0, 0, 224, 224);
      ctx.fillStyle = "#e6a817";
      ctx.beginPath();
      ctx.arc(112, 112, 60, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "normal") {
      ctx.fillStyle = "#f5c3a5";
      ctx.fillRect(0, 0, 224, 224);
      ctx.fillStyle = "#f0b290";
      ctx.beginPath();
      ctx.arc(112, 112, 50, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === "conjunctivitis") {
      ctx.fillStyle = "#f5c3a5";
      ctx.fillRect(0, 0, 224, 224);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(112, 112, 60, 25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d93838";
      ctx.beginPath();
      ctx.arc(112, 112, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c5d92e";
      ctx.beginPath();
      ctx.arc(70, 112, 12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#111827";
      ctx.fillRect(0, 0, 224, 224);
      ctx.fillStyle = "#3b82f6";
      ctx.fillRect(20, 20, 184, 40);
      ctx.fillStyle = "#10b981";
      ctx.fillRect(20, 80, 184, 40);
    }

    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `demo_${type}.png`, { type: "image/png" });
      setImageFile(file);
      setSelectedImage(canvas.toDataURL());
      setResult(null);
      setSavedSuccess(false);
      setEscalatedSuccess(false);
    });
  };

  return (
    <div className="space-y-6">
      {/* 3-Color Mix Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-gradient-to-br from-[var(--palette-primary)] via-[color-mix(in_oklch,var(--palette-primary)_78%,var(--palette-ink))] to-[color-mix(in_oklch,var(--palette-ink)_76%,var(--palette-accent))] p-6 text-white shadow-[var(--shadow-md)]">
        <div className="relative z-10 max-w-3xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-md">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
            AI jaundice screening (0 - 28 days)
          </div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Newborn jaundice screening
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-white/85">
            Place the colour calibration card on the baby&apos;s chest or forehead so skin fills the
            window, then photograph it in daylight. The model was trained on 2,235 hospital photos and
            flags babies whose bilirubin may be 12.9 mg/dL or higher. It is a screening aid, not a
            diagnosis: confirm every positive result with a bilirubin test. Eye screening is not
            available yet.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader className="border-b border-[var(--border)] pb-4">
              <CardTitle className="flex items-center gap-2.5 text-base">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-xs font-bold text-[var(--primary)]">
                  1
                </span>
                Target Patient &amp; Mode
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-5 pt-5">
              <div className="space-y-1.5">
                <Label htmlFor="bv-mother">Assign to Mother / Baby Profile</Label>
                <Select
                  id="bv-mother"
                  onChange={(e) => setSelectedMotherId(e.target.value)}
                  value={selectedMotherId}
                >
                  <option value="">-- Anonymous / Walk-in Triage --</option>
                  {mothers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.fullName || "Unnamed Mother"} ({m.phone || "No phone"}) -{" "}
                      {m.village || "Village N/A"}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Anatomical Target</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "auto", label: "Auto-Detect" },
                    { id: "skin", label: "Baby Skin" },
                    { id: "eyes", label: "Baby Eyes" },
                  ].map((item) => (
                    <Button
                      key={item.id}
                      onClick={() => setModality(item.id)}
                      size="sm"
                      type="button"
                      variant={modality === item.id ? "default" : "secondary"}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Capture or Upload Photo</Label>
                <input
                  accept="image/jpeg,.jpg,.jpeg,image/png,.png,image/webp,.webp,image/heic,.heic,image/heif,.heif,image/avif,.avif,image/gif,.gif,image/bmp,.bmp,image/tiff,.tiff,.tif"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileChange}
                  ref={fileInputRef}
                  type="file"
                />

                <div
                  className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
                    selectedImage
                      ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                      : "border-[var(--border-strong)] bg-[var(--muted)] hover:border-[var(--primary)]"
                  }`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {selectedImage ? (
                    <div className="space-y-3">
                      <img
                        alt="Uploaded baby preview"
                        className="mx-auto h-48 w-48 rounded-2xl border border-[var(--border)] object-cover shadow-[var(--shadow-md)]"
                        src={selectedImage}
                      />
                      <p className="text-xs font-semibold text-[var(--primary)]">
                        Click to choose a different photo
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 py-6">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                        <Camera size={24} variant="Bulk" />
                      </div>
                      <p className="text-sm font-bold text-[var(--foreground)]">
                        Take Photo or Browse Image
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Supports camera capture and JPEG, PNG, WebP, HEIC, AVIF, BMP, TIFF
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Quick Test Samples</Label>
                <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                  <Button
                    onClick={() => loadSyntheticDemo("jaundice")}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Jaundice Sample
                  </Button>
                  <Button
                    onClick={() => loadSyntheticDemo("normal")}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Healthy Sample
                  </Button>
                  <Button
                    onClick={() => loadSyntheticDemo("conjunctivitis")}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Eye Infection
                  </Button>
                  <Button
                    onClick={() => loadSyntheticDemo("invalid")}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Non-Baby Rejection
                  </Button>
                </div>
              </div>

              <Button
                className="w-full"
                disabled={!imageFile || analyzing}
                onClick={handleRunAnalysis}
                size="lg"
                type="button"
              >
                <Scan size={18} variant="Bulk" />
                {analyzing ? "Analyzing with VisionNet…" : "Run AI Vision Screening"}
                {!analyzing && <ArrowRight2 size={16} />}
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-7">
          {result ? (
            result.status === "rejected" ? (
              <Card className="border-2 border-[color-mix(in_oklch,var(--destructive)_45%,transparent)] bg-[var(--destructive-soft)] p-6">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--destructive)] text-white">
                    <CloseCircle size={24} variant="Bold" />
                  </div>
                  <div>
                    <Badge variant="destructive" className="mb-2">
                      Gatekeeper Rejection: Not a Newborn Baby
                    </Badge>
                    <h4 className="font-display text-lg font-bold text-[var(--foreground)]">
                      Image Ineligible for Clinical Screening
                    </h4>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--foreground)]">
                      {result.message}
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-2 border-t border-[color-mix(in_oklch,var(--destructive)_20%,transparent)] pt-3 text-xs text-[var(--foreground)]">
                  <p>
                    <strong>Luganda:</strong> {result.message_luganda}
                  </p>
                  <p>
                    <strong>Kiswahili:</strong> {result.message_swahili}
                  </p>
                </div>
              </Card>
            ) : (
              <Card className="p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldTick size={16} className="text-[var(--success)]" variant="Bold" />
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                        Verified Newborn {result.modality === "eyes" ? "Eye" : "Skin"} Check
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-2xl font-extrabold text-[var(--foreground)]">
                      {result.condition_name}
                    </h3>
                  </div>

                  <div className="text-right">
                    <Badge
                      variant={
                        result.severity === "EMERGENCY_DANGER"
                          ? "destructive"
                          : result.severity === "URGENT_CLINIC"
                            ? "warning"
                            : result.severity === "MONITOR"
                              ? "accent"
                              : "success"
                      }
                    >
                      {result.severity?.replaceAll("_", " ")}
                    </Badge>
                    <p className="mt-1 font-mono text-xs font-semibold text-[var(--muted-foreground)] bh-tabular">
                      Confidence: {result.confidence}%
                    </p>
                  </div>
                </div>

                {result.danger_sign_triggered && (
                  <div className="flex items-start gap-3 rounded-2xl bg-[var(--destructive)] p-4 text-white shadow-[var(--shadow-sm)]">
                    <Warning2 size={24} variant="Bold" className="shrink-0" />
                    <div>
                      <h4 className="text-sm font-bold leading-tight">
                        Clinical Danger Sign Detected
                      </h4>
                      <p className="mt-0.5 text-xs text-white/90">
                        This condition poses high risk to the newborn if left untreated.
                        Immediate referral or medical intervention is recommended.
                      </p>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)] p-4">
                  <h5 className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Clinical Pathology Notes
                  </h5>
                  <p className="text-sm leading-relaxed text-[var(--foreground)]">
                    {result.clinical_explanation}
                  </p>
                </div>

                <div className="space-y-3 rounded-2xl border border-[color-mix(in_oklch,var(--primary)_24%,transparent)] bg-[var(--primary-soft)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                      Mother Guidance &amp; Care Advice
                    </h5>
                    <div className="flex rounded-lg bg-[var(--card)] p-0.5 text-[11px] font-bold">
                      {(
                        [
                          ["en", "English"],
                          ["lg", "Luganda"],
                          ["sw", "Kiswahili"],
                        ] as const
                      ).map(([code, label]) => (
                        <button
                          key={code}
                          className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                            languageTab === code
                              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "text-[var(--muted-foreground)]"
                          }`}
                          onClick={() => setLanguageTab(code)}
                          type="button"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-sm font-medium leading-relaxed text-[var(--foreground)]">
                    {languageTab === "en" && result.mother_guidance}
                    {languageTab === "lg" &&
                      (result.translations?.luganda || result.mother_guidance)}
                    {languageTab === "sw" &&
                      (result.translations?.swahili || result.mother_guidance)}
                  </p>
                </div>

                {result.top_predictions && result.top_predictions.length > 0 && (
                  <div className="space-y-2.5">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Model Class Probabilities
                    </h5>
                    <div className="space-y-2">
                      {result.top_predictions.map((pred) => (
                        <div key={pred.class_id}>
                          <div className="mb-1 flex justify-between text-xs font-semibold text-[var(--foreground)] bh-tabular">
                            <span>{pred.label}</span>
                            <span className="font-mono">{pred.probability}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                            <div
                              className={`h-2 rounded-full ${
                                pred.probability > 70
                                  ? "bg-[var(--primary)]"
                                  : "bg-[var(--muted-foreground)]"
                              }`}
                              style={{ width: `${pred.probability}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {selectedMotherId && onSaveToHealthLog && (
                    <Button
                      disabled={savedSuccess}
                      onClick={handleSaveLog}
                      type="button"
                      variant={savedSuccess ? "soft" : "secondary"}
                    >
                      <TickCircle size={16} variant="Bold" />
                      {savedSuccess ? "Saved to Baby Record" : "Save to Health Log"}
                    </Button>
                  )}

                  {result.danger_sign_triggered &&
                    selectedMotherId &&
                    onEscalateDangerSign && (
                      <Button
                        disabled={escalatedSuccess}
                        onClick={handleEscalate}
                        type="button"
                        variant={escalatedSuccess ? "destructive-outline" : "destructive"}
                      >
                        <Warning2 size={16} variant="Bold" />
                        {escalatedSuccess
                          ? "Danger Sign Escalated"
                          : "Escalate to Emergency Triage"}
                      </Button>
                    )}
                </div>
              </Card>
            )
          ) : (
            <Card className="border-dashed p-12 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
                <Scan size={28} variant="Bulk" />
              </div>
              <h4 className="mt-4 font-display text-base font-bold text-[var(--foreground)]">
                Awaiting Newborn Image
              </h4>
              <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--muted-foreground)]">
                Capture or upload a clear photo of the baby&apos;s skin or eye, or choose a quick test sample on the left to inspect AI diagnostic output.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

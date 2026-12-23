import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Upload,
  Download,
  Save,
  Trash2,
  RotateCcw,
  Check,
  X,
} from "lucide-react";
import type {
  ActiveTab,
  ApiErrorPayload,
  CloudRenderState,
  FlowCreditEntry,
  FlowCreditLedger,
  FlowModelId,
  HealthStatus,
  MotionPreset,
  ReferencePreset,
  SafeZonePlatform,
  SavedDraft,
  SpinSpeed,
  StudioSettings,
} from "./types/studio";
import {
  DEFAULT_AI_VIDEO_PROMPT,
  REFERENCE_PRESETS,
} from "./data/stantonSpec";
import { STARTER_SVG_TEMPLATES } from "./data/starterSvgTemplates";
import { CanvasStage, type CanvasStageHandle } from "./components/CanvasStage";
import { LayerEditorPanel } from "./components/LayerEditorPanel";
import { FlowBridgePanel } from "./components/FlowBridgePanel";
import { ForensicSpecSheet } from "./components/ForensicSpecSheet";
import { sanitizeSvgMarkup } from "./utils/svgLayers";

const DRAFTS_STORAGE_KEY = "waxstage_saved_drafts_v1";
const FLOW_LEDGER_STORAGE_KEY = "waxstage_flow_credits_v1";
const FLOW_DAILY_LIMIT = 50;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const DEFAULT_SETTINGS: StudioSettings = {
  mode: "rig-photo",
  aspectRatio: "9:16",
  rpm: 33.33,
  motionPreset: "hook-push-in",
  showVinylReflection: true,
  reflectionOpacity: 0.85,
  showShrinkSheen: true,
  shrinkSheenOpacity: 0.72,
  redGlowIntensity: 1.0,
  vinylBaseColor: "#0B0C0F",
  showSafeZone: true,
  safeZonePlatform: "universal",
  showInstagramGridCrop: false,
  showSvgOverlay: true,
  overlayScale: 1,
  overlayOffsetX: 0,
  overlayOffsetY: 0,
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read uploaded image."));
    reader.readAsDataURL(file);
  });
}

function getUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function isPeakUtcWindow(): boolean {
  const h = new Date().getUTCHours();
  return h >= 14 && h < 17;
}

function loadLocalDrafts(): SavedDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalFlowLedger(): FlowCreditLedger {
  const utcDate = getUtcDate();
  try {
    const raw = localStorage.getItem(FLOW_LEDGER_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as FlowCreditEntry[]) : [];
    const todayEntries = Array.isArray(parsed)
      ? parsed.filter((e) => e.utcDate === utcDate)
      : [];
    const used = todayEntries.reduce((s, e) => s + Number(e.credits || 0), 0);
    return {
      configured: false,
      utcDate,
      dailyLimit: FLOW_DAILY_LIMIT,
      used,
      remaining: Math.max(0, FLOW_DAILY_LIMIT - used),
      peakWindow: isPeakUtcWindow(),
      entries: todayEntries,
    };
  } catch {
    return {
      configured: false,
      utcDate,
      dailyLimit: FLOW_DAILY_LIMIT,
      used: 0,
      remaining: FLOW_DAILY_LIMIT,
      peakWindow: isPeakUtcWindow(),
      entries: [],
    };
  }
}

export default function App() {
  const stageRef = useRef<CanvasStageHandle | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("studio");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(REFERENCE_PRESETS[0].id);
  const activePreset: ReferencePreset =
    REFERENCE_PRESETS.find((p) => p.id === selectedPresetId) || REFERENCE_PRESETS[0];

  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);

  // Uploaded assets
  const [customRigUrl, setCustomRigUrl] = useState<string | null>(null);
  const [sleeveUrl, setSleeveUrl] = useState<string | null>(null);
  const [discUrl, setDiscUrl] = useState<string | null>(null);
  const [labelUrl, setLabelUrl] = useState<string | null>(null);
  const [flowVideoUrl, setFlowVideoUrl] = useState<string | null>(null);
  const [flowVideoName, setFlowVideoName] = useState<string | null>(null);

  // Record metadata driving both composite label & editable SVG overlays
  const [artist, setArtist] = useState(activePreset.artist);
  const [recordTitle, setRecordTitle] = useState(activePreset.title);
  const [condition, setCondition] = useState(activePreset.condition);
  const [price, setPrice] = useState(activePreset.price);
  const [cta, setCta] = useState(activePreset.cta);

  // Editable SVG layer state
  const [activeTemplateId, setActiveTemplateId] = useState(STARTER_SVG_TEMPLATES[0].id);
  const [svgMarkup, setSvgMarkup] = useState<string>(() =>
    sanitizeSvgMarkup(
      STARTER_SVG_TEMPLATES[0].buildSvg({
        artist: activePreset.artist,
        title: activePreset.title,
        price: activePreset.price,
        condition: activePreset.condition,
        cta: activePreset.cta,
        accent: activePreset.accentHex,
      })
    )
  );

  // Playback & timeline
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);

  // Export & notifications
  const [isExportingWebM, setIsExportingWebM] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Cloudflare Pages Functions bindings health & optional passcode
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [studioPasscode, setStudioPasscode] = useState("");

  // Google Flow Bridge prompt & 50/day credit ledger
  const [flowPrompt, setFlowPrompt] = useState(DEFAULT_AI_VIDEO_PROMPT);
  const [ledger, setLedger] = useState<FlowCreditLedger>(() => loadLocalFlowLedger());

  // GitHub Actions FFmpeg cloud render job state
  const [cloudRender, setCloudRender] = useState<CloudRenderState>({
    status: "idle",
    jobId: null,
    runUrl: null,
    artifact: null,
    errorMessage: null,
    errorHint: null,
  });

  // Saved drafts (synced with D1 when available, localStorage fallback)
  const [drafts, setDrafts] = useState<SavedDraft[]>(() => loadLocalDrafts());

  // Hydrate Pages Functions health status on boot
  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthStatus | null) => {
        if (data) setHealth(data);
      })
      .catch(() => setHealth(null));
  }, []);

  // Hydrate D1 drafts & Flow credit ledger (sends optional studio passcode header)
  useEffect(() => {
    if (!health?.bindings?.d1) return;
    const headers: Record<string, string> = {};
    if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();
    if (health.passcodeRequired && !studioPasscode.trim()) return;

    fetch("/api/drafts", { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { configured?: boolean; drafts?: SavedDraft[] } | null) => {
        if (d?.configured && Array.isArray(d.drafts)) {
          setDrafts(d.drafts);
        }
      })
      .catch(() => null);

    fetch("/api/flow-credits", { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: FlowCreditLedger | null) => {
        if (c && c.configured) setLedger(c);
      })
      .catch(() => null);
  }, [health, studioPasscode]);

  // Poll GitHub Actions cloud render status when queued/in_progress
  useEffect(() => {
    if (
      !cloudRender.jobId ||
      (cloudRender.status !== "queued" && cloudRender.status !== "in_progress")
    ) {
      return;
    }

    const timer = window.setInterval(async () => {
      try {
        const headers: Record<string, string> = {};
        if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();
        const resp = await fetch(
          `/api/render/status?jobId=${encodeURIComponent(cloudRender.jobId!)}`,
          { headers }
        );
        if (!resp.ok) {
          if (resp.status === 401 || resp.status === 403) {
            const errData = (await resp.json().catch(() => ({}))) as ApiErrorPayload;
            setCloudRender((prev) => ({
              ...prev,
              status: "error",
              errorMessage: errData.error || `Status check rejected (HTTP ${resp.status}).`,
              errorHint: errData.hint || "Enter your studio passcode and retry.",
            }));
          }
          return;
        }
        const data = (await resp.json()) as {
          status: CloudRenderState["status"];
          runUrl?: string | null;
          artifact?: CloudRenderState["artifact"];
          errorMessage?: string | null;
        };
        setCloudRender((prev) => ({
          ...prev,
          status: data.status,
          runUrl: data.runUrl ?? prev.runUrl,
          artifact: data.artifact ?? null,
          errorMessage: data.errorMessage ?? null,
        }));
      } catch {
        // Keep polling on transient network blip
      }
    }, 5000);

    return () => window.clearInterval(timer);
  }, [cloudRender.jobId, cloudRender.status, studioPasscode]);

  // Revoke Flow video blob URL on unmount
  useEffect(() => {
    return () => {
      if (flowVideoUrl) URL.revokeObjectURL(flowVideoUrl);
    };
  }, [flowVideoUrl]);

  // Spacebar play/pause shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isFormEl =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (e.code === "Space" && !isFormEl && activeTab !== "specs") {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }

  function updateSettings(patch: Partial<StudioSettings>) {
    setSettings((prev) => ({ ...prev, ...patch }));
  }

  function applyTemplate(
    templateId: string,
    override?: { artist?: string; title?: string; price?: string; condition?: string; cta?: string }
  ) {
    const tpl = STARTER_SVG_TEMPLATES.find((t) => t.id === templateId) || STARTER_SVG_TEMPLATES[0];
    setActiveTemplateId(tpl.id);
    setSvgMarkup(
      sanitizeSvgMarkup(
        tpl.buildSvg({
          artist: override?.artist ?? artist,
          title: override?.title ?? recordTitle,
          price: override?.price ?? price,
          condition: override?.condition ?? condition,
          cta: override?.cta ?? cta,
          accent: "#C92A37",
        })
      )
    );
  }

  function handleSelectPreset(preset: ReferencePreset) {
    setSelectedPresetId(preset.id);
    setCustomRigUrl(null);
    setArtist(preset.artist);
    setRecordTitle(preset.title);
    setCondition(preset.condition);
    setPrice(preset.price);
    setCta(preset.cta);
    setCurrentTime(0);
    if (settings.mode === "flow-video") {
      updateSettings({ mode: "rig-photo" });
    }
    applyTemplate(activeTemplateId, {
      artist: preset.artist,
      title: preset.title,
      price: preset.price,
      condition: preset.condition,
      cta: preset.cta,
    });
    showToast(`Loaded preset: ${preset.title}`);
  }

  async function handleImageUpload(
    file: File | undefined,
    slot: "rig" | "sleeve" | "disc" | "label"
  ) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      showToast("Please upload a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast("Image exceeds the 15 MB studio limit.");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (slot === "rig") {
        setCustomRigUrl(dataUrl);
        updateSettings({ mode: "rig-photo" });
        showToast("Rig photograph loaded.");
      } else if (slot === "sleeve") {
        setSleeveUrl(dataUrl);
        updateSettings({ mode: "sleeve-composite" });
        showToast("Record sleeve artwork applied.");
      } else if (slot === "disc") {
        setDiscUrl(dataUrl);
        updateSettings({ mode: "sleeve-composite" });
        showToast("Vinyl disc texture applied.");
      } else if (slot === "label") {
        setLabelUrl(dataUrl);
        updateSettings({ mode: "sleeve-composite" });
        showToast("Center label artwork applied.");
      }
      setCurrentTime(0);
    } catch {
      showToast("Unable to read image file.");
    }
  }

  function handleImportFlowVideo(file: File | undefined) {
    if (!file) return;
    if (!/^video\/(mp4|webm|quicktime)$/.test(file.type)) {
      showToast("Please drop an MP4, WebM, or MOV video file.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      showToast("Video clip exceeds the 100 MB studio limit.");
      return;
    }
    if (flowVideoUrl) URL.revokeObjectURL(flowVideoUrl);
    const url = URL.createObjectURL(file);
    setFlowVideoUrl(url);
    setFlowVideoName(file.name);
    updateSettings({ mode: "flow-video" });
    setCurrentTime(0);
    setIsPlaying(true);
    showToast("Imported Flow clip beneath SVG layers.");
  }

  function handleClearFlowVideo() {
    if (flowVideoUrl) URL.revokeObjectURL(flowVideoUrl);
    setFlowVideoUrl(null);
    setFlowVideoName(null);
    if (settings.mode === "flow-video") {
      updateSettings({ mode: "rig-photo" });
    }
  }

  function handleDownloadCleanFrame() {
    const dataUrl = stageRef.current?.captureCleanFramePng();
    if (!dataUrl) {
      showToast("Canvas not ready yet.");
      return;
    }
    const a = document.createElement("a");
    const safeName = (recordTitle || "waxstage").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.href = dataUrl;
    a.download = `${safeName}-${settings.aspectRatio.replace(":", "x")}-frame.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast("Clean starting frame downloaded for Google Flow.");
  }

  async function handleExportWebM() {
    if (isExportingWebM) return;
    if (activeTab === "specs") {
      setActiveTab("studio");
      return;
    }
    const handle = stageRef.current;
    if (!handle) return;

    const wasPlaying = isPlaying;
    setIsPlaying(false);
    setIsExportingWebM(true);
    setExportProgress(0);

    try {
      const blob = await handle.exportWebM((pct) => setExportProgress(pct));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName = (recordTitle || "waxstage-promo")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      a.href = url;
      a.download = `${safeName}-${settings.aspectRatio.replace(":", "x")}-6s.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Exported clean 6-second WebM clip.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setIsExportingWebM(false);
      setExportProgress(0);
      if (wasPlaying) setIsPlaying(true);
    }
  }

  async function handleLogCreditSpend(model: FlowModelId, note: string) {
    const cost = model === "veo-3.1-lite" ? 10 : 15;
    if (health?.bindings?.d1) {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();
        const resp = await fetch("/api/flow-credits", {
          method: "POST",
          headers,
          body: JSON.stringify({ model, note, credits: cost }),
        });
        if (resp.ok) {
          const updated = (await resp.json()) as FlowCreditLedger;
          setLedger(updated);
          showToast(`Logged -${cost} Flow credits to D1.`);
          return;
        }
        if (resp.status === 401) {
          showToast("Studio passcode required to sync D1 — saved locally.");
        }
      } catch {
        // Fallback locally below
      }
    }

    const utcDate = getUtcDate();
    const entry: FlowCreditEntry = {
      id: `fc-local-${Date.now()}`,
      utcDate,
      model,
      credits: cost,
      note,
      createdAt: new Date().toISOString(),
    };
    const entries = [entry, ...ledger.entries.filter((e) => e.utcDate === utcDate)];
    const used = entries.reduce((s, e) => s + e.credits, 0);
    setLedger({
      ...ledger,
      utcDate,
      used,
      remaining: Math.max(0, FLOW_DAILY_LIMIT - used),
      entries,
    });
    try {
      localStorage.setItem(FLOW_LEDGER_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage errors
    }
    showToast(`Logged -${cost} Flow credits locally.`);
  }

  async function handleDeleteCreditEntry(id: string) {
    if (health?.bindings?.d1 && !id.startsWith("fc-local-")) {
      try {
        const headers: Record<string, string> = {};
        if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();
        const resp = await fetch(`/api/flow-credits?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers,
        });
        if (resp.ok) {
          const updated = (await resp.json()) as FlowCreditLedger;
          setLedger(updated);
          return;
        }
      } catch {
        // ignore
      }
    }
    const entries = ledger.entries.filter((e) => e.id !== id);
    const used = entries.reduce((s, e) => s + e.credits, 0);
    setLedger({
      ...ledger,
      used,
      remaining: Math.max(0, FLOW_DAILY_LIMIT - used),
      entries,
    });
    try {
      localStorage.setItem(FLOW_LEDGER_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore
    }
  }

  async function handleStartCloudRender() {
    setCloudRender({
      status: "dispatching",
      jobId: null,
      runUrl: null,
      artifact: null,
      errorMessage: null,
      errorHint: null,
    });

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();

      const resp = await fetch("/api/render/start", {
        method: "POST",
        headers,
        body: JSON.stringify({
          presetId: selectedPresetId,
          aspectRatio: settings.aspectRatio,
          motionPreset: settings.motionPreset,
          rpm: settings.rpm,
          artist,
          title: recordTitle,
          price,
          condition,
          cta,
          accentHex: "#C92A37",
          redGlow: settings.redGlowIntensity,
          showReflection: settings.showVinylReflection,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        jobId?: string;
      } & ApiErrorPayload;

      if (!resp.ok || !data.jobId) {
        setCloudRender({
          status: "error",
          jobId: null,
          runUrl: null,
          artifact: null,
          errorMessage: data.error || `Dispatch failed (HTTP ${resp.status}).`,
          errorHint: data.hint || null,
        });
        return;
      }

      setCloudRender({
        status: "queued",
        jobId: data.jobId,
        runUrl: null,
        artifact: null,
        errorMessage: null,
        errorHint: null,
      });
      showToast(`Cloud MP4 queued (${data.jobId}).`);
    } catch {
      setCloudRender({
        status: "error",
        jobId: null,
        runUrl: null,
        artifact: null,
        errorMessage: "Could not reach /api/render/start in this standalone preview.",
        errorHint: "Deploy to Cloudflare Pages and configure GITHUB_DISPATCH_TOKEN & GITHUB_REPO to run cloud FFmpeg renders.",
      });
    }
  }

  async function handleDownloadCloudArtifact(downloadPath: string, name: string) {
    try {
      const headers: Record<string, string> = {};
      if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();
      const resp = await fetch(downloadPath, { headers });
      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as ApiErrorPayload;
        showToast(errData.error || `Download failed (HTTP ${resp.status}).`);
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(name || "waxstage-promo").replace(/[^a-zA-Z0-9._-]+/g, "-")}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Downloaded ephemeral MP4 artifact ZIP.");
    } catch {
      showToast("Could not download artifact ZIP.");
    }
  }

  async function handleSaveDraft() {
    const draft: SavedDraft = {
      id: `draft-${Date.now()}`,
      savedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      name: `${artist} — ${recordTitle}`.slice(0, 40),
      presetId: selectedPresetId,
      recordTitle,
      artist,
      price,
      condition,
      cta,
      settings,
      svgTemplateId: activeTemplateId,
      svgMarkup,
    };

    const next = [draft, ...drafts].slice(0, 15);
    setDrafts(next);

    if (health?.bindings?.d1) {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();
        const resp = await fetch("/api/drafts", {
          method: "POST",
          headers,
          body: JSON.stringify(draft),
        });
        if (resp.ok) {
          showToast("Saved draft to Cloudflare D1.");
          return;
        }
        if (resp.status === 401) {
          showToast("Studio passcode required for D1 — saved locally.");
          try {
            localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return;
        }
      } catch {
        // Fallback locally
      }
    }

    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
      showToast("Saved draft locally.");
    } catch {
      showToast("Storage full — draft kept for this session.");
    }
  }

  function handleLoadDraft(draft: SavedDraft) {
    setSelectedPresetId(draft.presetId);
    setArtist(draft.artist);
    setRecordTitle(draft.recordTitle);
    setPrice(draft.price);
    setCondition(draft.condition);
    if (draft.cta) setCta(draft.cta);
    setSettings(draft.settings);
    setActiveTemplateId(draft.svgTemplateId);
    setSvgMarkup(sanitizeSvgMarkup(draft.svgMarkup));
    showToast(`Loaded draft: ${draft.name}`);
  }

  async function handleDeleteDraft(id: string) {
    const next = drafts.filter((d) => d.id !== id);
    setDrafts(next);
    if (health?.bindings?.d1) {
      const headers: Record<string, string> = {};
      if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();
      fetch(`/api/drafts/${encodeURIComponent(id)}`, { method: "DELETE", headers }).catch(() => null);
    }
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const rigPhotoUrl = customRigUrl || activePreset.imageUrl;

  return (
    <div className="flex min-h-screen flex-col bg-[#0C0D10] text-[#F2F4F7]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#242830] bg-[#0C0D10] px-5 lg:px-6">
        <button
          type="button"
          onClick={() => setActiveTab("studio")}
          className="font-display text-base font-semibold tracking-tight text-[#F2F4F7] whitespace-nowrap shrink-0"
        >
          WaxStage Studio
        </button>

        <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto">
          {(
            [
              { id: "studio", label: "Studio" },
              { id: "layers", label: "Layers" },
              { id: "flow", label: "Flow Bridge" },
              { id: "specs", label: "Spec Sheet" },
            ] as Array<{ id: ActiveTab; label: string }>
          ).map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`relative py-4 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? "text-[#F2F4F7]" : "text-[#A7AEB8] hover:text-[#F2F4F7]"
                }`}
              >
                {nav.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#C92A37]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleExportWebM}
            disabled={isExportingWebM}
            className="inline-flex items-center gap-2 rounded-md bg-[#C92A37] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#E03543] disabled:opacity-65"
          >
            <Download className="h-3.5 w-3.5" />
            {isExportingWebM ? `Recording ${exportProgress}%` : "Export 6s Clip"}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {activeTab === "specs" ? (
        <main className="flex-1 overflow-y-auto">
          <ForensicSpecSheet />
        </main>
      ) : (
        <main className="grid flex-1 grid-cols-1 lg:grid-cols-[292px_minmax(0,1fr)_328px] overflow-hidden lg:h-[calc(100vh-56px)]">
          {/* Left Rail */}
          <aside className="flex flex-col gap-5 overflow-y-auto border-b border-[#242830] bg-[#14161B] p-4 lg:border-b-0 lg:border-r">
            <section className="space-y-2">
              <div className="text-[11px] font-medium text-[#A7AEB8]">Stage Mode</div>
              <div className="grid grid-cols-3 gap-1 rounded-md border border-[#242830] bg-[#0C0D10] p-1">
                <button
                  type="button"
                  onClick={() => updateSettings({ mode: "rig-photo" })}
                  className={`rounded px-1.5 py-1.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                    settings.mode === "rig-photo"
                      ? "bg-[#1B1E25] text-[#F2F4F7]"
                      : "text-[#8E96A4] hover:text-[#F2F4F7]"
                  }`}
                >
                  Rig Photo
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ mode: "sleeve-composite" })}
                  className={`rounded px-1.5 py-1.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                    settings.mode === "sleeve-composite"
                      ? "bg-[#1B1E25] text-[#F2F4F7]"
                      : "text-[#8E96A4] hover:text-[#F2F4F7]"
                  }`}
                >
                  Sleeve/Disc
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!flowVideoUrl) {
                      setActiveTab("flow");
                      showToast("Drop a Google Flow MP4 in Flow Bridge first.");
                      return;
                    }
                    updateSettings({ mode: "flow-video" });
                  }}
                  className={`rounded px-1.5 py-1.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                    settings.mode === "flow-video"
                      ? "bg-[#1B1E25] text-[#F2F4F7]"
                      : "text-[#8E96A4] hover:text-[#F2F4F7]"
                  }`}
                >
                  Flow Clip
                </button>
              </div>
            </section>

            <section className="space-y-2 border-t border-[#242830] pt-4">
              <div className="text-[11px] font-medium text-[#A7AEB8]">Reference Presets</div>
              <div className="grid grid-cols-2 gap-2">
                {REFERENCE_PRESETS.map((preset) => {
                  const selected = selectedPresetId === preset.id && !customRigUrl;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`group overflow-hidden rounded-md border text-left transition-colors ${
                        selected
                          ? "border-[#C92A37] bg-[#0C0D10]"
                          : "border-[#242830] bg-[#0C0D10] hover:border-[#3A404D]"
                      }`}
                    >
                      <div className="aspect-[3/4] w-full overflow-hidden bg-[#08090B]">
                        <img
                          src={preset.imageUrl}
                          alt={preset.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="p-1.5">
                        <div className="truncate text-[11px] font-medium text-[#F2F4F7]">
                          {preset.artist}
                        </div>
                        <div className="truncate text-[10px] text-[#8E96A4]">{preset.title}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2.5 border-t border-[#242830] pt-4">
              <div className="text-[11px] font-medium text-[#A7AEB8]">
                {settings.mode === "flow-video"
                  ? "Imported Google Flow Clip"
                  : settings.mode === "rig-photo"
                  ? "Upload Stanton T.60 Photo"
                  : "Drop In Sleeve & Disc"}
              </div>

              {settings.mode === "flow-video" ? (
                <div className="rounded-md border border-[#242830] bg-[#0C0D10] px-3 py-2 text-[11px] text-[#D0D5DD] flex items-center justify-between gap-2">
                  <span className="truncate">{flowVideoName || "No video loaded"}</span>
                  {flowVideoUrl && (
                    <button
                      type="button"
                      onClick={handleClearFlowVideo}
                      className="text-[#8E96A4] hover:text-[#F2F4F7]"
                      aria-label="Clear Flow clip"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : settings.mode === "rig-photo" ? (
                <UploadSlot
                  label={customRigUrl ? "Custom Rig Photo Loaded" : "Drop or Select Rig Photo"}
                  hasFile={Boolean(customRigUrl)}
                  onFile={(f) => handleImageUpload(f, "rig")}
                  onClear={() => setCustomRigUrl(null)}
                />
              ) : (
                <div className="space-y-2">
                  <UploadSlot
                    label={sleeveUrl ? "Record Sleeve Loaded" : '12" Record Sleeve'}
                    hasFile={Boolean(sleeveUrl)}
                    onFile={(f) => handleImageUpload(f, "sleeve")}
                    onClear={() => setSleeveUrl(null)}
                  />
                  <UploadSlot
                    label={discUrl ? "Vinyl Disc Loaded" : "Vinyl Disc / Splatter (Optional)"}
                    hasFile={Boolean(discUrl)}
                    onFile={(f) => handleImageUpload(f, "disc")}
                    onClear={() => setDiscUrl(null)}
                  />
                  <UploadSlot
                    label={labelUrl ? "Center Label Loaded" : "Center Label Photo (Optional)"}
                    hasFile={Boolean(labelUrl)}
                    onFile={(f) => handleImageUpload(f, "label")}
                    onClear={() => setLabelUrl(null)}
                  />
                </div>
              )}
            </section>

            <section className="space-y-2 border-t border-[#242830] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#A7AEB8]">Record Listing</span>
                <button
                  type="button"
                  onClick={() => applyTemplate(activeTemplateId)}
                  className="text-[10px] font-medium text-[#C92A37] hover:text-[#E03543]"
                >
                  Sync to SVG
                </button>
              </div>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Artist"
                className="w-full rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
              />
              <input
                type="text"
                value={recordTitle}
                onChange={(e) => setRecordTitle(e.target.value)}
                placeholder="Album Title"
                className="w-full rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="Price"
                  className="w-full rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5 font-mono text-xs text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
                />
                <input
                  type="text"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  placeholder="Grade"
                  className="w-full rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                placeholder="Call to action"
                className="w-full rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
              />
            </section>

            <section className="space-y-2 border-t border-[#242830] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#A7AEB8]">
                  {health?.bindings?.d1 ? "D1 Drafts" : "Local Drafts"} ({drafts.length})
                </span>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E4E7EC] hover:text-[#C92A37]"
                >
                  <Save className="h-3 w-3" />
                  Save
                </button>
              </div>
              {drafts.length === 0 ? (
                <p className="text-[11px] text-[#6D7482]">No saved drafts yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {drafts.map((draft) => (
                    <div
                      key={draft.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadDraft(draft)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-[11px] font-medium text-[#F2F4F7]">
                          {draft.name}
                        </div>
                        <div className="text-[10px] text-[#6D7482]">
                          {draft.settings.aspectRatio} · {draft.savedAt.slice(0, 10)}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDraft(draft.id)}
                        className="rounded p-1 text-[#6D7482] hover:text-[#F06B75]"
                        aria-label="Delete draft"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>

          {/* Center Viewport */}
          <section className="flex flex-col gap-3 bg-[#0C0D10] p-4 min-h-[520px] lg:min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#A7AEB8]">
                <span className="font-medium text-[#F2F4F7]">{activePreset.artist}</span>
                <span aria-hidden="true">·</span>
                <span>{settings.aspectRatio === "9:16" ? "1080 × 1920" : "1920 × 1080"}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{settings.rpm === 33.33 ? "33⅓" : "45"} RPM</span>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-[#242830] bg-[#14161B] p-0.5">
                {(["9:16", "16:9"] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => updateSettings({ aspectRatio: ratio })}
                    className={`rounded px-2.5 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap ${
                      settings.aspectRatio === ratio
                        ? "bg-[#C92A37] text-white"
                        : "text-[#A7AEB8] hover:text-[#F2F4F7]"
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <CanvasStage
                ref={stageRef}
                settings={settings}
                preset={activePreset}
                rigPhotoUrl={rigPhotoUrl}
                sleeveUrl={sleeveUrl}
                discUrl={discUrl}
                labelUrl={labelUrl}
                flowVideoUrl={flowVideoUrl}
                recordTitle={recordTitle}
                artist={artist}
                svgMarkup={svgMarkup}
                currentTime={currentTime}
                isPlaying={isPlaying}
                onTimeUpdate={setCurrentTime}
              />
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-[#242830] bg-[#14161B] px-3.5 py-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#323743] bg-[#0C0D10] text-[#F2F4F7] transition-colors hover:border-[#C92A37]"
                  aria-label={isPlaying ? "Pause preview" : "Play preview"}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>

                <input
                  type="range"
                  min={0}
                  max={6}
                  step={0.02}
                  value={currentTime}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCurrentTime(Number(e.target.value));
                  }}
                  aria-label="Timeline scrub"
                  className="studio-slider flex-1"
                />

                <span className="w-[106px] shrink-0 text-right font-mono text-[11px] text-[#F2F4F7] tabular-nums">
                  {currentTime.toFixed(2)} / 6.00 s
                </span>

                <button
                  type="button"
                  onClick={() => setCurrentTime(0)}
                  className="rounded p-1.5 text-[#A7AEB8] hover:bg-[#242830] hover:text-[#F2F4F7]"
                  aria-label="Restart loop"
                  title="Restart 6s loop"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              {isExportingWebM && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0C0D10]">
                  <div
                    className="h-full bg-[#C92A37] transition-[width] duration-100"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              )}
            </div>
          </section>

          {/* Right Inspector Rail */}
          <aside className="overflow-y-auto border-t border-[#242830] bg-[#14161B] lg:border-t-0 lg:border-l">
            {activeTab === "layers" ? (
              <LayerEditorPanel
                svgMarkup={svgMarkup}
                onChangeSvg={setSvgMarkup}
                activeTemplateId={activeTemplateId}
                onSelectTemplate={(id) => applyTemplate(id)}
                settings={settings}
                onUpdateSettings={updateSettings}
                recordTitle={recordTitle}
                artist={artist}
                price={price}
                condition={condition}
                onApplyCopyToListing={(patch) => {
                  if (patch.cta) setCta(patch.cta);
                }}
                workersAiAvailable={Boolean(health?.bindings?.ai)}
                studioPasscode={studioPasscode}
              />
            ) : activeTab === "flow" ? (
              <FlowBridgePanel
                aspectRatio={settings.aspectRatio}
                motionPrompt={flowPrompt}
                onChangePrompt={setFlowPrompt}
                onResetPrompt={() => setFlowPrompt(DEFAULT_AI_VIDEO_PROMPT)}
                onDownloadCleanFrame={handleDownloadCleanFrame}
                flowVideoUrl={flowVideoUrl}
                flowVideoName={flowVideoName}
                onImportFlowVideo={handleImportFlowVideo}
                onClearFlowVideo={handleClearFlowVideo}
                ledger={ledger}
                onLogCreditSpend={handleLogCreditSpend}
                onDeleteCreditEntry={handleDeleteCreditEntry}
                cloudRender={cloudRender}
                githubDispatchReady={Boolean(health?.bindings?.githubDispatch)}
                passcodeRequired={Boolean(health?.passcodeRequired)}
                studioPasscode={studioPasscode}
                onChangePasscode={setStudioPasscode}
                onStartCloudRender={handleStartCloudRender}
                onDownloadArtifact={handleDownloadCloudArtifact}
              />
            ) : (
              <StudioControlsInspector
                settings={settings}
                onUpdateSettings={updateSettings}
                onResetSettings={() =>
                  setSettings((prev) => ({
                    ...DEFAULT_SETTINGS,
                    mode: prev.mode,
                    aspectRatio: prev.aspectRatio,
                  }))
                }
              />
            )}
          </aside>
        </main>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-md border border-[#323743] bg-[#14161B] px-3.5 py-2 text-xs font-medium text-[#F2F4F7] shadow-xl"
        >
          <Check className="h-3.5 w-3.5 text-[#C92A37]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

interface UploadSlotProps {
  label: string;
  hasFile: boolean;
  onFile: (file: File | undefined) => void;
  onClear: () => void;
}

function UploadSlot({ label, hasFile, onFile, onClear }: UploadSlotProps) {
  const [dragActive, setDragActive] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        onFile(e.dataTransfer.files?.[0]);
      }}
      className={`flex items-center justify-between gap-2 rounded-md border border-dashed px-3 py-2 text-[11px] transition-colors ${
        dragActive
          ? "border-[#C92A37] bg-[#C92A37]/10"
          : hasFile
          ? "border-[#3A404D] bg-[#0C0D10]"
          : "border-[#2A2F3A] bg-[#0C0D10] hover:border-[#434A59]"
      }`}
    >
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
        <Upload className="h-3.5 w-3.5 shrink-0 text-[#A7AEB8]" />
        <span className={`truncate ${hasFile ? "font-medium text-[#F2F4F7]" : "text-[#A7AEB8]"}`}>
          {label}
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {hasFile && (
        <button
          type="button"
          onClick={onClear}
          className="rounded p-0.5 text-[#8E96A4] hover:text-[#F2F4F7]"
          aria-label={`Clear ${label}`}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

interface StudioControlsInspectorProps {
  settings: StudioSettings;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onResetSettings: () => void;
}

function StudioControlsInspector({
  settings,
  onUpdateSettings,
  onResetSettings,
}: StudioControlsInspectorProps) {
  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4 text-xs text-[#E4E7EC]">
      <div className="flex items-center justify-between border-b border-[#242830] pb-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#F2F4F7]">Stage Controls</h2>
          <p className="mt-0.5 text-[11px] text-[#A7AEB8]">
            Stanton T.60 motion, lighting &amp; reflection tuning.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetSettings}
          className="inline-flex items-center gap-1 text-[10px] text-[#8E96A4] hover:text-[#F2F4F7]"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      <section className="space-y-2">
        <span className="text-[11px] font-medium text-[#A7AEB8]">6s Camera Motion</span>
        <div className="grid grid-cols-1 gap-1.5">
          {(
            [
              { id: "hook-push-in", title: "Hook Push-In", desc: "Smooth 0–6s zoom toward sleeve & stylus" },
              { id: "turntable-reveal", title: "Turntable Reveal", desc: "Vertical glide down onto spinning LP" },
              { id: "steady-spin", title: "Steady Spin", desc: "Locked frame for crisp artwork reading" },
            ] as Array<{ id: MotionPreset; title: string; desc: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onUpdateSettings({ motionPreset: m.id })}
              className={`rounded-md border px-3 py-2 text-left transition-colors ${
                settings.motionPreset === m.id
                  ? "border-[#C92A37] bg-[#C92A37]/12 text-[#F2F4F7]"
                  : "border-[#242830] bg-[#0C0D10] text-[#D0D5DD] hover:border-[#3A404D]"
              }`}
            >
              <div className="text-[12px] font-medium">{m.title}</div>
              <div className="mt-0.5 text-[10px] text-[#8E96A4]">{m.desc}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2 border-t border-[#242830] pt-4">
        <span className="text-[11px] font-medium text-[#A7AEB8]">Platter Speed</span>
        <div className="grid grid-cols-2 gap-1.5 rounded-md border border-[#242830] bg-[#0C0D10] p-1">
          {(
            [
              { rpm: 33.33, label: "33⅓ RPM" },
              { rpm: 45, label: "45 RPM" },
            ] as Array<{ rpm: SpinSpeed; label: string }>
          ).map((opt) => (
            <button
              key={opt.rpm}
              type="button"
              onClick={() => onUpdateSettings({ rpm: opt.rpm })}
              className={`rounded px-3 py-1.5 font-mono text-[11px] font-medium transition-colors ${
                settings.rpm === opt.rpm
                  ? "bg-[#1B1E25] text-[#F2F4F7]"
                  : "text-[#8E96A4] hover:text-[#F2F4F7]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-4 border-t border-[#242830] pt-4">
        <span className="text-[11px] font-medium text-[#A7AEB8]">Optics &amp; Wall Lighting</span>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#E4E7EC]">Right-Side Red Glow</span>
            <span className="font-mono text-[#F2F4F7] tabular-nums">
              {Math.round(settings.redGlowIntensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.05}
            value={settings.redGlowIntensity}
            onChange={(e) => onUpdateSettings({ redGlowIntensity: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-2">
          <label className="flex cursor-pointer items-center justify-between">
            <span className="text-[11px] text-[#E4E7EC]">Sleeve-to-Vinyl Reflection</span>
            <input
              type="checkbox"
              checked={settings.showVinylReflection}
              onChange={(e) => onUpdateSettings({ showVinylReflection: e.target.checked })}
              className="h-4 w-4 accent-[#C92A37]"
            />
          </label>
          {settings.showVinylReflection && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#8E96A4]">
                <span>Reflection Strength</span>
                <span className="font-mono tabular-nums">
                  {Math.round(settings.reflectionOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={settings.reflectionOpacity}
                onChange={(e) => onUpdateSettings({ reflectionOpacity: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label className="flex cursor-pointer items-center justify-between">
            <span className="text-[11px] text-[#E4E7EC]">Sleeve Shrink-Wrap Sheen</span>
            <input
              type="checkbox"
              checked={settings.showShrinkSheen}
              onChange={(e) => onUpdateSettings({ showShrinkSheen: e.target.checked })}
              className="h-4 w-4 accent-[#C92A37]"
            />
          </label>
          {settings.showShrinkSheen && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#8E96A4]">
                <span>Sheen Intensity</span>
                <span className="font-mono tabular-nums">
                  {Math.round(settings.shrinkSheenOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={settings.shrinkSheenOpacity}
                onChange={(e) => onUpdateSettings({ shrinkSheenOpacity: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          )}
        </div>

        {settings.mode === "sleeve-composite" && (
          <div className="space-y-2 pt-1">
            <span className="text-[11px] text-[#E4E7EC]">Vinyl Disc Pressing Color</span>
            <div className="flex items-center gap-2">
              {["#0B0C0F", "#7A161F", "#1B3B5C", "#D6CFC0", "#2A4A36"].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdateSettings({ vinylBaseColor: hex })}
                  aria-label={`Set vinyl color ${hex}`}
                  className={`h-6 w-6 rounded-full border transition-transform ${
                    settings.vinylBaseColor === hex
                      ? "scale-110 border-[#F2F4F7]"
                      : "border-[#323743] hover:scale-105"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={settings.vinylBaseColor}
                onChange={(e) => onUpdateSettings({ vinylBaseColor: e.target.value })}
                className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                title="Custom vinyl color"
              />
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-[#242830] pt-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#A7AEB8]">9:16 Safe Zones</span>
          <input
            type="checkbox"
            checked={settings.showSafeZone}
            onChange={(e) => onUpdateSettings({ showSafeZone: e.target.checked })}
            className="h-4 w-4 accent-[#C92A37]"
            aria-label="Toggle safe zone guides"
          />
        </div>
        {settings.showSafeZone && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1 rounded-md border border-[#242830] bg-[#0C0D10] p-1">
              {(
                [
                  { id: "universal", label: "All" },
                  { id: "tiktok", label: "TikTok" },
                  { id: "reels", label: "Reels" },
                ] as Array<{ id: SafeZonePlatform; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onUpdateSettings({ safeZonePlatform: p.id })}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                    settings.safeZonePlatform === p.id
                      ? "bg-[#1B1E25] text-[#F2F4F7]"
                      : "text-[#8E96A4] hover:text-[#F2F4F7]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#A7AEB8]">
              <span>Show IG 4:5 Feed Crop</span>
              <input
                type="checkbox"
                checked={settings.showInstagramGridCrop}
                onChange={(e) => onUpdateSettings({ showInstagramGridCrop: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#C92A37]"
              />
            </label>
            <p className="text-[10px] leading-relaxed text-[#6D7482]">
              Guides stay clear of TikTok &amp; Reels UI rails and are omitted during WebM and Flow frame exports.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

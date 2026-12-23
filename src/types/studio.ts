export type AspectRatio = "9:16" | "16:9";
export type StudioMode = "rig-photo" | "sleeve-composite" | "flow-video";
export type SpinSpeed = 33.33 | 45;
export type MotionPreset = "hook-push-in" | "turntable-reveal" | "steady-spin";
export type SafeZonePlatform = "universal" | "tiktok" | "reels";
export type ActiveTab = "studio" | "layers" | "flow" | "specs";
export type FlowModelId = "veo-3.1-lite" | "omni-flash-1.2";

export interface ReferencePreset {
  id: string;
  title: string;
  artist: string;
  label: string;
  condition: string;
  price: string;
  cta: string;
  imageUrl: string;
  accentHex: string;
  labelBgHex: string;
  labelInkHex: string;
  note: string;
}

export interface StudioSettings {
  mode: StudioMode;
  aspectRatio: AspectRatio;
  rpm: SpinSpeed;
  motionPreset: MotionPreset;
  showVinylReflection: boolean;
  reflectionOpacity: number;
  showShrinkSheen: boolean;
  shrinkSheenOpacity: number;
  redGlowIntensity: number;
  vinylBaseColor: string;
  showSafeZone: boolean;
  safeZonePlatform: SafeZonePlatform;
  showInstagramGridCrop: boolean;
  showSvgOverlay: boolean;
  overlayScale: number;
  overlayOffsetX: number;
  overlayOffsetY: number;
}

export interface SvgLayerDescriptor {
  id: string;
  label: string;
  visible: boolean;
  opacity: number;
  index: number;
}

export interface SvgTextNodeDescriptor {
  id: string;
  layerId: string;
  text: string;
  fill: string;
  fontSize: string;
}

export interface SvgColorSwatch {
  id: string;
  hex: string;
  count: number;
}

export interface SavedDraft {
  id: string;
  savedAt: string;
  name: string;
  presetId: string;
  recordTitle: string;
  artist: string;
  price: string;
  condition: string;
  cta?: string;
  settings: StudioSettings;
  svgTemplateId: string;
  svgMarkup: string;
}

export interface HealthStatus {
  ok: boolean;
  platform: string;
  bindings: {
    d1: boolean;
    ai: boolean;
    kv: boolean;
    githubDispatch: boolean;
  };
  passcodeRequired: boolean;
}

export interface CopySuggestion {
  headline: string;
  hook: string;
  cta: string;
  caption: string;
  hashtags: string[];
  accentHex: string;
  badgeHex: string;
  textHex: string;
}

export interface FlowCreditEntry {
  id: string;
  utcDate: string;
  model: FlowModelId;
  credits: number;
  note: string;
  createdAt: string;
}

export interface FlowCreditLedger {
  configured: boolean;
  utcDate: string;
  dailyLimit: number;
  used: number;
  remaining: number;
  peakWindow: boolean;
  entries: FlowCreditEntry[];
}

export interface CloudRenderState {
  status: "idle" | "dispatching" | "queued" | "in_progress" | "completed" | "failed" | "error";
  jobId: string | null;
  runUrl: string | null;
  artifact: {
    id: number;
    name: string;
    sizeBytes: number;
    downloadPath: string;
  } | null;
  errorMessage: string | null;
  errorHint: string | null;
}

export interface ApiErrorPayload {
  error?: string;
  hint?: string;
}

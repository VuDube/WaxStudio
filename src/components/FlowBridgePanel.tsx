import React, { useMemo, useState } from "react";
import {
  Copy,
  Check,
  Download,
  ExternalLink,
  Upload,
  X,
  Film,
  AlertCircle,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type {
  AspectRatio,
  CloudRenderState,
  FlowCreditLedger,
  FlowModelId,
} from "../types/studio";

interface FlowBridgePanelProps {
  aspectRatio: AspectRatio;
  motionPrompt: string;
  onChangePrompt: (next: string) => void;
  onResetPrompt: () => void;
  onDownloadCleanFrame: () => void;
  flowVideoUrl: string | null;
  flowVideoName: string | null;
  onImportFlowVideo: (file: File | undefined) => void;
  onClearFlowVideo: () => void;
  ledger: FlowCreditLedger;
  onLogCreditSpend: (model: FlowModelId, note: string) => void;
  onDeleteCreditEntry: (id: string) => void;
  cloudRender: CloudRenderState;
  githubDispatchReady: boolean;
  passcodeRequired: boolean;
  studioPasscode: string;
  onChangePasscode: (val: string) => void;
  onStartCloudRender: () => void;
  onDownloadArtifact: (downloadPath: string, name: string) => void;
}

const FLOW_MODELS: Array<{ id: FlowModelId; name: string; cost: number; detail: string }> = [
  { id: "veo-3.1-lite", name: "Veo 3.1 Lite", cost: 10, detail: "720p · ~5 clips/day free" },
  { id: "omni-flash-1.2", name: "Omni Flash 1.2", cost: 15, detail: "720p ≤10s · ~3 clips/day free" },
];

export const FlowBridgePanel: React.FC<FlowBridgePanelProps> = ({
  aspectRatio,
  motionPrompt,
  onChangePrompt,
  onResetPrompt,
  onDownloadCleanFrame,
  flowVideoUrl,
  flowVideoName,
  onImportFlowVideo,
  onClearFlowVideo,
  ledger,
  onLogCreditSpend,
  onDeleteCreditEntry,
  cloudRender,
  githubDispatchReady,
  passcodeRequired,
  studioPasscode,
  onChangePasscode,
  onStartCloudRender,
  onDownloadArtifact,
}) => {
  const [selectedModel, setSelectedModel] = useState<FlowModelId>("veo-3.1-lite");
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const selectedMeta = useMemo(
    () => FLOW_MODELS.find((m) => m.id === selectedModel) || FLOW_MODELS[0],
    [selectedModel]
  );

  const usagePct = Math.min(100, Math.round((ledger.used / ledger.dailyLimit) * 100));

  async function handleCopyPrompt() {
    await navigator.clipboard.writeText(motionPrompt).catch(() => null);
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 1800);
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4 text-xs text-[#E4E7EC]">
      {/* Title */}
      <div className="border-b border-[#242830] pb-3">
        <h2 className="font-display text-sm font-semibold text-[#F2F4F7]">Google Flow Bridge</h2>
        <p className="mt-0.5 text-[11px] text-[#A7AEB8]">
          Use your 50 free daily Flow credits safely, then composite crisp SVG layers here.
        </p>
      </div>

      {/* Free Daily Flow Credit Meter */}
      <section className="space-y-2 rounded-md border border-[#242830] bg-[#0C0D10] p-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#F2F4F7]">Daily Free Credits ({ledger.utcDate})</span>
          <span className="font-mono text-[#F2F4F7] tabular-nums">
            {ledger.remaining} / {ledger.dailyLimit}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1B1E25]">
          <div
            className="h-full bg-[#C92A37] transition-[width] duration-200"
            style={{ width: `${usagePct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-[#8E96A4]">
          <span>{ledger.configured ? "Synced via Cloudflare D1" : "Local browser ledger"}</span>
          <span>Resets 24h after 1st gen</span>
        </div>
        {ledger.peakWindow && (
          <div className="rounded border border-[#4A3620] bg-[#241A10] px-2 py-1.5 text-[10px] text-[#F2C98A]">
            Peak window active (14:00–17:00 UTC): Flow free tier may queue or throttle.
          </div>
        )}
      </section>

      {/* Step 1: Model + Export Clean Frame + Copy Prompt */}
      <section className="space-y-2.5 border-t border-[#242830] pt-4">
        <div className="text-[11px] font-medium text-[#A7AEB8]">1. Prepare Frame &amp; Prompt</div>
        <div className="grid grid-cols-2 gap-1.5">
          {FLOW_MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedModel(m.id)}
              className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                selectedModel === m.id
                  ? "border-[#C92A37] bg-[#C92A37]/12 text-[#F2F4F7]"
                  : "border-[#242830] bg-[#0C0D10] text-[#D0D5DD] hover:border-[#3A404D]"
              }`}
            >
              <div className="font-medium text-[11px]">{m.name}</div>
              <div className="mt-0.5 font-mono text-[10px] text-[#8E96A4] tabular-nums">
                {m.cost} cr
              </div>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[10px] text-[#8E96A4]">{selectedMeta.detail}</span>
          <button
            type="button"
            onClick={onResetPrompt}
            className="inline-flex items-center gap-1 text-[10px] text-[#8E96A4] hover:text-[#F2F4F7]"
          >
            <RotateCcw className="h-3 w-3" />
            Default
          </button>
        </div>

        <textarea
          rows={4}
          value={motionPrompt}
          onChange={(e) => onChangePrompt(e.target.value)}
          className="w-full resize-none rounded-md border border-[#242830] bg-[#0C0D10] p-2.5 text-[11px] leading-relaxed text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
        />

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onDownloadCleanFrame}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#323743] bg-[#0C0D10] px-2.5 py-2 text-[11px] font-medium text-[#F2F4F7] hover:border-[#C92A37]"
          >
            <Download className="h-3.5 w-3.5" />
            Save PNG
          </button>
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#323743] bg-[#0C0D10] px-2.5 py-2 text-[11px] font-medium text-[#F2F4F7] hover:border-[#C92A37]"
          >
            {copiedPrompt ? <Check className="h-3.5 w-3.5 text-[#C92A37]" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedPrompt ? "Copied" : "Copy Prompt"}
          </button>
        </div>
      </section>

      {/* Step 2: Launch Google Flow & Log Credits */}
      <section className="space-y-2 border-t border-[#242830] pt-4">
        <div className="text-[11px] font-medium text-[#A7AEB8]">2. Generate in Official Flow</div>
        <div className="grid grid-cols-[1fr_auto] gap-1.5">
          <a
            href="https://flow.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C92A37] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#E03543]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Google Flow
          </a>
          <button
            type="button"
            onClick={() => onLogCreditSpend(selectedModel, `${aspectRatio} promo clip`)}
            className="rounded-md border border-[#323743] bg-[#0C0D10] px-2.5 py-2 font-mono text-[10px] font-medium text-[#F2F4F7] hover:border-[#C92A37] tabular-nums whitespace-nowrap"
            title="Log credit spend after generating in Flow"
          >
            -{selectedMeta.cost} cr
          </button>
        </div>

        {ledger.entries.length > 0 && (
          <div className="space-y-1 pt-1">
            {ledger.entries.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded border border-[#242830] bg-[#0C0D10] px-2 py-1 text-[10px]"
              >
                <span className="truncate text-[#C2C8D1]">
                  {entry.model === "veo-3.1-lite" ? "Veo Lite" : "Omni Flash"} · -{entry.credits} cr
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteCreditEntry(entry.id)}
                  className="text-[#6D7482] hover:text-[#F06B75]"
                  aria-label="Remove credit entry"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Step 3: Re-Import Flow MP4 Under Crisp SVG Layers */}
      <section className="space-y-2 border-t border-[#242830] pt-4">
        <div className="text-[11px] font-medium text-[#A7AEB8]">3. Re-Import Flow Clip</div>
        <div className="flex items-center justify-between gap-2 rounded-md border border-dashed border-[#323743] bg-[#0C0D10] px-3 py-2.5">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
            <Upload className="h-3.5 w-3.5 shrink-0 text-[#A7AEB8]" />
            <span className={`truncate text-[11px] ${flowVideoUrl ? "font-medium text-[#F2F4F7]" : "text-[#A7AEB8]"}`}>
              {flowVideoName || "Drop Flow .mp4 / .webm clip"}
            </span>
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="sr-only"
              onChange={(e) => {
                onImportFlowVideo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {flowVideoUrl && (
            <button
              type="button"
              onClick={onClearFlowVideo}
              className="rounded p-0.5 text-[#8E96A4] hover:text-[#F2F4F7]"
              aria-label="Clear imported video"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <p className="text-[10px] leading-relaxed text-[#6D7482]">
          Imported clips loop underneath your editable SVG sale badges &amp; safe zones for instant WebM export.
        </p>
      </section>

      {/* Step 4: Cloud FFmpeg H.264 MP4 Encoder via Public GitHub Actions */}
      <section className="space-y-2.5 border-t border-[#242830] pt-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#F2F4F7]">4. Cloud FFmpeg MP4</span>
          <span className="text-[10px] text-[#8E96A4]">GitHub Free · 24h artifact</span>
        </div>
        <p className="text-[10px] leading-relaxed text-[#8E96A4]">
          Renders a TikTok/Reels-compliant <span className="font-mono text-[#C2C8D1]">H.264 yuv420p 30fps +faststart</span>{" "}
          6.00s MP4 from your active Stanton T.60 reference preset on public GitHub Actions (zero R2, zero VPS).
        </p>

        {passcodeRequired && (
          <input
            type="password"
            value={studioPasscode}
            onChange={(e) => onChangePasscode(e.target.value)}
            placeholder="Studio passcode"
            className="w-full rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5 text-[11px] text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
          />
        )}

        <button
          type="button"
          onClick={onStartCloudRender}
          disabled={
            cloudRender.status === "dispatching" ||
            cloudRender.status === "queued" ||
            cloudRender.status === "in_progress"
          }
          className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#C92A37] bg-[#C92A37]/15 px-3 py-2 text-[11px] font-semibold text-[#F2F4F7] hover:bg-[#C92A37] hover:text-white transition-colors disabled:opacity-60"
        >
          <Film className="h-3.5 w-3.5" />
          {cloudRender.status === "dispatching"
            ? "Dispatching to GitHub..."
            : cloudRender.status === "queued"
            ? "Queued on Linux runner..."
            : cloudRender.status === "in_progress"
            ? "Encoding H.264 MP4..."
            : `Render ${aspectRatio} MP4 via Actions`}
        </button>

        {!githubDispatchReady && cloudRender.status === "idle" && (
          <p className="text-[10px] text-[#8E96A4]">
            Connect <span className="font-mono text-[#C2C8D1]">GITHUB_DISPATCH_TOKEN</span> &amp;{" "}
            <span className="font-mono text-[#C2C8D1]">GITHUB_REPO</span> in Cloudflare Dashboard Secrets to
            activate cloud encoding. Instant browser WebM export works right now.
          </p>
        )}

        {(cloudRender.status === "error" || cloudRender.status === "failed") && cloudRender.errorMessage && (
          <div className="rounded-md border border-[#C92A37]/50 bg-[#C92A37]/10 p-2.5 text-[11px] text-[#F8D0D3]">
            <div className="flex items-start gap-1.5 font-medium">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F06B75]" />
              <span>{cloudRender.errorMessage}</span>
            </div>
            {cloudRender.errorHint && <p className="mt-1 pl-5 text-[10px] text-[#E8B2B6]">{cloudRender.errorHint}</p>}
          </div>
        )}

        {cloudRender.status === "completed" && cloudRender.artifact && (
          <div className="space-y-2 rounded-md border border-[#323743] bg-[#0C0D10] p-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#F2F4F7]">MP4 Ready (24h TTL)</span>
              <span className="font-mono text-[10px] text-[#8E96A4] tabular-nums">
                {(cloudRender.artifact.sizeBytes / 1024 / 1024).toFixed(2)} MB
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onDownloadArtifact(
                    cloudRender.artifact!.downloadPath,
                    cloudRender.artifact!.name
                  )
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded bg-[#C92A37] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#E03543]"
              >
                <Download className="h-3.5 w-3.5" />
                Download ZIP
              </button>
              {cloudRender.runUrl && (
                <a
                  href={cloudRender.runUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded border border-[#323743] px-2 py-1.5 text-[10px] text-[#A7AEB8] hover:text-[#F2F4F7]"
                >
                  Log
                </a>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

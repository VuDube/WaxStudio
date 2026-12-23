import React, { useMemo, useState } from "react";
import {
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Download,
  Sparkles,
  RotateCcw,
  AlertCircle,
  Check,
  Copy,
} from "lucide-react";
import type { ApiErrorPayload, CopySuggestion, StudioSettings } from "../types/studio";
import { STARTER_SVG_TEMPLATES } from "../data/starterSvgTemplates";
import {
  inspectSvgLayers,
  toggleSvgLayerVisibility,
  moveSvgLayerOrder,
  updateSvgTextContent,
  replaceSvgColor,
  downloadSvgFile,
  sanitizeSvgMarkup,
} from "../utils/svgLayers";

interface LayerEditorPanelProps {
  svgMarkup: string;
  onChangeSvg: (next: string) => void;
  activeTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  settings: StudioSettings;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  recordTitle: string;
  artist: string;
  price: string;
  condition: string;
  onApplyCopyToListing: (patch: { cta?: string }) => void;
  workersAiAvailable: boolean;
  studioPasscode: string;
}

export const LayerEditorPanel: React.FC<LayerEditorPanelProps> = ({
  svgMarkup,
  onChangeSvg,
  activeTemplateId,
  onSelectTemplate,
  settings,
  onUpdateSettings,
  recordTitle,
  artist,
  price,
  condition,
  onApplyCopyToListing,
  workersAiAvailable,
  studioPasscode,
}) => {
  const [prompt, setPrompt] = useState("Late-night crate-digging drop, urgent collector tone, crimson accent.");
  const [isGenerating, setIsGenerating] = useState(false);
  const [suggestion, setSuggestion] = useState<CopySuggestion | null>(null);
  const [suggestionSource, setSuggestionSource] = useState<"workers-ai" | "local" | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [appliedAccentHex, setAppliedAccentHex] = useState("#C92A37");

  const inspected = useMemo(() => inspectSvgLayers(svgMarkup), [svgMarkup]);
  const sanitizedPreview = useMemo(() => sanitizeSvgMarkup(svgMarkup), [svgMarkup]);

  function buildLocalFallbackSuggestion(): CopySuggestion {
    return {
      headline: "CLEAN PRESSING DROP",
      hook: `${artist} · ${condition} · ${price}`,
      cta: "DM to Claim",
      caption: `${artist} — ${recordTitle} (${condition}) spinning on the Stanton T.60. ${price}, ships tracked.`,
      hashtags: ["#vinylforsale", "#vinylcommunity", "#nowspinning", "#cratedigging"],
      accentHex: "#C92A37",
      badgeHex: "#C92A37",
      textHex: "#FFFFFF",
    };
  }

  async function handleGenerateCopy() {
    setIsGenerating(true);
    setAiError(null);
    setAiHint(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (studioPasscode.trim()) headers["X-Studio-Passcode"] = studioPasscode.trim();

      const resp = await fetch("/api/ai/copy", {
        method: "POST",
        headers,
        body: JSON.stringify({
          prompt,
          artist,
          title: recordTitle,
          price,
          condition,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        suggestion?: CopySuggestion;
      } & ApiErrorPayload;

      if (!resp.ok || !data.suggestion) {
        setAiError(data.error || `Workers AI unavailable (HTTP ${resp.status}).`);
        setAiHint(data.hint || null);
        // Explicitly labeled local template fallback so offline users stay unblocked
        setSuggestion(buildLocalFallbackSuggestion());
        setSuggestionSource("local");
        return;
      }

      setSuggestion(data.suggestion);
      setSuggestionSource("workers-ai");
    } catch {
      setAiError("Running in standalone preview without Cloudflare Workers AI binding.");
      setAiHint("Once deployed on Cloudflare Pages with the free AI binding, live Gemma 4 copy generation runs at zero cost (10,000 Neurons/day).");
      setSuggestion(buildLocalFallbackSuggestion());
      setSuggestionSource("local");
    } finally {
      setIsGenerating(false);
    }
  }

  function applySuggestionToSvg() {
    if (!suggestion) return;
    let updated = svgMarkup;
    // Swap previous dominant accent hex cleanly across repeated applications
    updated = replaceSvgColor(updated, appliedAccentHex, suggestion.accentHex);
    setAppliedAccentHex(suggestion.accentHex);
    // Update badge/kicker/CTA text nodes when present
    if (inspected.textNodes.some((t) => t.id === "txt-badge")) {
      updated = updateSvgTextContent(updated, "txt-badge", `${suggestion.headline} · ${condition}`);
    } else if (inspected.textNodes.some((t) => t.id === "txt-kicker")) {
      updated = updateSvgTextContent(updated, "txt-kicker", `${suggestion.headline} · ${condition}`);
    }
    if (inspected.textNodes.some((t) => t.id === "txt-cta")) {
      updated = updateSvgTextContent(updated, "txt-cta", `${suggestion.cta} · Ships Tracked`);
    }
    onChangeSvg(updated);
    onApplyCopyToListing({ cta: suggestion.cta });
  }

  async function copyCaptionText() {
    if (!suggestion) return;
    const text = `${suggestion.caption}\n\n${suggestion.hashtags.join(" ")}`;
    await navigator.clipboard.writeText(text).catch(() => null);
    setCopiedCaption(true);
    window.setTimeout(() => setCopiedCaption(false), 1800);
  }

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4 text-xs text-[#E4E7EC]">
      {/* Header row & toggle */}
      <div className="flex items-center justify-between border-b border-[#242830] pb-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#F2F4F7]">Editable SVG Layers</h2>
          <p className="mt-0.5 text-[11px] text-[#A7AEB8]">
            Sanitized vector overlays locked inside TikTok &amp; Reels safe zones.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateSettings({ showSvgOverlay: !settings.showSvgOverlay })}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
            settings.showSvgOverlay
              ? "border-[#C92A37] bg-[#C92A37]/15 text-[#F2F4F7]"
              : "border-[#242830] bg-[#0C0D10] text-[#A7AEB8] hover:text-[#F2F4F7]"
          }`}
        >
          {settings.showSvgOverlay ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {settings.showSvgOverlay ? "Visible" : "Hidden"}
        </button>
      </div>

      {/* Free Workers AI Copy & Palette Assistant */}
      <section className="space-y-2.5 rounded-md border border-[#242830] bg-[#0C0D10] p-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#F2F4F7]">Workers AI Copy &amp; Palette</span>
          <span className="text-[10px] text-[#8E96A4]">
            {workersAiAvailable ? "10k Neurons/day free" : "Local fallback ready"}
          </span>
        </div>
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe vibe, genre, urgency, or color direction..."
          className="w-full resize-none rounded-md border border-[#242830] bg-[#14161B] p-2 text-[11px] text-[#F2F4F7] placeholder:text-[#6D7482] focus:border-[#C92A37] focus:outline-none"
        />
        <button
          type="button"
          onClick={handleGenerateCopy}
          disabled={isGenerating}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#C92A37] px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#E03543] disabled:opacity-60"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {isGenerating ? "Generating Hook & Palette..." : "Generate Drop Copy & Palette"}
        </button>

        {aiError && (
          <div className="rounded-md border border-[#323743] bg-[#14161B] p-2 text-[10px] text-[#D0D5DD]">
            <div className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#E0A1A6]" />
              <span>{aiError}</span>
            </div>
            {aiHint && <p className="mt-1 pl-4 text-[#8E96A4]">{aiHint}</p>}
          </div>
        )}

        {suggestion && (
          <div className="space-y-2 border-t border-[#242830] pt-2.5 text-[11px]">
            <div className="flex items-center justify-between text-[10px] text-[#8E96A4]">
              <span>
                Source: {suggestionSource === "workers-ai" ? "Cloudflare Workers AI" : "Local Suggestion"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-3 w-3 rounded-sm border border-white/20"
                  style={{ backgroundColor: suggestion.accentHex }}
                />
                <span className="font-mono">{suggestion.accentHex}</span>
              </span>
            </div>
            <div className="font-medium text-[#F2F4F7]">{suggestion.headline}</div>
            <div className="text-[#A7AEB8]">{suggestion.caption}</div>
            <div className="font-mono text-[10px] text-[#8E96A4]">{suggestion.hashtags.join(" ")}</div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={applySuggestionToSvg}
                className="rounded-md border border-[#C92A37] bg-[#C92A37]/15 px-2 py-1.5 text-[11px] font-medium text-[#F2F4F7] hover:bg-[#C92A37]/25"
              >
                Apply to SVG
              </button>
              <button
                type="button"
                onClick={copyCaptionText}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-[#323743] bg-[#14161B] px-2 py-1.5 text-[11px] font-medium text-[#E4E7EC] hover:border-[#4A5263]"
              >
                {copiedCaption ? <Check className="h-3 w-3 text-[#C92A37]" /> : <Copy className="h-3 w-3" />}
                {copiedCaption ? "Copied" : "Copy Caption"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Starter vector packs */}
      <section className="space-y-2 border-t border-[#242830] pt-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#A7AEB8]">Starter Vector Packs</span>
          <button
            type="button"
            onClick={() => downloadSvgFile(svgMarkup, `${recordTitle || "waxstage"}-overlay.svg`)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E4E7EC] hover:text-[#C92A37] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export .svg
          </button>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {STARTER_SVG_TEMPLATES.map((tpl) => {
            const active = activeTemplateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectTemplate(tpl.id)}
                className={`rounded-md border px-3 py-2 text-left transition-colors ${
                  active
                    ? "border-[#C92A37] bg-[#C92A37]/12 text-[#F2F4F7]"
                    : "border-[#242830] bg-[#0C0D10] text-[#D0D5DD] hover:border-[#3A404D]"
                }`}
              >
                <div className="font-medium text-[12px]">{tpl.name}</div>
                <div className="mt-0.5 text-[11px] text-[#8E96A4]">{tpl.description}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live layer stack (<g> nodes) */}
      <section className="space-y-2 border-t border-[#242830] pt-4">
        <span className="text-[11px] font-medium text-[#A7AEB8]">
          Layer Stack ({inspected.layers.length})
        </span>
        {inspected.layers.length === 0 ? (
          <p className="rounded-md border border-[#242830] bg-[#0C0D10] p-3 text-[11px] text-[#8E96A4]">
            No &lt;g&gt; groups detected in current SVG.
          </p>
        ) : (
          <div className="space-y-1.5">
            {[...inspected.layers].reverse().map((layer, revIdx) => {
              const isTop = revIdx === 0;
              const isBottom = revIdx === inspected.layers.length - 1;
              return (
                <div
                  key={layer.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => onChangeSvg(toggleSvgLayerVisibility(svgMarkup, layer.id))}
                    className={`flex min-w-0 flex-1 items-center gap-2 text-left transition-colors ${
                      layer.visible ? "text-[#F2F4F7]" : "text-[#6D7482] line-through"
                    }`}
                  >
                    {layer.visible ? (
                      <Eye className="h-3.5 w-3.5 shrink-0 text-[#A7AEB8]" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#6D7482]" />
                    )}
                    <span className="truncate text-[12px] font-medium">{layer.label}</span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={() => onChangeSvg(moveSvgLayerOrder(svgMarkup, layer.id, "up"))}
                      className="rounded p-1 text-[#A7AEB8] hover:bg-[#242830] hover:text-[#F2F4F7] disabled:opacity-30"
                      title="Move layer forward"
                      aria-label={`Move ${layer.label} forward`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={() => onChangeSvg(moveSvgLayerOrder(svgMarkup, layer.id, "down"))}
                      className="rounded p-1 text-[#A7AEB8] hover:bg-[#242830] hover:text-[#F2F4F7] disabled:opacity-30"
                      title="Move layer backward"
                      aria-label={`Move ${layer.label} backward`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live text copy editor */}
      <section className="space-y-2 border-t border-[#242830] pt-4">
        <span className="text-[11px] font-medium text-[#A7AEB8]">Live Text Copy</span>
        <div className="space-y-2">
          {inspected.textNodes.map((tn) => (
            <label key={tn.id} className="block space-y-1">
              <span className="text-[10px] font-mono text-[#7D8592]">{tn.id}</span>
              <input
                type="text"
                value={tn.text}
                onChange={(e) => onChangeSvg(updateSvgTextContent(svgMarkup, tn.id, e.target.value))}
                className="w-full rounded-md border border-[#242830] bg-[#0C0D10] px-2.5 py-1.5 text-[12px] text-[#F2F4F7] focus:border-[#C92A37] focus:outline-none"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Color restyling swatches */}
      {inspected.colors.length > 0 && (
        <section className="space-y-2 border-t border-[#242830] pt-4">
          <span className="text-[11px] font-medium text-[#A7AEB8]">Color Restyling</span>
          <div className="grid grid-cols-2 gap-2">
            {inspected.colors.map((swatch) => (
              <label
                key={swatch.id}
                className="flex items-center gap-2 rounded-md border border-[#242830] bg-[#0C0D10] px-2 py-1.5 cursor-pointer hover:border-[#3A404D]"
              >
                <input
                  type="color"
                  value={swatch.hex}
                  onChange={(e) => onChangeSvg(replaceSvgColor(svgMarkup, swatch.hex, e.target.value))}
                  className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span className="font-mono text-[11px] text-[#D0D5DD] tabular-nums">{swatch.hex}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      {/* Overlay position and scale */}
      <section className="space-y-3 border-t border-[#242830] pt-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#A7AEB8]">Placement &amp; Scale</span>
          <button
            type="button"
            onClick={() => onUpdateSettings({ overlayScale: 1, overlayOffsetX: 0, overlayOffsetY: 0 })}
            className="inline-flex items-center gap-1 text-[10px] text-[#8E96A4] hover:text-[#F2F4F7]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#A7AEB8]">Scale</span>
            <span className="font-mono text-[#F2F4F7] tabular-nums">
              {Math.round(settings.overlayScale * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.35}
            step={0.01}
            value={settings.overlayScale}
            onChange={(e) => onUpdateSettings({ overlayScale: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#A7AEB8]">Horizontal Offset</span>
            <span className="font-mono text-[#F2F4F7] tabular-nums">{settings.overlayOffsetX} px</span>
          </div>
          <input
            type="range"
            min={-240}
            max={240}
            step={2}
            value={settings.overlayOffsetX}
            onChange={(e) => onUpdateSettings({ overlayOffsetX: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#A7AEB8]">Vertical Offset</span>
            <span className="font-mono text-[#F2F4F7] tabular-nums">{settings.overlayOffsetY} px</span>
          </div>
          <input
            type="range"
            min={-360}
            max={360}
            step={2}
            value={settings.overlayOffsetY}
            onChange={(e) => onUpdateSettings({ overlayOffsetY: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
      </section>

      {/* Isolated sanitized SVG preview */}
      <section className="space-y-2 border-t border-[#242830] pt-4">
        <span className="text-[11px] font-medium text-[#A7AEB8]">Sanitized Vector Preview</span>
        <div
          className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-md border border-[#242830] bg-[#0C0D10]"
          style={{
            backgroundImage:
              "linear-gradient(45deg, #14161B 25%, transparent 25%), linear-gradient(-45deg, #14161B 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #14161B 75%), linear-gradient(-45deg, transparent 75%, #14161B 75%)",
            backgroundSize: "16px 16px",
            backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
          }}
          // Safe: sanitized via DOMPurify with { USE_PROFILES: { svg: true } }
          dangerouslySetInnerHTML={{
            __html: sanitizedPreview.replace(
              "<svg ",
              '<svg style="max-height:100%;max-width:100%;height:100%;width:auto;" '
            ),
          }}
        />
      </section>
    </div>
  );
};

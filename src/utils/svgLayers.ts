import DOMPurify from "dompurify";
import type { SvgColorSwatch, SvgLayerDescriptor, SvgTextNodeDescriptor } from "../types/studio";

export function sanitizeSvgMarkup(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true },
    ADD_ATTR: ["data-layer-name", "letter-spacing", "text-anchor", "fill-opacity", "stroke-opacity"],
  });
}

function parseSvgDoc(markup: string): { doc: Document; svg: SVGSVGElement | null } {
  const safe = sanitizeSvgMarkup(markup);
  const parser = new DOMParser();
  const doc = parser.parseFromString(safe, "image/svg+xml");
  const svg = doc.querySelector("svg");
  return { doc, svg };
}

function serializeSvg(svg: SVGSVGElement): string {
  const serializer = new XMLSerializer();
  return sanitizeSvgMarkup(serializer.serializeToString(svg));
}

function ensureElementIds(svg: SVGSVGElement) {
  const groups = Array.from(svg.children).filter((el) => el.tagName.toLowerCase() === "g");
  groups.forEach((g, idx) => {
    if (!g.id) g.id = `layer-${idx + 1}`;
  });
  const texts = Array.from(svg.querySelectorAll("text"));
  texts.forEach((t, idx) => {
    if (!t.id) t.id = `text-${idx + 1}`;
  });
}

export function inspectSvgLayers(markup: string): {
  layers: SvgLayerDescriptor[];
  textNodes: SvgTextNodeDescriptor[];
  colors: SvgColorSwatch[];
} {
  const { svg } = parseSvgDoc(markup);
  if (!svg) return { layers: [], textNodes: [], colors: [] };
  ensureElementIds(svg);

  const layers: SvgLayerDescriptor[] = Array.from(svg.children)
    .filter((el) => el.tagName.toLowerCase() === "g")
    .map((el, index) => {
      const display = el.getAttribute("display");
      const opacityAttr = el.getAttribute("opacity");
      const label =
        el.getAttribute("data-layer-name") ||
        el.id.replace(/^layer-/, "").replace(/[-_]/g, " ");
      return {
        id: el.id,
        label: label.charAt(0).toUpperCase() + label.slice(1),
        visible: display !== "none",
        opacity: opacityAttr ? Number(opacityAttr) : 1,
        index,
      };
    });

  const textNodes: SvgTextNodeDescriptor[] = Array.from(svg.querySelectorAll("text")).map((el) => {
    const parentGroup = el.closest("g");
    return {
      id: el.id,
      layerId: parentGroup?.id || "",
      text: el.textContent || "",
      fill: el.getAttribute("fill") || "#FFFFFF",
      fontSize: el.getAttribute("font-size") || "24",
    };
  });

  const colorCounts = new Map<string, number>();
  svg.querySelectorAll("*").forEach((el) => {
    ["fill", "stroke"].forEach((attr) => {
      const val = el.getAttribute(attr);
      if (val && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
        const hex = val.trim().toUpperCase();
        colorCounts.set(hex, (colorCounts.get(hex) || 0) + 1);
      }
    });
  });

  const colors: SvgColorSwatch[] = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([hex, count], idx) => ({ id: `swatch-${idx}-${hex}`, hex, count }));

  return { layers, textNodes, colors };
}

export function toggleSvgLayerVisibility(markup: string, layerId: string): string {
  const { svg } = parseSvgDoc(markup);
  if (!svg) return markup;
  ensureElementIds(svg);
  const el = svg.querySelector(`#${CSS.escape(layerId)}`);
  if (!el) return markup;
  if (el.getAttribute("display") === "none") {
    el.removeAttribute("display");
  } else {
    el.setAttribute("display", "none");
  }
  return serializeSvg(svg);
}

export function moveSvgLayerOrder(markup: string, layerId: string, direction: "up" | "down"): string {
  const { svg } = parseSvgDoc(markup);
  if (!svg) return markup;
  ensureElementIds(svg);
  const groups = Array.from(svg.children).filter((el) => el.tagName.toLowerCase() === "g");
  const idx = groups.findIndex((g) => g.id === layerId);
  if (idx === -1) return markup;

  // Moving "up" in the visual stack means later in SVG DOM order (painted on top)
  if (direction === "up" && idx < groups.length - 1) {
    const target = groups[idx + 1];
    svg.insertBefore(target, groups[idx]);
  } else if (direction === "down" && idx > 0) {
    const prev = groups[idx - 1];
    svg.insertBefore(groups[idx], prev);
  }
  return serializeSvg(svg);
}

export function updateSvgTextContent(markup: string, textId: string, newText: string): string {
  const { svg } = parseSvgDoc(markup);
  if (!svg) return markup;
  ensureElementIds(svg);
  const el = svg.querySelector(`#${CSS.escape(textId)}`);
  if (!el) return markup;
  el.textContent = newText;
  return serializeSvg(svg);
}

export function replaceSvgColor(markup: string, oldHex: string, newHex: string): string {
  const { svg } = parseSvgDoc(markup);
  if (!svg) return markup;
  const target = oldHex.trim().toUpperCase();
  svg.querySelectorAll("*").forEach((el) => {
    ["fill", "stroke"].forEach((attr) => {
      const val = el.getAttribute(attr);
      if (val && val.trim().toUpperCase() === target) {
        el.setAttribute(attr, newHex);
      }
    });
  });
  return serializeSvg(svg);
}

export function downloadSvgFile(markup: string, filename: string) {
  const safe = sanitizeSvgMarkup(markup);
  const blob = new Blob([safe], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".svg") ? filename : `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

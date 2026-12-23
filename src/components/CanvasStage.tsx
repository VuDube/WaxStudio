import React, { useEffect, useImperativeHandle, useRef, forwardRef } from "react";
import type { ReferencePreset, StudioSettings } from "../types/studio";
import { SAFE_ZONES_9X16 } from "../data/stantonSpec";
import { sanitizeSvgMarkup } from "../utils/svgLayers";

export interface CanvasStageHandle {
  captureCleanFramePng: () => string | null;
  exportWebM: (onProgress: (pct: number) => void) => Promise<Blob>;
}

interface CanvasStageProps {
  settings: StudioSettings;
  preset: ReferencePreset;
  rigPhotoUrl: string;
  sleeveUrl: string | null;
  discUrl: string | null;
  labelUrl: string | null;
  flowVideoUrl: string | null;
  recordTitle: string;
  artist: string;
  svgMarkup: string;
  currentTime: number;
  isPlaying: boolean;
  onTimeUpdate: (t: number) => void;
}

const DURATION_SEC = 6.0;

function loadImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
}

function easeInOutSine(x: number): number {
  return -(Math.cos(Math.PI * Math.min(1, Math.max(0, x))) - 1) / 2;
}

// Deterministic pseudo-random for stone wall grain so frames never flicker
function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export const CanvasStage = forwardRef<CanvasStageHandle, CanvasStageProps>(
  function CanvasStage(
    {
      settings,
      preset,
      rigPhotoUrl,
      sleeveUrl,
      discUrl,
      labelUrl,
      flowVideoUrl,
      recordTitle,
      artist,
      svgMarkup,
      currentTime,
      isPlaying,
      onTimeUpdate,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rigImgRef = useRef<HTMLImageElement | null>(null);
    const sleeveImgRef = useRef<HTMLImageElement | null>(null);
    const discImgRef = useRef<HTMLImageElement | null>(null);
    const labelImgRef = useRef<HTMLImageElement | null>(null);
    const flowVideoRef = useRef<HTMLVideoElement | null>(null);
    const svgImgRef = useRef<HTMLImageElement | null>(null);
    const wallCacheRef = useRef<{ w: number; h: number; canvas: HTMLCanvasElement } | null>(null);

    const timeRef = useRef(currentTime);
    const isRecordingRef = useRef(false);
    const settingsRef = useRef(settings);
    const presetRef = useRef(preset);
    const recordMetaRef = useRef({ recordTitle, artist });

    useEffect(() => {
      timeRef.current = currentTime;
    }, [currentTime]);

    useEffect(() => {
      settingsRef.current = settings;
    }, [settings]);

    useEffect(() => {
      presetRef.current = preset;
    }, [preset]);

    useEffect(() => {
      recordMetaRef.current = { recordTitle, artist };
    }, [recordTitle, artist]);

    // Preload rig photo
    useEffect(() => {
      let active = true;
      loadImage(rigPhotoUrl).then((img) => {
        if (active) rigImgRef.current = img;
      });
      return () => {
        active = false;
      };
    }, [rigPhotoUrl]);

    // Preload sleeve image
    useEffect(() => {
      let active = true;
      loadImage(sleeveUrl).then((img) => {
        if (active) sleeveImgRef.current = img;
      });
      return () => {
        active = false;
      };
    }, [sleeveUrl]);

    // Preload disc image
    useEffect(() => {
      let active = true;
      loadImage(discUrl).then((img) => {
        if (active) discImgRef.current = img;
      });
      return () => {
        active = false;
      };
    }, [discUrl]);

    // Preload label image
    useEffect(() => {
      let active = true;
      loadImage(labelUrl).then((img) => {
        if (active) labelImgRef.current = img;
      });
      return () => {
        active = false;
      };
    }, [labelUrl]);

    // Preload imported Google Flow video element
    useEffect(() => {
      if (!flowVideoUrl) {
        if (flowVideoRef.current) {
          flowVideoRef.current.pause();
          flowVideoRef.current.src = "";
          flowVideoRef.current = null;
        }
        return;
      }
      const video = document.createElement("video");
      video.src = flowVideoUrl;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      video.crossOrigin = "anonymous";
      video.load();
      flowVideoRef.current = video;
      return () => {
        video.pause();
        video.src = "";
      };
    }, [flowVideoUrl]);

    // Keep imported video play/pause & scrub synchronized
    useEffect(() => {
      const video = flowVideoRef.current;
      if (!video || settings.mode !== "flow-video") return;
      if (isPlaying) {
        video.play().catch(() => null);
      } else {
        video.pause();
        if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
          video.currentTime = currentTime % video.duration;
        }
      }
    }, [isPlaying, currentTime, settings.mode, flowVideoUrl]);

    // Rasterize sanitized SVG overlay to Image for crisp canvas + WebM compositing
    useEffect(() => {
      if (!svgMarkup) {
        svgImgRef.current = null;
        return;
      }
      const safe = sanitizeSvgMarkup(svgMarkup);
      const blob = new Blob([safe], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      let active = true;
      const img = new Image();
      img.onload = () => {
        if (active) svgImgRef.current = img;
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
      };
      img.src = url;
      return () => {
        active = false;
      };
    }, [svgMarkup]);

    // Build cached stacked dark charcoal slate ledger stone wall texture
    function getSlateWallCanvas(w: number, h: number): HTMLCanvasElement {
      const cached = wallCacheRef.current;
      if (cached && cached.w === w && cached.h === h) return cached.canvas;

      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const ctx = off.getContext("2d")!;

      // Deep mortar base
      ctx.fillStyle = "#101114";
      ctx.fillRect(0, 0, w, h);

      const courseH = Math.round(Math.max(44, h * 0.048));
      const rows = Math.ceil(h / courseH) + 1;

      for (let r = 0; r < rows; r++) {
        const y = r * courseH;
        const offset = (r % 2) * 0.36;
        let x = -offset * w * 0.35;
        let col = 0;
        while (x < w + 100) {
          const rand = seededRand(r * 31 + col * 17);
          const stoneW = Math.round(w * (0.18 + rand * 0.14));
          const shade = Math.round(28 + seededRand(r * 13 + col * 29) * 20);
          const grad = ctx.createLinearGradient(x, y, x, y + courseH);
          grad.addColorStop(0, `rgb(${shade + 10}, ${shade + 10}, ${shade + 13})`);
          grad.addColorStop(0.28, `rgb(${shade + 2}, ${shade + 2}, ${shade + 4})`);
          grad.addColorStop(0.85, `rgb(${shade - 6}, ${shade - 6}, ${shade - 5})`);
          grad.addColorStop(1, `rgb(${shade - 12}, ${shade - 12}, ${shade - 11})`);
          ctx.fillStyle = grad;
          ctx.fillRect(x + 2, y + 2, stoneW - 4, courseH - 4);

          // Split-face ledger rock ridges
          for (let s = 0; s < 5; s++) {
            const ry = y + 5 + seededRand(r * 7 + col * 19 + s * 3) * (courseH - 12);
            const alpha = 0.05 + seededRand(r * 11 + col * 7 + s * 5) * 0.08;
            ctx.fillStyle = s % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha + 0.08})`;
            ctx.fillRect(x + 4, ry, stoneW - 8, 2 + seededRand(s + col) * 4);
          }

          // Top chisel highlight catching overhead LED
          ctx.fillStyle = "rgba(215, 222, 232, 0.08)";
          ctx.fillRect(x + 2, y + 2, stoneW - 4, 2);

          // Subtle shadow seam bottom
          ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
          ctx.fillRect(x, y + courseH - 2, stoneW, 2);

          x += stoneW;
          col++;
        }
      }

      wallCacheRef.current = { w, h, canvas: off };
      return off;
    }

    function drawFrame(t: number, includeGuides: boolean, includeSvg = true) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const s = settingsRef.current;
      const w = s.aspectRatio === "9:16" ? 1080 : 1920;
      const h = s.aspectRatio === "9:16" ? 1920 : 1080;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.save();
      ctx.fillStyle = "#0C0D10";
      ctx.fillRect(0, 0, w, h);

      // Compute 6-second camera motion transform
      const p = t / DURATION_SEC;
      let camScale = 1;
      let camX = 0;
      let camY = 0;

      if (s.motionPreset === "hook-push-in") {
        camScale = 1.0 + 0.055 * easeOutCubic(Math.min(1, p * 1.15));
        camY = -h * 0.012 * easeInOutSine(p);
      } else if (s.motionPreset === "turntable-reveal") {
        camScale = 1.06 - 0.03 * easeInOutSine(p);
        camY = h * 0.025 * (1 - easeOutCubic(Math.min(1, p * 1.3)));
        camX = w * 0.01 * Math.sin(p * Math.PI);
      } else {
        camScale = 1.01 + 0.01 * Math.sin(p * Math.PI * 2);
      }

      ctx.translate(w / 2 + camX, h / 2 + camY);
      ctx.scale(camScale, camScale);
      ctx.translate(-w / 2, -h / 2);

      // Angular velocity exact to 33.33 or 45 RPM
      const discAngle = (s.rpm / 60) * Math.PI * 2 * t;

      if (s.mode === "flow-video" && flowVideoRef.current && flowVideoRef.current.readyState >= 2) {
        const vid = flowVideoRef.current;
        const vidAspect = vid.videoWidth / Math.max(1, vid.videoHeight);
        const canvasAspect = w / h;
        let dw = w;
        let dh = h;
        let vx = 0;
        let vy = 0;
        if (vidAspect > canvasAspect) {
          dh = h;
          dw = h * vidAspect;
          vx = (w - dw) / 2;
        } else {
          dw = w;
          dh = w / vidAspect;
          vy = (h - dh) / 2;
        }
        ctx.drawImage(vid, vx, vy, dw, dh);
      } else if (s.mode === "rig-photo" && rigImgRef.current) {
        drawRigPhotoStage(ctx, w, h, rigImgRef.current, s, t, discAngle);
      } else {
        drawCompositeStage(ctx, w, h, s, presetRef.current, recordMetaRef.current, t, discAngle);
      }

      ctx.restore();

      // Subtle cinematic dark vignette framing
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.78);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Editable sanitized SVG layer overlay (omitted when exporting clean starting frames for Google Flow)
      if (includeSvg && s.showSvgOverlay && svgImgRef.current) {
        const img = svgImgRef.current;
        const baseScale = s.aspectRatio === "9:16" ? 1 : 0.76;
        const drawScale = baseScale * s.overlayScale;
        const drawW = 1080 * drawScale;
        const drawH = 1920 * drawScale;
        const dx = (w - drawW) / 2 + s.overlayOffsetX;
        const dy = (h - drawH) / 2 + s.overlayOffsetY;

        ctx.save();
        // Smooth subtle entry during first 0.45s of 6s clip
        const introAlpha = Math.min(1, t / 0.42);
        const introLift = (1 - easeOutCubic(Math.min(1, t / 0.42))) * 20;
        ctx.globalAlpha = t < 0.01 ? 1 : introAlpha;
        ctx.drawImage(img, dx, dy + introLift, drawW, drawH);
        ctx.restore();
      }

      // Platform safe-zone guides (never drawn when exporting WebM / AI frame)
      if (includeGuides && s.showSafeZone && s.aspectRatio === "9:16") {
        drawSafeZones(ctx, w, h, s);
      }
    }

    function drawRigPhotoStage(
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      img: HTMLImageElement,
      s: StudioSettings,
      t: number,
      discAngle: number
    ) {
      // Cover-fit image keeping Stanton T.60 framing centered
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const canvasAspect = w / h;
      let drawW = w;
      let drawH = h;
      let ox = 0;
      let oy = 0;

      if (imgAspect > canvasAspect) {
        drawH = h;
        drawW = h * imgAspect;
        ox = (w - drawW) / 2;
      } else {
        drawW = w;
        drawH = w / imgAspect;
        oy = (h - drawH) / 2;
      }

      // Subtle atmospheric slate backdrop behind cover for ultra-wide 16:9
      if (s.aspectRatio === "16:9") {
        const wall = getSlateWallCanvas(w, h);
        ctx.drawImage(wall, 0, 0);
        const glow = ctx.createRadialGradient(w * 0.85, h * 0.34, 40, w * 0.85, h * 0.34, w * 0.48);
        glow.addColorStop(0, `rgba(201, 42, 55, ${0.42 * s.redGlowIntensity})`);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        // Draw centered full rig photo with crisp vertical crop in 16:9
        const fitH = h * 0.98;
        const fitW = fitH * imgAspect;
        const fx = (w - fitW) / 2;
        const fy = (h - fitH) / 2;
        ctx.shadowColor = "rgba(0,0,0,0.65)";
        ctx.shadowBlur = 40;
        ctx.drawImage(img, fx, fy, fitW, fitH);
        ctx.shadowBlur = 0;
        drawW = fitW;
        drawH = fitH;
        ox = fx;
        oy = fy;
      } else {
        ctx.drawImage(img, ox, oy, drawW, drawH);
      }

      // Ambient right-side crimson wash calibration matching original wall glow
      if (s.redGlowIntensity > 0) {
        const pulse = 0.92 + 0.08 * Math.sin((t / DURATION_SEC) * Math.PI * 2);
        const redGlow = ctx.createRadialGradient(
          ox + drawW * 0.91,
          oy + drawH * 0.31,
          drawW * 0.02,
          ox + drawW * 0.86,
          oy + drawH * 0.34,
          drawW * 0.42
        );
        redGlow.addColorStop(0, `rgba(215, 36, 48, ${0.28 * s.redGlowIntensity * pulse})`);
        redGlow.addColorStop(0.55, `rgba(170, 20, 32, ${0.14 * s.redGlowIntensity * pulse})`);
        redGlow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = redGlow;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Animated rotating microgroove light shimmer aligned to the Stanton T.60 platter
      const platterCx = ox + drawW * 0.43;
      const platterCy = oy + drawH * 0.635;
      const platterRx = drawW * 0.50;
      const platterRy = drawH * 0.145;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(platterCx, platterCy, platterRx, platterRy, 0, 0, Math.PI * 2);
      ctx.clip();

      ctx.translate(platterCx, platterCy);
      ctx.scale(1, platterRy / platterRx);
      ctx.rotate(discAngle);

      const glint = ctx.createConicGradient(0, 0, 0);
      glint.addColorStop(0, "rgba(255,255,255,0)");
      glint.addColorStop(0.08, "rgba(255,255,255,0.11)");
      glint.addColorStop(0.14, "rgba(255,255,255,0)");
      glint.addColorStop(0.5, "rgba(255,255,255,0)");
      glint.addColorStop(0.58, "rgba(255,235,238,0.09)");
      glint.addColorStop(0.66, "rgba(255,255,255,0)");
      glint.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = glint;
      ctx.beginPath();
      ctx.arc(0, 0, platterRx * 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Sleeve shrink-wrap moving highlight sweep
      if (s.showShrinkSheen && s.shrinkSheenOpacity > 0) {
        const sx = ox + drawW * 0.14;
        const sy = oy + drawH * 0.03;
        const sw = drawW * 0.66;
        const sh = drawH * 0.45;
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx, sy, sw, sh);
        ctx.clip();
        const sweepPos = -sw * 0.5 + (t / DURATION_SEC) * (sw * 2.1);
        const sheen = ctx.createLinearGradient(sx + sweepPos - 90, sy, sx + sweepPos + 90, sy + sh);
        sheen.addColorStop(0, "rgba(255,255,255,0)");
        sheen.addColorStop(0.5, `rgba(255,255,255,${0.18 * s.shrinkSheenOpacity})`);
        sheen.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = sheen;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.restore();
      }

      // Optional dim/boost trapezoidal sleeve reflection attenuation when toggled off
      if (!s.showVinylReflection) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ox + drawW * 0.17, oy + drawH * 0.52);
        ctx.lineTo(ox + drawW * 0.74, oy + drawH * 0.52);
        ctx.lineTo(ox + drawW * 0.66, oy + drawH * 0.65);
        ctx.lineTo(ox + drawW * 0.24, oy + drawH * 0.65);
        ctx.closePath();
        const maskGrad = ctx.createLinearGradient(0, oy + drawH * 0.5, 0, oy + drawH * 0.66);
        maskGrad.addColorStop(0, "rgba(10,10,12,0.52)");
        maskGrad.addColorStop(1, "rgba(10,10,12,0.08)");
        ctx.fillStyle = maskGrad;
        ctx.fill();
        ctx.restore();
      } else if (s.reflectionOpacity > 0.6) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ox + drawW * 0.17, oy + drawH * 0.51);
        ctx.lineTo(ox + drawW * 0.74, oy + drawH * 0.51);
        ctx.lineTo(ox + drawW * 0.65, oy + drawH * 0.63);
        ctx.lineTo(ox + drawW * 0.25, oy + drawH * 0.63);
        ctx.closePath();
        ctx.globalCompositeOperation = "screen";
        const boost = ctx.createLinearGradient(0, oy + drawH * 0.50, 0, oy + drawH * 0.64);
        boost.addColorStop(0, `rgba(255,255,255,${0.12 * (s.reflectionOpacity - 0.5)})`);
        boost.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = boost;
        ctx.fill();
        ctx.restore();
      }
    }

    function drawCompositeStage(
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      s: StudioSettings,
      presetItem: ReferencePreset,
      meta: { recordTitle: string; artist: string },
      t: number,
      discAngle: number
    ) {
      // 1. Stacked dark charcoal/slate ledger stone wall
      const wall = getSlateWallCanvas(w, h);
      ctx.drawImage(wall, 0, 0);

      // 2. Overhead cool-neutral LED key light
      const key = ctx.createRadialGradient(w * 0.48, h * 0.08, 40, w * 0.48, h * 0.22, Math.max(w, h) * 0.7);
      key.addColorStop(0, "rgba(210, 218, 228, 0.22)");
      key.addColorStop(0.55, "rgba(180, 188, 200, 0.06)");
      key.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = key;
      ctx.fillRect(0, 0, w, h);

      // 3. Signature right-side warm crimson/red wash illuminating slate wall behind sleeve
      if (s.redGlowIntensity > 0) {
        const pulse = 0.94 + 0.06 * Math.sin((t / DURATION_SEC) * Math.PI * 2);
        const red = ctx.createRadialGradient(w * 0.88, h * 0.31, 20, w * 0.84, h * 0.33, w * 0.48);
        red.addColorStop(0, `rgba(218, 38, 52, ${0.52 * s.redGlowIntensity * pulse})`);
        red.addColorStop(0.38, `rgba(176, 22, 34, ${0.30 * s.redGlowIntensity * pulse})`);
        red.addColorStop(0.75, `rgba(110, 12, 22, ${0.10 * s.redGlowIntensity * pulse})`);
        red.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = red;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Compute balanced sleeve + turntable deck layout for 9:16 and 16:9
      const isVertical = s.aspectRatio === "9:16";
      const sleeveSize = isVertical ? Math.round(w * 0.66) : Math.round(h * 0.50);
      const sleeveX = Math.round((w - sleeveSize) / 2 - (isVertical ? w * 0.02 : w * 0.03));
      const sleeveY = isVertical ? Math.round(h * 0.145) : Math.round(h * 0.055);
      const plinthY = sleeveY + sleeveSize - (isVertical ? 14 : 10);

      // 4. Record Sleeve standing directly behind the turntable
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.72)";
      ctx.shadowBlur = 44;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = "#16181E";
      ctx.fillRect(sleeveX, sleeveY, sleeveSize, sleeveSize);
      ctx.restore();

      const sleeveImg = sleeveImgRef.current;
      if (sleeveImg) {
        const aspect = sleeveImg.naturalWidth / sleeveImg.naturalHeight;
        let sw = sleeveSize;
        let sh = sleeveSize;
        let sx = 0;
        let sy = 0;
        if (aspect > 1) {
          sw = sleeveSize * aspect;
          sx = (sleeveSize - sw) / 2;
        } else {
          sh = sleeveSize / aspect;
          sy = (sleeveSize - sh) / 2;
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(sleeveX, sleeveY, sleeveSize, sleeveSize);
        ctx.clip();
        ctx.drawImage(sleeveImg, sleeveX + sx, sleeveY + sy, sw, sh);
        ctx.restore();
      } else {
        // Clean editorial fallback sleeve when user hasn't dropped one yet
        const sg = ctx.createLinearGradient(sleeveX, sleeveY, sleeveX + sleeveSize, sleeveY + sleeveSize);
        sg.addColorStop(0, "#1D2028");
        sg.addColorStop(0.55, "#15171D");
        sg.addColorStop(1, "#2A1216");
        ctx.fillStyle = sg;
        ctx.fillRect(sleeveX, sleeveY, sleeveSize, sleeveSize);

        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 2;
        ctx.strokeRect(sleeveX + 24, sleeveY + 24, sleeveSize - 48, sleeveSize - 48);

        ctx.fillStyle = "#C92A37";
        ctx.fillRect(sleeveX + 56, sleeveY + 62, 68, 6);
        ctx.fillStyle = "#A7AEB8";
        ctx.font = `500 ${Math.round(sleeveSize * 0.042)}px "DM Sans", sans-serif`;
        ctx.fillText((meta.artist || presetItem.artist).toUpperCase(), sleeveX + 56, sleeveY + 124);
        ctx.fillStyle = "#F2F4F7";
        ctx.font = `700 ${Math.round(sleeveSize * 0.072)}px "Outfit", sans-serif`;
        ctx.fillText(meta.recordTitle || presetItem.title, sleeveX + 56, sleeveY + 196);
        ctx.fillStyle = "rgba(167,174,184,0.65)";
        ctx.font = `400 ${Math.round(sleeveSize * 0.032)}px "DM Sans", sans-serif`;
        ctx.fillText("Drop a square 12\" sleeve photo in the left panel", sleeveX + 56, sleeveY + sleeveSize - 64);
      }

      // Shrink-wrap glossy border & animated crinkle sheen
      if (s.showShrinkSheen && s.shrinkSheenOpacity > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sleeveX, sleeveY, sleeveSize, sleeveSize);
        ctx.clip();

        // Crisp border edge highlights catching LED key light
        const edgeAlpha = 0.24 * s.shrinkSheenOpacity;
        ctx.strokeStyle = `rgba(255,255,255,${edgeAlpha})`;
        ctx.lineWidth = 5;
        ctx.strokeRect(sleeveX + 3, sleeveY + 3, sleeveSize - 6, sleeveSize - 6);

        // Moving diagonal poly-wrap reflection glaze
        const sweep = -sleeveSize * 0.4 + (t / DURATION_SEC) * sleeveSize * 1.9;
        const sheen = ctx.createLinearGradient(
          sleeveX + sweep - 110,
          sleeveY,
          sleeveX + sweep + 110,
          sleeveY + sleeveSize
        );
        sheen.addColorStop(0, "rgba(255,255,255,0)");
        sheen.addColorStop(0.5, `rgba(255,255,255,${0.22 * s.shrinkSheenOpacity})`);
        sheen.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = sheen;
        ctx.fillRect(sleeveX, sleeveY, sleeveSize, sleeveSize);

        // Left/right subtle crinkle glints
        ctx.strokeStyle = `rgba(255,255,255,${0.12 * s.shrinkSheenOpacity})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sleeveX + 20, sleeveY + 40);
        ctx.lineTo(sleeveX + 68, sleeveY + 130);
        ctx.moveTo(sleeveX + sleeveSize - 26, sleeveY + 32);
        ctx.lineTo(sleeveX + sleeveSize - 76, sleeveY + 160);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Stanton T.60 matte dark charcoal plinth
      const plinthGrad = ctx.createLinearGradient(0, plinthY, 0, h);
      plinthGrad.addColorStop(0, "#1D2026");
      plinthGrad.addColorStop(0.14, "#14161B");
      plinthGrad.addColorStop(1, "#0B0C0F");
      ctx.fillStyle = plinthGrad;
      ctx.beginPath();
      ctx.roundRect(w * -0.04, plinthY, w * 1.08, h - plinthY + 40, 26);
      ctx.fill();

      // Top chamfer edge catching overhead key light
      ctx.strokeStyle = "rgba(220,226,236,0.16)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, plinthY + 2);
      ctx.lineTo(w, plinthY + 2);
      ctx.stroke();

      // Recessed rear-left circular brushed-silver Start/Stop button (authentic Stanton T.60 placement)
      const btnCx = sleeveX + sleeveSize * 0.04;
      const btnCy = plinthY + (isVertical ? 54 : 38);
      const btnR = isVertical ? 40 : 30;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(btnCx, btnCy, btnR * 1.15, btnR * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#0B0D11";
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(btnCx, btnCy, btnR * 0.96, btnR * 0.48, 0, 0, Math.PI * 2);
      const btnGrad = ctx.createLinearGradient(btnCx - btnR, btnCy - btnR * 0.4, btnCx + btnR, btnCy + btnR * 0.4);
      btnGrad.addColorStop(0, "#DCE1E7");
      btnGrad.addColorStop(0.5, "#8E96A2");
      btnGrad.addColorStop(1, "#C9CFD8");
      ctx.fillStyle = btnGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // 6. 330 mm die-cast aluminum platter rim & strobe edge
      const platterCx = isVertical ? w * 0.44 : w * 0.455;
      const platterCy = plinthY + (isVertical ? h * 0.145 : h * 0.255);
      const platterRx = isVertical ? w * 0.56 : h * 0.48;
      const platterRy = isVertical ? h * 0.118 : h * 0.21;

      // Shadow beneath platter
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(platterCx, platterCy + 16, platterRx * 1.04, platterRy * 1.06, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fill();
      ctx.restore();

      // Aluminum platter outer rim bevel
      ctx.save();
      const rimGrad = ctx.createLinearGradient(platterCx - platterRx, platterCy, platterCx + platterRx, platterCy);
      rimGrad.addColorStop(0, "#4E535D");
      rimGrad.addColorStop(0.32, "#A8B0BA");
      rimGrad.addColorStop(0.6, "#656B76");
      rimGrad.addColorStop(0.88, "#C6CCD6");
      rimGrad.addColorStop(1, "#454A54");
      ctx.beginPath();
      ctx.ellipse(platterCx, platterCy + 6, platterRx * 1.025, platterRy * 1.03, 0, 0, Math.PI * 2);
      ctx.fillStyle = rimGrad;
      ctx.fill();

      // Subtle dark inner rubber edge collar
      ctx.beginPath();
      ctx.ellipse(platterCx, platterCy + 2, platterRx * 1.005, platterRy * 1.005, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#16181D";
      ctx.fill();
      ctx.restore();

      // 7. Spinning 12" vinyl LP
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(platterCx, platterCy, platterRx, platterRy, 0, 0, Math.PI * 2);
      ctx.clip();

      ctx.translate(platterCx, platterCy);
      ctx.scale(1, platterRy / platterRx);
      ctx.rotate(discAngle);

      if (discImgRef.current) {
        ctx.drawImage(discImgRef.current, -platterRx, -platterRx, platterRx * 2, platterRx * 2);
      } else {
        // Glossy vinyl base
        ctx.fillStyle = s.vinylBaseColor || "#0B0C0F";
        ctx.beginPath();
        ctx.arc(0, 0, platterRx, 0, Math.PI * 2);
        ctx.fill();

        // Concentric microgrooves
        const grooveStart = platterRx * 0.36;
        for (let r = grooveStart; r < platterRx * 0.97; r += 5) {
          const isBand = Math.abs(r - platterRx * 0.56) < 6 || Math.abs(r - platterRx * 0.77) < 6;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.strokeStyle = isBand ? "rgba(0,0,0,0.9)" : "rgba(255,255,255,0.055)";
          ctx.lineWidth = isBand ? 5 : 1.2;
          ctx.stroke();
        }
      }

      // Rotating anisotropic vinyl specular light cones
      const sheen = ctx.createConicGradient(0, 0, 0);
      sheen.addColorStop(0, "rgba(255,255,255,0)");
      sheen.addColorStop(0.09, "rgba(255,255,255,0.16)");
      sheen.addColorStop(0.18, "rgba(255,255,255,0)");
      sheen.addColorStop(0.5, "rgba(255,255,255,0)");
      sheen.addColorStop(0.59, "rgba(255,220,224,0.14)");
      sheen.addColorStop(0.68, "rgba(255,255,255,0)");
      sheen.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.arc(0, 0, platterRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";

      // Center record label rotating with the disc
      const labelR = platterRx * 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, labelR, 0, Math.PI * 2);
      ctx.save();
      ctx.clip();
      if (labelImgRef.current) {
        ctx.drawImage(labelImgRef.current, -labelR, -labelR, labelR * 2, labelR * 2);
      } else {
        ctx.fillStyle = presetItem.labelBgHex;
        ctx.fillRect(-labelR, -labelR, labelR * 2, labelR * 2);
        // Pressing ring groove
        ctx.strokeStyle = "rgba(0,0,0,0.22)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, labelR * 0.56, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = presetItem.labelInkHex;
        ctx.font = `700 ${Math.round(labelR * 0.19)}px "Outfit", sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText((meta.artist || presetItem.artist).slice(0, 18), 0, -labelR * 0.38);
        ctx.font = `600 ${Math.round(labelR * 0.14)}px "DM Sans", sans-serif`;
        ctx.fillText((meta.recordTitle || presetItem.title).slice(0, 22), 0, labelR * 0.44);
        ctx.font = `600 ${Math.round(labelR * 0.12)}px "JetBrains Mono", monospace`;
        ctx.fillText("SIDE A · 33⅓", 0, labelR * 0.64);
      }
      ctx.restore();
      ctx.restore();

      // 8. Authentic trapezoidal sleeve-to-vinyl mirror reflection (observed in both photos!)
      if (s.showVinylReflection && s.reflectionOpacity > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(platterCx, platterCy, platterRx * 0.99, platterRy * 0.99, 0, 0, Math.PI * 2);
        ctx.clip();

        // Trapezoidal fan wedge on upper half of LP mirroring bottom sleeve edge
        const topLeftX = platterCx - platterRx * 0.62;
        const topRightX = platterCx + platterRx * 0.56;
        const botLeftX = platterCx - platterRx * 0.42;
        const botRightX = platterCx + platterRx * 0.38;
        const topY = platterCy - platterRy * 0.98;
        const botY = platterCy + platterRy * 0.08;

        ctx.beginPath();
        ctx.moveTo(topLeftX, topY);
        ctx.lineTo(topRightX, topY);
        ctx.lineTo(botRightX, botY);
        ctx.lineTo(botLeftX, botY);
        ctx.closePath();
        ctx.clip();

        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.34 * s.reflectionOpacity;

        if (sleeveImg) {
          ctx.save();
          const reflectH = (botY - topY) * 1.4;
          ctx.translate(sleeveX, topY + reflectH);
          ctx.scale(1, -reflectH / sleeveSize);
          ctx.drawImage(sleeveImg, 0, 0, sleeveSize, sleeveSize);
          ctx.restore();
        } else {
          const rGrad = ctx.createLinearGradient(0, topY, 0, botY);
          rGrad.addColorStop(0, "rgba(235, 240, 248, 0.72)");
          rGrad.addColorStop(0.5, "rgba(180, 190, 204, 0.25)");
          rGrad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = rGrad;
          ctx.fillRect(topLeftX, topY, topRightX - topLeftX, botY - topY);
        }

        // Sharp specular glossy sheen along left/right borders of the reflected shrink-wrapped jacket
        const glossGrad = ctx.createLinearGradient(topLeftX, topY, topLeftX, botY);
        glossGrad.addColorStop(0, `rgba(255,255,255,${0.32 * s.reflectionOpacity})`);
        glossGrad.addColorStop(0.7, `rgba(255,255,255,${0.08 * s.reflectionOpacity})`);
        glossGrad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = glossGrad;
        ctx.fillRect(topLeftX, topY, topRightX - topLeftX, botY - topY);
        ctx.restore();
      }

      // 9. Silver conical center spindle pin
      ctx.save();
      const spX = platterCx;
      const spY = platterCy - 4;
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.beginPath();
      ctx.ellipse(spX + 4, spY + 6, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      const spGrad = ctx.createLinearGradient(spX - 10, spY - 22, spX + 10, spY);
      spGrad.addColorStop(0, "#E4E8EE");
      spGrad.addColorStop(0.45, "#6F7682");
      spGrad.addColorStop(1, "#F4F6F9");
      ctx.fillStyle = spGrad;
      ctx.beginPath();
      ctx.moveTo(spX - 10, spY + 4);
      ctx.lineTo(spX - 3, spY - 24);
      ctx.quadraticCurveTo(spX, spY - 30, spX + 3, spY - 24);
      ctx.lineTo(spX + 10, spY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 10. Foreground Stanton T.60 straight tonearm, Cardan gimbal, silver 3-hole headshell & 500-series cartridge
      drawStantonTonearm(ctx, w, h, platterCx, platterCy, platterRx, platterRy, isVertical);
    }

    function drawStantonTonearm(
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      platterCx: number,
      platterCy: number,
      platterRx: number,
      platterRy: number,
      isVertical: boolean
    ) {
      const gimbalX = platterCx + platterRx * 0.87;
      const gimbalY = platterCy - platterRy * 0.94;
      const headX = platterCx + platterRx * 0.77;
      const headY = platterCy + platterRy * 0.42;

      ctx.save();

      // Circular brushed metallic base plate beneath gimbal
      const baseRx = isVertical ? 96 : 74;
      const baseRy = baseRx * 0.48;
      ctx.beginPath();
      ctx.ellipse(gimbalX, gimbalY + 18, baseRx, baseRy, 0, 0, Math.PI * 2);
      const baseGrad = ctx.createLinearGradient(gimbalX - baseRx, gimbalY, gimbalX + baseRx, gimbalY);
      baseGrad.addColorStop(0, "#505560");
      baseGrad.addColorStop(0.42, "#C8CED7");
      baseGrad.addColorStop(0.75, "#747B86");
      baseGrad.addColorStop(1, "#3A3F47");
      ctx.fillStyle = baseGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Rear counterweight cylinder
      ctx.beginPath();
      ctx.ellipse(gimbalX + 26, gimbalY - 26, 30, 18, -0.25, 0, Math.PI * 2);
      ctx.fillStyle = "#2E323A";
      ctx.fill();
      ctx.strokeStyle = "#8C93A0";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Arch-shaped Cardan gimbal yoke frame
      ctx.strokeStyle = "#6F7682";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(gimbalX - 54, gimbalY + 10);
      ctx.lineTo(gimbalX - 42, gimbalY - 38);
      ctx.lineTo(gimbalX + 42, gimbalY - 38);
      ctx.lineTo(gimbalX + 54, gimbalY + 10);
      ctx.stroke();
      ctx.strokeStyle = "rgba(235,240,248,0.45)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Soft cast shadow on vinyl beneath straight arm
      ctx.strokeStyle = "rgba(0,0,0,0.52)";
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(gimbalX + 6, gimbalY + 18);
      ctx.lineTo(headX + 10, headY + 26);
      ctx.stroke();

      // Static-balanced straight tubular brushed-metal tonearm
      const armGrad = ctx.createLinearGradient(gimbalX - 18, gimbalY, gimbalX + 18, gimbalY);
      armGrad.addColorStop(0, "#464B54");
      armGrad.addColorStop(0.35, "#D9DFE8");
      armGrad.addColorStop(0.68, "#7D8592");
      armGrad.addColorStop(1, "#2A2E36");
      ctx.strokeStyle = armGrad;
      ctx.lineWidth = isVertical ? 22 : 16;
      ctx.beginPath();
      ctx.moveTo(gimbalX + 4, gimbalY - 10);
      ctx.lineTo(headX + 6, headY - 34);
      ctx.stroke();

      // Headshell angle following straight arm slightly inward
      const angle = Math.atan2(headY - gimbalY, headX - gimbalX) - Math.PI / 2;
      ctx.translate(headX, headY);
      ctx.rotate(angle);

      const hsW = isVertical ? 66 : 50;
      const hsH = isVertical ? 148 : 112;

      // SME bayonet locking collar
      ctx.fillStyle = "#1E2128";
      ctx.fillRect(-hsW * 0.24, -hsH * 0.72, hsW * 0.48, hsH * 0.24);
      ctx.strokeStyle = "#9BA3AF";
      ctx.lineWidth = 2;
      ctx.strokeRect(-hsW * 0.24, -hsH * 0.72, hsW * 0.48, hsH * 0.24);

      // Right-hand finger lift arm
      ctx.strokeStyle = "#C5CBD4";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(hsW * 0.45, -hsH * 0.34);
      ctx.quadraticCurveTo(hsW * 0.96, -hsH * 0.4, hsW * 1.15, -hsH * 0.62);
      ctx.stroke();

      // Brushed silver aluminum headshell plate
      const hsGrad = ctx.createLinearGradient(-hsW / 2, 0, hsW / 2, 0);
      hsGrad.addColorStop(0, "#7E8693");
      hsGrad.addColorStop(0.28, "#E5EAF1");
      hsGrad.addColorStop(0.65, "#9BA2AE");
      hsGrad.addColorStop(1, "#5C6370");
      ctx.fillStyle = hsGrad;
      ctx.beginPath();
      ctx.roundRect(-hsW / 2, -hsH * 0.5, hsW, hsH * 0.85, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Signature 3 circular/oval weight-reduction holes on the Stanton headshell top spine
      ctx.fillStyle = "#16191F";
      const holeR = isVertical ? 8.5 : 6.5;
      [-0.3, -0.14, 0.02].forEach((offset) => {
        ctx.beginPath();
        ctx.ellipse(0, hsH * offset, holeR * 1.15, holeR * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      // Twin 1/2-inch cartridge mounting screws
      ctx.fillStyle = "#2E333C";
      [-0.31, 0.31].forEach((sx) => {
        ctx.beginPath();
        ctx.arc(hsW * sx, hsH * 0.14, isVertical ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#D1D6DF";
        ctx.beginPath();
        ctx.arc(hsW * sx, hsH * 0.14, isVertical ? 2.5 : 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2E333C";
      });

      // Engraved "stanton" wordmark across the nose
      ctx.fillStyle = "#4B525E";
      ctx.font = `700 ${isVertical ? 14 : 11}px "Outfit", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("stanton", 0, hsH * 0.28);

      // Stanton 500-series cartridge body + translucent white stylus grip tracking the groove
      ctx.fillStyle = "#181B21";
      ctx.fillRect(-hsW * 0.34, hsH * 0.34, hsW * 0.68, hsH * 0.18);

      const styGrad = ctx.createLinearGradient(-hsW * 0.26, hsH * 0.38, hsW * 0.26, hsH * 0.62);
      styGrad.addColorStop(0, "#FFFFFF");
      styGrad.addColorStop(0.55, "#DCE2EA");
      styGrad.addColorStop(1, "#9CA4B0");
      ctx.fillStyle = styGrad;
      ctx.beginPath();
      ctx.roundRect(-hsW * 0.26, hsH * 0.39, hsW * 0.52, hsH * 0.23, 5);
      ctx.fill();

      // Tiny specular groove reflection right under stylus needle
      const tipGlow = ctx.createRadialGradient(0, hsH * 0.68, 2, 0, hsH * 0.68, 42);
      tipGlow.addColorStop(0, "rgba(255,255,255,0.42)");
      tipGlow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(0, hsH * 0.68, 42, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      void w;
      void h;
    }

    function drawSafeZones(ctx: CanvasRenderingContext2D, w: number, h: number, s: StudioSettings) {
      const z = SAFE_ZONES_9X16[s.safeZonePlatform];
      ctx.save();

      // Dim blocked UI chrome zones gently
      ctx.fillStyle = "rgba(201, 42, 55, 0.14)";
      // Top bar
      ctx.fillRect(0, 0, w, z.top);
      // Bottom caption/handle/CTA region
      ctx.fillRect(0, h - z.bottom, w, z.bottom);
      // Left edge
      ctx.fillRect(0, z.top, z.left, h - z.top - z.bottom);
      // Right rail
      ctx.fillRect(w - z.right, z.top, z.right, h - z.top - z.bottom);

      // Safe box dashed perimeter
      ctx.strokeStyle = "#F2F4F7";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(z.left, z.top, w - z.left - z.right, h - z.top - z.bottom);

      // Optional Instagram 4:5 Home Feed Crop guide (1080×1350 centered)
      if (s.showInstagramGridCrop) {
        const cropTop = 285;
        const cropH = 1350;
        ctx.strokeStyle = "rgba(250, 204, 21, 0.72)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(8, cropTop, w - 16, cropH);
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(250, 204, 21, 0.9)";
        ctx.font = `600 22px "JetBrains Mono", monospace`;
        ctx.fillText("IG 4:5 FEED CROP (1080×1350)", 26, cropTop + 34);
      }

      // Clean pixel margin callouts
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = `600 24px "JetBrains Mono", monospace`;
      ctx.textAlign = "center";
      ctx.fillText(`${z.label.toUpperCase()} · TOP ${z.top}px`, w / 2, z.top - 20);
      ctx.fillText(`BOTTOM ${z.bottom}px CLEARANCE`, w / 2, h - z.bottom + 42);
      ctx.textAlign = "left";
      ctx.fillText(`L ${z.left}px`, 16, h / 2);
      ctx.textAlign = "right";
      ctx.fillText(`R ${z.right}px`, w - 16, h / 2);

      ctx.restore();
    }

    // Main animation loop
    useEffect(() => {
      let rafId = 0;
      let lastTs = performance.now();

      const tick = (now: number) => {
        if (!isRecordingRef.current) {
          if (isPlaying) {
            const dt = Math.min(0.1, (now - lastTs) / 1000);
            let next = timeRef.current + dt;
            if (next >= DURATION_SEC) next = next % DURATION_SEC;
            timeRef.current = next;
            onTimeUpdate(next);
          }
          drawFrame(timeRef.current, true);
        }
        lastTs = now;
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isPlaying]);

    // Redraw immediately when scrubbing while paused or changing settings
    useEffect(() => {
      if (!isRecordingRef.current) {
        drawFrame(currentTime, true);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentTime, settings, preset, rigPhotoUrl, sleeveUrl, discUrl, labelUrl, flowVideoUrl, svgMarkup, recordTitle, artist]);

    useImperativeHandle(ref, () => ({
      captureCleanFramePng() {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        drawFrame(timeRef.current, false, false);
        const url = canvas.toDataURL("image/png");
        drawFrame(timeRef.current, true, true);
        return url;
      },

      exportWebM(onProgress: (pct: number) => void): Promise<Blob> {
        return new Promise((resolve, reject) => {
          const canvas = canvasRef.current;
          if (!canvas) {
            reject(new Error("Canvas not ready for export."));
            return;
          }
          if (typeof MediaRecorder === "undefined") {
            reject(new Error("This browser does not support MediaRecorder WebM export."));
            return;
          }

          const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
            ? "video/webm;codecs=vp9"
            : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
            ? "video/webm;codecs=vp8"
            : "video/webm";

          const stream = canvas.captureStream(30);
          const recorder = new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: 6_500_000,
          });

          const activeFlowVideo =
            settingsRef.current.mode === "flow-video" ? flowVideoRef.current : null;
          if (activeFlowVideo) {
            try {
              activeFlowVideo.currentTime = 0;
            } catch {
              // ignore seek errors before metadata is ready
            }
            activeFlowVideo.play().catch(() => null);
          }

          const chunks: BlobPart[] = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };
          recorder.onerror = () => {
            isRecordingRef.current = false;
            if (activeFlowVideo) activeFlowVideo.pause();
            reject(new Error("Video recording failed."));
          };
          recorder.onstop = () => {
            isRecordingRef.current = false;
            if (activeFlowVideo) activeFlowVideo.pause();
            drawFrame(timeRef.current, true, true);
            resolve(new Blob(chunks, { type: "video/webm" }));
          };

          isRecordingRef.current = true;
          onProgress(0);
          recorder.start();

          const startTs = performance.now();
          const stepRecord = (now: number) => {
            const elapsed = (now - startTs) / 1000;
            if (elapsed >= DURATION_SEC) {
              drawFrame(DURATION_SEC, false, true);
              onProgress(100);
              recorder.stop();
              return;
            }
            drawFrame(elapsed, false, true);
            onProgress(Math.min(99, Math.round((elapsed / DURATION_SEC) * 100)));
            requestAnimationFrame(stepRecord);
          };
          requestAnimationFrame(stepRecord);
        });
      },
    }));

    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border border-[#242830] bg-[#08090B]">
        <canvas
          ref={canvasRef}
          className={
            settings.aspectRatio === "9:16"
              ? "max-h-full w-auto max-w-full rounded-[4px] shadow-2xl"
              : "h-auto max-h-full w-full max-w-full rounded-[4px] shadow-2xl"
          }
          style={{
            aspectRatio: settings.aspectRatio === "9:16" ? "9 / 16" : "16 / 9",
          }}
        />
      </div>
    );
  }
);

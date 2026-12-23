import type { ReferencePreset, SafeZonePlatform } from "../types/studio";

export const REFERENCE_PRESETS: ReferencePreset[] = [
  {
    id: "funky-dl-marauding",
    title: "Marauding at Midnight",
    artist: "Funky DL",
    label: "Side A · Clock Label",
    condition: "NM / NM",
    price: "$42",
    cta: "DM to Claim",
    imageUrl: "/assets/aistudio/1798047751993_70adae15.jpg",
    accentHex: "#C92A37",
    labelBgHex: "#4B4643",
    labelInkHex: "#C96A62",
    note: "Reference Photo 1 · Poly-wrapped sleeve with Roman-numeral clock center label",
  },
  {
    id: "fela-roy-ayers",
    title: "Music of Many Colours",
    artist: "Fela Kuti & Roy Ayers",
    label: "Celluloid · New Africa Classics",
    condition: "VG+ / NM",
    price: "$65",
    cta: "Reserve Now",
    imageUrl: "/assets/aistudio/IMG_20261220_190158_20db1096.jpg",
    accentHex: "#C92A37",
    labelBgHex: "#E8E4D8",
    labelInkHex: "#26231F",
    note: "Reference Photo 2 · Shrink-wrapped sleeve with cream blank-style center label",
  },
];

export const STANTON_T60_SPECS = [
  { category: "Drive System", spec: "Direct Drive, 8-pole 3-phase brushless DC motor" },
  { category: "Speeds & Pitch", spec: "33⅓ and 45 RPM · ±10% pitch slider · < 1s start/brake" },
  { category: "Dimensions & Weight", spec: "452 mm (W) × 370 mm (D) × 86 mm (H) · 6.3 kg (13.9 lbs)" },
  { category: "Platter", spec: "330 mm (≈13 in) die-cast aluminum platter with beveled strobe edge" },
  { category: "Tonearm Type", spec: "Static-balanced straight brushed-metal arm · Cardan gimbal suspension" },
  { category: "Effective Arm Length", spec: "191 mm · tracking force 0–4 g (6–10 g cartridge w/ headshell)" },
  { category: "Headshell (Observed)", spec: "SME-style silver brushed aluminum · 3 circular cutouts · twin screws · right finger lift · 'stanton' mark" },
  { category: "Cartridge (Factory / Observed)", spec: "Stanton 500-series MM (500B factory / 500.v3 compat.) · white stylus grip · 0.7 mil spherical tip" },
  { category: "Start / Stop Control", spec: "Rear-left recessed brushed-silver circular button (observed top-left corner)" },
];

export const FORENSIC_IMAGE_AUDIT = [
  {
    region: "Background Wall",
    observation: "Horizontal stacked dark charcoal/slate ledger stone (split-face faux brick cladding) with rough textured faces and thin horizontal mortar seams.",
    calibration: "Procedurally matched slate course proportions and seam luminance in Sleeve & Disc mode.",
  },
  {
    region: "Key Lighting",
    observation: "Overhead/front-top cool-neutral LED key light illuminating the sleeve artwork, brushed Start/Stop button, top face of the straight tonearm, and platter rim.",
    calibration: "Neutral overhead gradient wash plus subtle specular edge highlights on the aluminum rim and headshell.",
  },
  {
    region: "Right-Side Red Glow",
    observation: "Warm crimson/red wash hitting the right-hand courses of stacked slate stone behind the sleeve, peaking mid-upper right and tapering leftward into charcoal shadow.",
    calibration: "Radial crimson falloff anchored behind the upper-right sleeve edge, adjustable from 0% to 150%.",
  },
  {
    region: "Shrink-Wrap Sheen",
    observation: "Clear poly/shrink-wrap sleeves catch crisp vertical/diagonal specular creases near the left, top, and right borders in both reference photographs.",
    calibration: "Toggleable sleeve-edge sheen slider so sellers can keep authentic sealed sheen or present a matte jacket.",
  },
  {
    region: "Sleeve-to-Vinyl Reflection",
    observation: "Distinct trapezoidal/fan-shaped mirror reflection across the upper half of the glossy black LP, projecting the bottom edge and crinkle highlights of the standing jacket directly behind the platter.",
    calibration: "Toggleable fan-shaped reflection clipped to the upper disc plane with real-time opacity control.",
  },
  {
    region: "Tonearm & Foreground Framing",
    observation: "Gimbal yoke anchors top-right off-platter; straight brushed arm tracks sharply downward-right; silver 3-hole Stanton headshell and white stylus tip rest on the outer foreground grooves.",
    calibration: "Vector-accurate Stanton T.60 hardware layer rendered above the spinning disc and sleeve reflection.",
  },
];

export interface SafeZoneMargins {
  label: string;
  canvasW: number;
  canvasH: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  notes: string;
}

export const SAFE_ZONES_9X16: Record<SafeZonePlatform, SafeZoneMargins> = {
  universal: {
    label: "Universal Cross-Platform",
    canvasW: 1080,
    canvasH: 1920,
    top: 270,
    bottom: 670,
    left: 130,
    right: 130,
    notes: "Strictest combined boundary covering both TikTok and Instagram Reels UI rails.",
  },
  tiktok: {
    label: "TikTok (9:16)",
    canvasW: 1080,
    canvasH: 1920,
    top: 240,
    bottom: 660,
    left: 120,
    right: 140,
    notes: "Clears top tabs, bottom caption/CTA stack, and right-hand engagement icon column.",
  },
  reels: {
    label: "Instagram Reels (9:16)",
    canvasW: 1080,
    canvasH: 1920,
    top: 269,
    bottom: 672,
    left: 65,
    right: 65,
    notes: "Matches Meta's 14% top, 35% bottom, and 6% side margin recommendation.",
  },
};

export const SAFE_ZONE_TABLE = [
  { platform: "Instagram Reels", top: "269 px (14%)", bottom: "672 px (35%)", sides: "65 px (6% each)", safeBox: "950 × 979 px" },
  { platform: "TikTok Ads / Organic", top: "240 px (12.5%)", bottom: "660 px (34.4%)", sides: "120 px L / right rail", safeBox: "≈ 820 × 1020 px" },
  { platform: "Cross-Platform Lock", top: "270 px", bottom: "670 px", sides: "130 px each side", safeBox: "820 × 980 px" },
  { platform: "IG Home Feed Crop", top: "285 px", bottom: "285 px", sides: "0 px", safeBox: "1080 × 1350 px (4:5)" },
];

export const DEFAULT_AI_VIDEO_PROMPT =
  "Slow cinematic studio push-in on this exact Stanton T.60 direct-drive turntable setup against the dark stacked slate stone wall with warm crimson red wash light glowing from the right side. The black 12-inch vinyl record spins steadily at 33 1/3 RPM with crisp moving specular light glints across the concentric grooves and subtle trapezoidal sleeve reflection. The static-balanced straight brushed-metal tonearm, Cardan gimbal, silver 3-hole Stanton headshell, and white-stylus 500-series cartridge stay locked accurately on the outer grooves. Preserve the sleeve artwork typography sharply and hold steady commercial lighting.";

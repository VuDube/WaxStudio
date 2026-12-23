export interface StarterSvgTemplate {
  id: string;
  name: string;
  description: string;
  buildSvg: (opts: {
    artist: string;
    title: string;
    price: string;
    condition: string;
    cta: string;
    accent: string;
  }) => string;
}

function escXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const STARTER_SVG_TEMPLATES: StarterSvgTemplate[] = [
  {
    id: "drop-alert-crimson",
    name: "Drop Alert (Crimson)",
    description: "Safe-zone-locked badge, bold title block, price chip, and bottom CTA bar.",
    buildSvg: ({ artist, title, price, condition, cta, accent }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <g id="layer-sale-badge" data-layer-name="Sale Badge">
    <rect x="140" y="290" width="236" height="52" rx="6" fill="${escXml(accent)}" />
    <text id="txt-badge" x="258" y="325" font-family="Outfit, sans-serif" font-size="24" font-weight="700" letter-spacing="2" fill="#FFFFFF" text-anchor="middle">FOR SALE · ${escXml(condition)}</text>
  </g>
  <g id="layer-title-block" data-layer-name="Title Block">
    <rect x="140" y="362" width="620" height="132" rx="8" fill="#0C0D10" fill-opacity="0.72" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="1.5" />
    <text id="txt-artist" x="172" y="416" font-family="DM Sans, sans-serif" font-size="28" font-weight="500" fill="#D0D5DD">${escXml(artist)}</text>
    <text id="txt-title" x="172" y="468" font-family="Outfit, sans-serif" font-size="42" font-weight="700" fill="#FFFFFF">${escXml(title)}</text>
  </g>
  <g id="layer-price-tag" data-layer-name="Price Callout">
    <rect x="780" y="290" width="160" height="110" rx="8" fill="#F2F4F7" />
    <text id="txt-price-label" x="860" y="326" font-family="DM Sans, sans-serif" font-size="18" font-weight="600" fill="#343A46" text-anchor="middle">PRICE</text>
    <text id="txt-price" x="860" y="378" font-family="JetBrains Mono, monospace" font-size="46" font-weight="700" fill="#0C0D10" text-anchor="middle">${escXml(price)}</text>
  </g>
  <g id="layer-cta-bar" data-layer-name="CTA Bar">
    <rect x="140" y="1142" width="800" height="84" rx="10" fill="${escXml(accent)}" />
    <text id="txt-cta" x="540" y="1196" font-family="Outfit, sans-serif" font-size="32" font-weight="700" letter-spacing="1.2" fill="#FFFFFF" text-anchor="middle">${escXml(cta)} · Ships Tracked</text>
  </g>
</svg>`,
  },
  {
    id: "minimal-collector",
    name: "Minimal Collector",
    description: "Editorial typographic header and quiet bottom price line with hairline divider.",
    buildSvg: ({ artist, title, price, condition, cta, accent }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <g id="layer-header-meta" data-layer-name="Artist & Condition">
    <text id="txt-kicker" x="540" y="326" font-family="DM Sans, sans-serif" font-size="24" font-weight="500" letter-spacing="3" fill="#D5DBE3" text-anchor="middle">${escXml(artist.toUpperCase())} · ${escXml(condition)}</text>
    <line x1="360" y1="350" x2="720" y2="350" stroke="${escXml(accent)}" stroke-width="2" />
  </g>
  <g id="layer-title-clean" data-layer-name="Album Title">
    <text id="txt-title" x="540" y="418" font-family="Outfit, sans-serif" font-size="52" font-weight="700" fill="#FFFFFF" text-anchor="middle">${escXml(title)}</text>
  </g>
  <g id="layer-price-footer" data-layer-name="Price & Action">
    <rect x="260" y="1136" width="560" height="88" rx="44" fill="#0C0D10" fill-opacity="0.82" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="1.5" />
    <text id="txt-price" x="415" y="1192" font-family="JetBrains Mono, monospace" font-size="38" font-weight="700" fill="#FFFFFF" text-anchor="middle">${escXml(price)}</text>
    <line x1="510" y1="1158" x2="510" y2="1202" stroke="#FFFFFF" stroke-opacity="0.25" stroke-width="1.5" />
    <text id="txt-cta" x="660" y="1190" font-family="Outfit, sans-serif" font-size="28" font-weight="600" fill="${escXml(accent)}" text-anchor="middle">${escXml(cta)}</text>
  </g>
</svg>`,
  },
  {
    id: "bold-sale-tag",
    name: "Bold Sale Tag",
    description: "High-impact angled sticker corner with strong price contrast for quick feed scrolls.",
    buildSvg: ({ artist, title, price, condition, cta, accent }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <g id="layer-corner-stamp" data-layer-name="Price Stamp">
    <circle cx="842" cy="390" r="96" fill="${escXml(accent)}" stroke="#F2F4F7" stroke-width="4" />
    <text id="txt-stamp-top" x="842" y="362" font-family="DM Sans, sans-serif" font-size="20" font-weight="600" letter-spacing="2" fill="#FFFFFF" text-anchor="middle">ONLY</text>
    <text id="txt-price" x="842" y="420" font-family="JetBrains Mono, monospace" font-size="48" font-weight="700" fill="#FFFFFF" text-anchor="middle">${escXml(price)}</text>
  </g>
  <g id="layer-headline" data-layer-name="Record Headline">
    <rect x="136" y="300" width="530" height="128" rx="6" fill="#0C0D10" fill-opacity="0.84" />
    <text id="txt-artist" x="164" y="346" font-family="DM Sans, sans-serif" font-size="24" font-weight="600" fill="#E0A1A6">${escXml(artist)} · ${escXml(condition)}</text>
    <text id="txt-title" x="164" y="400" font-family="Outfit, sans-serif" font-size="40" font-weight="700" fill="#FFFFFF">${escXml(title)}</text>
  </g>
  <g id="layer-cta-pill" data-layer-name="Bottom CTA">
    <rect x="136" y="1148" width="440" height="72" rx="8" fill="#F2F4F7" />
    <text id="txt-cta" x="356" y="1194" font-family="Outfit, sans-serif" font-size="28" font-weight="700" fill="#0C0D10" text-anchor="middle">${escXml(cta)}</text>
    <text id="txt-sub-cta" x="620" y="1193" font-family="DM Sans, sans-serif" font-size="24" font-weight="500" fill="#E4E7EC">1 copy available</text>
  </g>
</svg>`,
  },
];

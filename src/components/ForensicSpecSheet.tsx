import React from "react";
import {
  FORENSIC_IMAGE_AUDIT,
  REFERENCE_PRESETS,
  SAFE_ZONE_TABLE,
  STANTON_T60_SPECS,
} from "../data/stantonSpec";

export const ForensicSpecSheet: React.FC = () => {
  return (
    <div className="mx-auto max-w-5xl space-y-10 p-6 lg:p-8 text-[#E4E7EC]">
      {/* Header */}
      <header className="border-b border-[#242830] pb-6">
        <p className="text-xs font-medium text-[#A7AEB8]">Verified Hardware & Optics Baseline</p>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-[#F2F4F7] sm:text-3xl">
          Stanton T.60 Forensic Studio Audit
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A7AEB8]">
          Every optical angle, lighting falloff, reflection wedge, and hardware contour in WaxStage Studio is
          calibrated directly to your two attached photographs and official Stanton T.60 factory specifications.
        </p>
      </header>

      {/* Side-by-side source reference photos */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F2F4F7]">Source Reference Photographs</h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {REFERENCE_PRESETS.map((preset) => (
            <figure
              key={preset.id}
              className="overflow-hidden rounded-lg border border-[#242830] bg-[#14161B]"
            >
              <div className="aspect-[3/4] w-full overflow-hidden bg-[#0C0D10]">
                <img
                  src={preset.imageUrl}
                  alt={`${preset.artist} - ${preset.title} on Stanton T.60 turntable`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <figcaption className="border-t border-[#242830] px-4 py-3">
                <div className="text-sm font-semibold text-[#F2F4F7]">
                  {preset.artist} — {preset.title}
                </div>
                <div className="mt-0.5 text-xs text-[#A7AEB8]">{preset.note}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Schematic lighting & reflection cross-section */}
      <section className="space-y-4 border-t border-[#242830] pt-8">
        <h2 className="font-display text-lg font-semibold text-[#F2F4F7]">
          Optical & Lighting Calibration Diagram
        </h2>
        <div className="overflow-hidden rounded-lg border border-[#242830] bg-[#14161B] p-6">
          <svg
            viewBox="0 0 900 320"
            className="h-auto w-full"
            role="img"
            aria-label="Schematic diagram of Stanton T.60 studio lighting, stacked slate wall, red wash light, sleeve reflection, and straight tonearm"
          >
            {/* Background slate wall */}
            <rect x="40" y="20" width="820" height="200" rx="6" fill="#1B1E25" stroke="#323743" />
            <text x="64" y="48" fill="#A7AEB8" fontSize="13" fontFamily="DM Sans, sans-serif">
              Stacked Dark Charcoal Slate Ledger Wall
            </text>

            {/* Red wash cone */}
            <defs>
              <radialGradient id="specRed" cx="85%" cy="40%" r="45%">
                <stop offset="0%" stopColor="#C92A37" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#C92A37" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect x="40" y="20" width="820" height="200" rx="6" fill="url(#specRed)" />
            <text x="728" y="88" fill="#F2F4F7" fontSize="13" fontFamily="DM Sans, sans-serif" textAnchor="middle">
              Right-Side Red Wash
            </text>
            <text x="728" y="106" fill="#E8B2B6" fontSize="11" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              Peak: upper-right courses
            </text>

            {/* Overhead cool key light arrow */}
            <line x1="410" y1="0" x2="410" y2="54" stroke="#E4E7EC" strokeWidth="2" strokeDasharray="4 4" />
            <text x="410" y="42" fill="#E4E7EC" fontSize="12" fontFamily="DM Sans, sans-serif" textAnchor="middle">
              Overhead Cool-Neutral LED Key
            </text>

            {/* Standing 12" Sleeve */}
            <rect x="290" y="64" width="240" height="156" rx="4" fill="#0C0D10" stroke="#F2F4F7" strokeWidth="2" />
            <text x="410" y="138" fill="#F2F4F7" fontSize="15" fontWeight="600" fontFamily="Outfit, sans-serif" textAnchor="middle">
              12&quot; Record Sleeve
            </text>
            <text x="410" y="158" fill="#A7AEB8" fontSize="11" fontFamily="DM Sans, sans-serif" textAnchor="middle">
              Optional poly/shrink-wrap sheen
            </text>

            {/* Turntable plinth */}
            <rect x="110" y="220" width="680" height="80" rx="8" fill="#101216" stroke="#323743" strokeWidth="1.5" />

            {/* Top-left Start/Stop button */}
            <ellipse cx="176" cy="248" rx="28" ry="12" fill="#A7AEB8" stroke="#F2F4F7" strokeWidth="1.5" />
            <text x="176" y="276" fill="#A7AEB8" fontSize="11" fontFamily="DM Sans, sans-serif" textAnchor="middle">
              Start / Stop
            </text>

            {/* Platter & vinyl */}
            <ellipse cx="410" cy="260" rx="195" ry="30" fill="#07080A" stroke="#8E96A4" strokeWidth="2" />
            {/* Reflection trapezoid */}
            <polygon points="300,234 520,234 480,260 340,260" fill="#F2F4F7" fillOpacity="0.22" />
            <text x="410" y="253" fill="#F2F4F7" fontSize="11" fontFamily="DM Sans, sans-serif" textAnchor="middle">
              Trapezoidal Sleeve Reflection
            </text>

            {/* Spindle */}
            <polygon points="405,260 410,242 415,260" fill="#E4E7EC" />

            {/* Gimbal & Straight Tonearm */}
            <circle cx="670" cy="238" r="24" fill="#323743" stroke="#A7AEB8" strokeWidth="2" />
            <line x1="664" y1="240" x2="588" y2="278" stroke="#DCE1E8" strokeWidth="7" strokeLinecap="round" />
            <rect x="568" y="268" width="32" height="16" rx="3" fill="#E4E7EC" transform="rotate(-24 584 276)" />
            <text x="688" y="280" fill="#E4E7EC" fontSize="11" fontFamily="DM Sans, sans-serif" textAnchor="middle">
              Straight Arm + 3-Hole Headshell
            </text>
          </svg>
        </div>
      </section>

      {/* Forensic Audit Table */}
      <section className="space-y-4 border-t border-[#242830] pt-8">
        <h2 className="font-display text-lg font-semibold text-[#F2F4F7]">
          Image-by-Image Forensic Breakdown
        </h2>
        <div className="overflow-x-auto rounded-lg border border-[#242830]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#242830] bg-[#14161B] text-[#A7AEB8]">
              <tr>
                <th className="px-4 py-3 font-medium">Scene Region</th>
                <th className="px-4 py-3 font-medium">Observed Detail</th>
                <th className="px-4 py-3 font-medium">Studio Calibration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242830] bg-[#0C0D10]">
              {FORENSIC_IMAGE_AUDIT.map((row) => (
                <tr key={row.region} className="hover:bg-[#14161B]/60">
                  <td className="px-4 py-3 font-medium text-[#F2F4F7] whitespace-nowrap">{row.region}</td>
                  <td className="px-4 py-3 text-[#C2C8D1] leading-relaxed">{row.observation}</td>
                  <td className="px-4 py-3 text-[#A7AEB8] leading-relaxed">{row.calibration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Stanton T.60 Specifications */}
      <section className="space-y-4 border-t border-[#242830] pt-8">
        <h2 className="font-display text-lg font-semibold text-[#F2F4F7]">
          Stanton T.60 Factory Specifications
        </h2>
        <div className="grid grid-cols-1 gap-x-8 gap-y-0 border-t border-[#242830] md:grid-cols-2">
          {STANTON_T60_SPECS.map((item) => (
            <div
              key={item.category}
              className="flex flex-col justify-between gap-1 border-b border-[#242830] py-3 sm:flex-row sm:items-center"
            >
              <span className="text-xs font-medium text-[#A7AEB8]">{item.category}</span>
              <span className="text-xs text-[#F2F4F7] sm:text-right">{item.spec}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Safe Zone Pixel Table */}
      <section className="space-y-4 border-t border-[#242830] pt-8">
        <h2 className="font-display text-lg font-semibold text-[#F2F4F7]">
          Social Media Safe Zones (1080 × 1920)
        </h2>
        <div className="overflow-x-auto rounded-lg border border-[#242830]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#242830] bg-[#14161B] text-[#A7AEB8]">
              <tr>
                <th className="px-4 py-3 font-medium">Platform</th>
                <th className="px-4 py-3 font-medium">Top Margin</th>
                <th className="px-4 py-3 font-medium">Bottom Margin</th>
                <th className="px-4 py-3 font-medium">Side Margins</th>
                <th className="px-4 py-3 font-medium">Safe Text Box</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242830] bg-[#0C0D10] font-mono tabular-nums">
              {SAFE_ZONE_TABLE.map((row) => (
                <tr key={row.platform} className="hover:bg-[#14161B]/60">
                  <td className="px-4 py-3 font-sans font-medium text-[#F2F4F7]">{row.platform}</td>
                  <td className="px-4 py-3 text-[#C2C8D1]">{row.top}</td>
                  <td className="px-4 py-3 text-[#C2C8D1]">{row.bottom}</td>
                  <td className="px-4 py-3 text-[#C2C8D1]">{row.sides}</td>
                  <td className="px-4 py-3 text-[#F2F4F7]">{row.safeBox}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

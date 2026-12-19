import React from 'react'

/* ---------------- Icons: dark outline, with the moving part in brand red ---------------- */
const RED = '#F41703'

// pathLength="1" lets one CSS animation draw every shape, whatever its real length
const P = (p) => <path pathLength="1" {...p} />
const C = (p) => <circle pathLength="1" {...p} />
const R = (p) => <rect pathLength="1" {...p} />

const Icon = ({ children }) => (
  <svg
    viewBox="8 8 48 48"
    className="fx-icon w-16 h-16 text-gray-900"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

// Outline of a gear; `phase` (degrees) turns it so that two gears mesh
const gear = (cx, cy, teeth, outer, inner, phase) => {
  const step = 360 / teeth
  const points = []
  for (let i = 0; i < teeth; i++) {
    for (const [offset, r] of [[-0.3, inner], [-0.17, outer], [0.17, outer], [0.3, inner]]) {
      const a = ((phase + (i + offset) * step) * Math.PI) / 180
      points.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`)
    }
  }
  return `M${points.join('L')}Z`
}
const BIG_GEAR = gear(26, 26, 12, 15.5, 12, 15)
const SMALL_GEAR = gear(42.3, 42.3, 8, 10.8, 7.4, 22.5)

export const IconMachinery = () => (
  <Icon>
    <g className="fx-turn">
      <P d={BIG_GEAR} />
      <C cx="26" cy="26" r="5" />
    </g>
    <g className="fx-turn-back" stroke={RED}>
      <P d={SMALL_GEAR} />
      <C cx="42.3" cy="42.3" r="2.8" />
    </g>
  </Icon>
)
export const IconProduct = () => (
  <Icon>
    <P d="M14 23v20l18 9 18-9V23" />
    <P d="M14 23l18 9 18-9" />
    <P d="M32 32v20" />
    <g className="fx-lid" stroke={RED}>
      <P d="M32 14l18 9-18 9-18-9z" fill="#fff" />
      <P d="M23 18.5l18 9" />
    </g>
  </Icon>
)
export const IconSupplier = () => (
  <Icon>
    <g stroke={RED}>
      <C cx="28" cy="24" r="4.2" />
      <P d="M20 36a8 7 0 0116 0" />
    </g>
    <g className="fx-scan">
      <C cx="28" cy="28" r="16" />
      <P d="M39.5 39.5L52 52" />
    </g>
  </Icon>
)
export const IconQuality = () => (
  <Icon>
    <P d="M32 11l17 7v13c0 11-7 18.5-17 22-10-3.5-17-11-17-22V18z" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M24 32l6 6 11-12" />
    </g>
  </Icon>
)
export const IconShipping = () => (
  <Icon>
    <g className="fx-rock">
      <P d="M11 38h42l-5 10H16z" />
      <P d="M42 38V22h7v16" />
      <g stroke={RED}>
        <R x="16" y="28" width="11" height="10" />
        <R x="27" y="28" width="11" height="10" />
        <R x="21.5" y="18" width="11" height="10" />
      </g>
    </g>
    <g className="fx-wave">
      <P d="M12 54q5-4 10 0t10 0 10 0 10 0" />
    </g>
  </Icon>
)
export const IconEndToEnd = () => (
  <Icon>
    <C cx="16" cy="48" r="4" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M20 48h20a8 8 0 000-16H24a8 8 0 010-16h16" />
    </g>
    <P d="M48 25c-4-4-6-6.5-6-9.5a6 6 0 0112 0c0 3-2 5.5-6 9.5z" />
    <C cx="48" cy="15.5" r="1.5" />
  </Icon>
)
export const IconCostSheet = () => (
  <Icon>
    <P d="M16 11h32v42l-5.3-4-5.4 4-5.3-4-5.3 4-5.4-4-5.3 4z" />
    <P d="M23 40h18" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M23 20h18" />
      <P d="M23 26.5h13" />
      <P d="M23 33h9" />
    </g>
  </Icon>
)
export const IconGlobe = () => (
  <Icon>
    <C cx="32" cy="32" r="20" />
    <P d="M12 32h40" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M32 12c6 5.5 9 12.5 9 20s-3 14.5-9 20" />
      <P d="M32 52c-6-5.5-9-12.5-9-20s3-14.5 9-20" />
    </g>
  </Icon>
)
export const IconFactory = () => (
  <Icon>
    <P d="M12 52V32l12 7v-7l12 7V24h6v28z" />
    <P d="M42 34h10v18H12" />
    <P d="M20 46h4M30 46h4" />
    <g className="fx-nudge" stroke={RED}>
      <P d="M39 19c0-4 6-3 6-7" />
      <P d="M46 20c0-3 5-3 5-6" />
    </g>
  </Icon>
)
export const IconChecklist = () => (
  <Icon>
    <P d="M25 15h-9v38h32V15h-9" />
    <R x="25" y="11" width="14" height="8" rx="2" />
    <P d="M34 30h8" />
    <P d="M34 42h8" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M22 30l3 3 5-6" />
      <P d="M22 42l3 3 5-6" />
    </g>
  </Icon>
)
export const IconSavings = () => (
  <Icon>
    <P d="M12 52h40" />
    <P d="M15 52V28h8v24" />
    <P d="M28 52V35h8v17" />
    <P d="M41 52V42h8v10" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M15 14l14 8 18 9" />
      <P d="M40 32.5l7.5-1-2.5-7" />
    </g>
  </Icon>
)
export const IconRisk = () => (
  <Icon>
    <P d="M32 12l21 38H11z" />
    <g className="fx-nudge" stroke={RED}>
      <P d="M32 27v11" />
      <P d="M32 43.5v.1" strokeWidth="3" />
    </g>
  </Icon>
)
export const IconClock = () => (
  <Icon>
    <C cx="32" cy="32" r="20" />
    <P d="M32 15v2M49 32h-2M32 49v-2M15 32h2" />
    <g className="fx-spin" stroke={RED}>
      {/* unseen circle: keeps the turning point at the centre of the clock */}
      <circle cx="32" cy="32" r="13" stroke="none" />
      <P d="M32 20v12l8 5" />
    </g>
  </Icon>
)
export const IconCnc = () => (
  <Icon>
    <P d="M12 12h40v7H12z" />
    <P d="M12 52h40M18 45h28v7H18z" />
    <g className="fx-scan">
      <P d="M26 19h12v9l-4 4h-4l-4-4z" />
      <P d="M32 32v7" stroke={RED} />
    </g>
    <P d="M25 45v-3h14v3" stroke={RED} />
  </Icon>
)
export const IconWrench = () => (
  <Icon>
    <g className="fx-rock">
      <P d="M50 18.5l-7 7-5-1.5-1.5-5 7-7a11 11 0 00-14.5 13.5L13 41.5a5.6 5.6 0 008 8L37 33.5A11 11 0 0050 18.5z" />
      <C cx="18" cy="45" r="1.2" stroke={RED} />
    </g>
    <g className="fx-redraw" stroke={RED}>
      <P d="M42 44l3 3 6-7" />
    </g>
  </Icon>
)
export const IconPot = () => (
  <Icon>
    <P d="M15 30h34v15a6 6 0 01-6 6H21a6 6 0 01-6-6z" />
    <P d="M15 36h-5M49 36h5" />
    <P d="M13 30h38" />
    <g className="fx-nudge" stroke={RED}>
      <P d="M24 23c0-4 4-4 4-9" />
      <P d="M34 23c0-4 4-4 4-9" />
    </g>
  </Icon>
)
export const IconNut = () => (
  <Icon>
    <g className="fx-turn">
      <P d="M22 14.7h20L52 32 42 49.3H22L12 32z" />
    </g>
    <g className="fx-redraw" stroke={RED}>
      <C cx="32" cy="32" r="8.5" />
    </g>
  </Icon>
)
export const IconBag = () => (
  <Icon>
    <P d="M16 22h32l3 30H13z" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M24 29v-9a8 8 0 0116 0v9" />
    </g>
  </Icon>
)
export const IconPlug = () => (
  <Icon>
    <P d="M19 24h26v8a13 13 0 01-26 0z" />
    <P d="M32 45v8" />
    <g className="fx-nudge" stroke={RED}>
      <P d="M26 24V12" />
      <P d="M38 24V12" />
    </g>
  </Icon>
)
export const IconDesign = () => (
  <Icon>
    <g className="fx-nudge">
      <P d="M18 39l24-25a5 5 0 017.2 7L25 46l-9.5 2.5z" />
      <P d="M38 18.5l7 7" />
    </g>
    <g className="fx-redraw" stroke={RED}>
      <P d="M12 54h40" />
    </g>
  </Icon>
)
export const IconFlask = () => (
  <Icon>
    <P d="M25 12h14" />
    <P d="M27 12v14L14.5 46a4 4 0 003.5 6h28a4 4 0 003.5-6L37 26V12" />
    <g className="fx-redraw" stroke={RED}>
      <P d="M19.5 39q6-3 12.5 0t12.5 0" />
    </g>
    <g className="fx-nudge" stroke={RED}>
      <C cx="28" cy="46" r="1.2" />
      <C cx="36" cy="45" r="1.2" />
    </g>
  </Icon>
)
export const IconInspect = () => (
  <Icon>
    <g className="fx-scan">
      <C cx="28" cy="28" r="16" />
      <P d="M39.5 39.5L52 52" />
    </g>
    <g className="fx-redraw" stroke={RED}>
      <P d="M21 28l5 5 9-10" />
    </g>
  </Icon>
)
export const IconTruck = () => (
  <Icon>
    <g className="fx-wave">
      <P d="M18 44h-5V20h24v24H26" />
      <P d="M37 28h8l7 8v8h-3M41 44h-4" />
      <C cx="22" cy="45" r="4" stroke={RED} />
      <C cx="45" cy="45" r="4" stroke={RED} />
    </g>
    <g className="fx-redraw" stroke={RED}>
      <P d="M19 28h11" />
      <P d="M19 34h7" />
    </g>
  </Icon>
)

import type { Ref } from "react";
import s from "./AyuAvatar.module.css";
import type { AyuState } from "./AyuState";

export type { AyuState } from "./AyuState";

declare module "react" {
  interface CSSProperties {
    "--level"?: number;
  }
}

const INK = "#172B40";
const GILL = "#E88AA3";
const GILL_TIP = "#F7B7C8";

// [rootX, rootY, angle, scale] per frond; right side mirrors the left.
const FRONDS = [
  [29, 47, -42, 1],
  [24, 58, -80, 1.1],
  [26, 69, -114, 0.92],
] as const;

function Frond({ x, y, angle, scale }: { x: number; y: number; angle: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
      <g className={s.frond}>
        {[-6, -10.5, -15].map((y) => (
          <g key={y} fill={GILL}>
            <circle cx={-2.6} cy={y} r={1.5} />
            <circle cx={2.6} cy={y} r={1.5} />
          </g>
        ))}
        <path d="M-2.4 1C-3-6-3.3-13-2.3-17.5C-1.3-21.8 1.3-21.8 2.3-17.5C3.3-13 3-6 2.4 1Z" fill={GILL} />
        <ellipse cy={-17.6} rx={2} ry={3} fill={GILL_TIP} />
      </g>
    </g>
  );
}

function Eye({ cx }: { cx: number }) {
  return (
    <g className={s.eye}>
      <g className={s.pupil}>
        <circle cx={cx} cy={60} r={4} fill={INK} />
        <circle cx={cx + 1.4} cy={58.5} r={1.4} fill="#fff" />
      </g>
    </g>
  );
}

type Props = {
  state?: AyuState;
  size?: number;
  label?: string;
  avatarRef?: Ref<SVGSVGElement>;
  level?: number;
  liveLevel?: boolean;
};

export function AyuAvatar({ state = "idle", size = 96, label, avatarRef, level, liveLevel }: Props) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  const style = typeof level === "number" && Number.isFinite(level) ? { "--level": Math.min(1, Math.max(0, level)) } : undefined;
  return (
    <svg ref={avatarRef} className={s.root} data-state={state} data-live-level={liveLevel ? "true" : undefined} style={style} width={size} height={size} viewBox="0 0 120 120" focusable="false" {...a11y}>
      <ellipse className={s.shadow} cx={60} cy={111} rx={26} ry={3.6} fill="#172B40" opacity={0.12} />
      <g className={s.float}>
        <g className={s.character}>
          {/* body */}
          <ellipse cx={60} cy={95} rx={21} ry={14} fill="#E9A9B8" />
          <ellipse cx={60} cy={94} rx={20} ry={13} fill="#F6C9D3" />
          <ellipse cx={60} cy={97} rx={11} ry={8} fill="#FCE3E8" />
          <ellipse cx={43} cy={102} rx={5.5} ry={3.2} fill="#E9A9B8" transform="rotate(-25 43 102)" />
          <ellipse cx={77} cy={102} rx={5.5} ry={3.2} fill="#E9A9B8" transform="rotate(25 77 102)" />

          <g className={s.gillsL}>
            {FRONDS.map(([x, y, angle, scale]) => (
              <Frond key={angle} x={x} y={y} angle={angle} scale={scale} />
            ))}
          </g>
          <g className={s.gillsR}>
            {FRONDS.map(([x, y, angle, scale]) => (
              <Frond key={angle} x={120 - x} y={y} angle={-angle} scale={scale} />
            ))}
          </g>

          {/* head: shade rim, base, soft top light */}
          <path d="M20 63C20 40 38 31.5 60 31.5S100 40 100 63C100 81 82 89 60 89S20 81 20 63Z" fill="#E9A9B8" />
          <path d="M21 61.5C21 40 38 31.5 60 31.5S99 40 99 61.5C99 79 81 86.5 60 86.5S21 79 21 61.5Z" fill="#F6C9D3" />
          <ellipse cx={54} cy={43} rx={22} ry={7.5} fill="#fff" opacity={0.22} />

          <ellipse cx={35} cy={68} rx={5.5} ry={3.2} fill="#F29BB0" opacity={0.55} />
          <ellipse cx={85} cy={68} rx={5.5} ry={3.2} fill="#F29BB0" opacity={0.55} />

          <g className={s.eyes}>
            <g className={s.eyesOpen}>
              <Eye cx={45} />
              <Eye cx={75} />
            </g>
            <g className={s.eyesHappy} fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round">
              <path d="M40.5 61.5Q45 56 49.5 61.5" />
              <path d="M70.5 61.5Q75 56 79.5 61.5" />
            </g>
            <g className={s.eyesClosed} fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round">
              <path d="M40.5 60Q45 63.5 49.5 60" />
              <path d="M70.5 60Q75 63.5 79.5 60" />
            </g>
          </g>

          <g className={s.brows} fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round">
            <path d="M40 53.5L48.5 50.5" />
            <path d="M80 53.5L71.5 50.5" />
          </g>

          <g fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <path className={s.smile} d="M55.5 68.5Q60 72.5 64.5 68.5" />
            <path className={s.worry} d="M55.5 71Q60 68 64.5 71" />
          </g>
          <path className={s.grin} d="M53 67Q60 67.8 67 67Q65.5 75.5 60 75.5Q54.5 75.5 53 67Z" fill={INK} />
          <ellipse className={s.mouthOpen} cx={60} cy={70.5} rx={3.4} ry={3} fill={INK} />

          <path className={s.sweat} d="M90 40Q93.5 45.5 93.5 47.5A3.5 3.5 0 0 1 86.5 47.5Q86.5 45.5 90 40Z" fill="#CFE3EE" stroke="#9EC3D8" strokeWidth={0.8} />
        </g>
      </g>

      <g className={s.dots} fill={INK}>
        <circle cx={98} cy={30} r={2.6} />
        <circle cx={106} cy={24} r={2.6} />
        <circle cx={114} cy={18} r={2.6} />
      </g>
      <path className={s.z} d="M96 18H104L96 27H104" fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

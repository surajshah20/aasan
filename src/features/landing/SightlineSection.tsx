import React, { useRef, useState } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { computeSeatSightline, STADIUM_PITCH_CENTER, CINEMA_SCREEN_CENTER } from '../../lib/sightline';
import { toDevanagariDigits } from '../../lib/date';

interface SightlineSectionProps {
  language: 'en' | 'ne';
}

interface SightlinePreset {
  id: string;
  chip: string;
  venueType: 'stadium' | 'cinema';
  bigMetricEn: string;
  bigMetricNe: string;
  metaEn: string;
  metaNe: string;
}

const a1M = computeSeatSightline([0, 1.92, 76.2], STADIUM_PITCH_CENTER);
const n8M = computeSeatSightline([0, 10.7, 89.2], STADIUM_PITCH_CENTER);
const k6M = computeSeatSightline([0, 4.0, 6.7], CINEMA_SCREEN_CENTER);
const b6M = computeSeatSightline([0, 1.55, -2.75], CINEMA_SCREEN_CENTER);

const SIGHTLINE_PRESETS: SightlinePreset[] = [
  {
    id: 'a1',
    chip: 'ROW A · 1',
    venueType: 'stadium',
    bigMetricEn: `${Math.round(a1M.distanceM)} m`,
    bigMetricNe: `${toDevanagariDigits(Math.round(a1M.distanceM))} मि.`,
    metaEn: `PAVILION LOWER · ${a1M.elevationM.toFixed(1)} m ELEVATION · ${Math.abs(a1M.angleDeg).toFixed(1)}° ANGLE · NPR 1,200`,
    metaNe: `तल्लो प्याभिलियन · ${toDevanagariDigits(a1M.elevationM.toFixed(1))} मि. उचाइ · ${toDevanagariDigits(Math.abs(a1M.angleDeg).toFixed(1))}° कोण · रू १,२००`,
  },
  {
    id: 'n8',
    chip: 'ROW N · 8',
    venueType: 'stadium',
    bigMetricEn: `${Math.round(n8M.distanceM)} m`,
    bigMetricNe: `${toDevanagariDigits(Math.round(n8M.distanceM))} मि.`,
    metaEn: `PAVILION UPPER · ${n8M.elevationM.toFixed(1)} m ELEVATION · ${Math.abs(n8M.angleDeg).toFixed(1)}° ANGLE · NPR 1,500`,
    metaNe: `माथिल्लो प्याभिलियन · ${toDevanagariDigits(n8M.elevationM.toFixed(1))} मि. उचाइ · ${toDevanagariDigits(Math.abs(n8M.angleDeg).toFixed(1))}° कोण · रू १,५००`,
  },
  {
    id: 'k6',
    chip: 'ROW K · 6',
    venueType: 'cinema',
    bigMetricEn: `${k6M.distanceM.toFixed(1)} m`,
    bigMetricNe: `${toDevanagariDigits(k6M.distanceM.toFixed(1))} मि.`,
    metaEn: `ROYAL RECLINER · ${k6M.elevationM.toFixed(1)} m RISER · 0° LEVEL · NPR 650`,
    metaNe: `रोयल रिक्लाइनर · ${toDevanagariDigits(k6M.elevationM.toFixed(1))} मि. उचाइ · ०° स्तर · रू ६५०`,
  },
  {
    id: 'b6',
    chip: 'ROW B · 6',
    venueType: 'cinema',
    bigMetricEn: `${b6M.distanceM.toFixed(1)} m`,
    bigMetricNe: `${toDevanagariDigits(b6M.distanceM.toFixed(1))} मि.`,
    metaEn: `QFX AUDI 1 · ${b6M.elevationM.toFixed(1)} m RISER · +${Math.round(b6M.angleDeg)}° ANGLE · NPR 360`,
    metaNe: `QFX अडी १ · ${toDevanagariDigits(b6M.elevationM.toFixed(1))} मि. उचाइ · +${toDevanagariDigits(Math.round(b6M.angleDeg))}° कोण · रू ३६०`,
  },
];

export const SightlineSection: React.FC<SightlineSectionProps> = ({ language }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string>('a1');

  const active = SIGHTLINE_PRESETS.find((p) => p.id === selectedId) || SIGHTLINE_PRESETS[0];

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.8', 'end 0.65'],
  });

  const rayProgress = useTransform(scrollYProgress, [0, 0.72], [0, 1]);
  const labelOpacity = useTransform(scrollYProgress, [0.4, 0.82], [0, 1]);

  const steps =
    language === 'ne'
      ? [
          {
            num: '01',
            text: `पङ्क्ति A सिट १ पिचबाट ${toDevanagariDigits(Math.round(a1M.distanceM))} मिटर टाढा र ${toDevanagariDigits(a1M.elevationM.toFixed(1))} मिटर उचाइमा छ। पङ्क्ति N ${toDevanagariDigits(Math.round(n8M.distanceM))} मिटर र ${toDevanagariDigits(n8M.elevationM.toFixed(1))} मिटर उचाइमा छ।`,
          },
          {
            num: '02',
            text: `सिनेमाको पङ्क्ति K बाट ${toDevanagariDigits(k6M.distanceM.toFixed(1))} मिटर दूरीमा पूरै पर्दा ०° स्तरमा देखिन्छ। पङ्क्ति B बाट +${toDevanagariDigits(Math.round(b6M.angleDeg))}° माथि हेर्नुपर्छ।`,
          },
          {
            num: '03',
            text: 'सिट छान्नुहोस्, १० मिनेटको होल्डमा राख्नुहोस्, र QR पास लिनुहोस्।',
          },
        ]
      : [
          {
            num: '01',
            text: `Row A, seat 1 is ${Math.round(a1M.distanceM)} m from the wickets at ${a1M.elevationM.toFixed(1)} m elevation. Row N is ${Math.round(n8M.distanceM)} m away at ${n8M.elevationM.toFixed(1)} m.`,
          },
          {
            num: '02',
            text: `From cinema row K you face the screen level at ${k6M.distanceM.toFixed(1)} m. From row B you look up ${Math.round(b6M.angleDeg)}°.`,
          },
          {
            num: '03',
            text: 'Pick up to 8 seats, hold them for 10 minutes, and download the pass.',
          },
        ];

  return (
    <section
      id="sightlines"
      ref={sectionRef}
      className="w-full bg-[#EFEBE3] text-[#15151A] py-20 sm:py-28 px-4 sm:px-6 border-t border-[#15151A]/15"
    >
      {/* Architect's Drawing Sheet */}
      <div
        className="max-w-[1200px] mx-auto border border-[#15151A]/25 relative"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(21,21,26,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(21,21,26,0.045) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      >
        {/* Top Sheet Bar + Seat Selector */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-8 py-4 border-b border-[#15151A]/18">
          <span className="font-mono text-[12px] sm:text-[13px] text-[#15151A]/85 tracking-[0.04em]">
            {language === 'ne' ? 'दृष्टि-रेखा ज्यामिति' : 'SIGHTLINE GEOMETRY · LIVE TELEMETRY'}
          </span>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Select reference seat">
            {SIGHTLINE_PRESETS.map((preset) => {
              const isSelected = preset.id === active.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedId(preset.id)}
                  className={`h-8 px-3 rounded-[6px] font-mono text-[12px] border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#15151A] text-[#EFEBE3] border-[#15151A] font-medium'
                      : 'bg-[#EFEBE3]/80 text-[#15151A]/85 border-[#15151A]/25 hover:border-[#15151A]'
                  }`}
                >
                  {preset.chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* Large Typographic Moment + Active Sightline Drawing */}
        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#15151A]/18">
          <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-[#15151A]/18">
            <div>
              <p className="font-mono text-[12px] sm:text-[13px] text-[#15151A]/80 uppercase tracking-[0.04em] mb-3">
                {active.venueType === 'stadium'
                  ? language === 'ne'
                    ? 'पिचसम्मको दूरी'
                    : 'DISTANCE TO WICKETS'
                  : language === 'ne'
                    ? 'पर्दासम्मको दूरी'
                    : 'DISTANCE TO SCREEN'}
              </p>
              <div className="font-mono font-medium text-[84px] sm:text-[128px] lg:text-[160px] leading-[0.88] tracking-[-0.04em] text-[#15151A] tabular-nums">
                {language === 'ne' ? active.bigMetricNe : active.bigMetricEn}
              </div>
            </div>

            <p className="font-mono text-[12px] sm:text-[13px] text-[#15151A]/85 leading-relaxed pt-4 border-t border-[#15151A]/15">
              {language === 'ne' ? active.metaNe : active.metaEn}
            </p>
          </div>

          {/* Sightline Drawings (Full-width inside card, zero clipping) */}
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center gap-8">
            {/* 1. Stadium Top-Down Sightline Plan */}
            <div>
              <div className="flex items-center justify-between mb-3 font-mono text-[12px] text-[#15151A]/80">
                <span>TU CRICKET GROUND · PLAN</span>
                <span>SCALE 1:1200</span>
              </div>
              <svg viewBox="0 0 640 315" className="w-full h-auto block" fill="none">
                <ellipse cx="320" cy="148" rx="260" ry="126" stroke="rgba(21,21,26,0.28)" strokeWidth="1.2" />
                <ellipse cx="320" cy="148" rx="216" ry="102" stroke="rgba(21,21,26,0.55)" strokeWidth="1.2" />
                <ellipse cx="320" cy="148" rx="168" ry="78" stroke="rgba(21,21,26,0.25)" strokeDasharray="4 4" strokeWidth="1" />
                <rect x="296" y="141" width="48" height="14" stroke="#15151A" strokeWidth="1.4" />
                <circle cx="302" cy="148" r="2.5" fill="#15151A" />
                <circle cx="338" cy="148" r="2.5" fill="#15151A" />

                {/* A1 and N8 markers */}
                <circle
                  cx="320"
                  cy="250"
                  r={active.id === 'a1' ? 6 : 4}
                  fill={active.id === 'a1' ? '#C98A12' : '#15151A'}
                />
                <circle
                  cx="382"
                  cy="268"
                  r={active.id === 'n8' ? 6 : 4}
                  fill={active.id === 'n8' ? '#C98A12' : '#15151A'}
                />

                {/* Sightline rays */}
                <m.line
                  x1="320"
                  y1="250"
                  x2="320"
                  y2="148"
                  stroke={active.id === 'n8' ? '#15151A' : '#C98A12'}
                  strokeOpacity={active.id === 'n8' ? 0.35 : 1}
                  strokeWidth={active.id === 'n8' ? 1.2 : 2.2}
                  style={prefersReduced ? undefined : { pathLength: rayProgress }}
                />
                <m.line
                  x1="382"
                  y1="268"
                  x2="320"
                  y2="148"
                  stroke={active.id === 'n8' ? '#C98A12' : '#15151A'}
                  strokeOpacity={active.id === 'n8' ? 1 : 0.45}
                  strokeWidth={active.id === 'n8' ? 2.2 : 1.2}
                  strokeDasharray={active.id === 'n8' ? undefined : '4 3'}
                  style={prefersReduced ? undefined : { pathLength: rayProgress }}
                />

                <m.g style={prefersReduced ? undefined : { opacity: labelOpacity }}>
                  <text x="328" y="204" fill="#15151A" fontSize="12" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                    78 m · 2.3°
                  </text>
                  <text x="392" y="274" fill="#15151A" fontSize="12" fontFamily="JetBrains Mono, monospace">
                    ROW N · 90 m · 10.7 m UP
                  </text>
                  <text x="168" y="254" fill="#15151A" fontSize="12" fontFamily="JetBrains Mono, monospace">
                    ROW A · 3.2 m UP
                  </text>
                </m.g>
              </svg>
            </div>

            {/* 2. Cinema Auditorium Side Profile */}
            <div className="pt-6 border-t border-[#15151A]/15">
              <div className="flex items-center justify-between mb-3 font-mono text-[12px] text-[#15151A]/80">
                <span>QFX CIVIL MALL AUDI 1 · SECTION</span>
                <span>11 RISERS · 1.05 m PITCH</span>
              </div>
              <svg viewBox="0 0 640 225" className="w-full h-auto block" fill="none">
                <path
                  d="M 36 188 L 216 188 L 216 178 L 246 178 L 246 168 L 276 168 L 276 158 L 306 158 L 306 148 L 336 148 L 336 138 L 366 138 L 366 128 L 396 128 L 396 118 L 426 118 L 426 108 L 456 108 L 456 98 L 486 98 L 486 88 L 546 88"
                  stroke="rgba(21,21,26,0.55)"
                  strokeWidth="1.4"
                />
                <line x1="72" y1="34" x2="72" y2="158" stroke="#15151A" strokeWidth="3" />
                <circle cx="72" cy="96" r="3.5" fill="#15151A" />

                <circle
                  cx="261"
                  cy="156"
                  r={active.id === 'b6' ? 6 : 4}
                  fill={active.id === 'b6' ? '#C98A12' : '#15151A'}
                />
                <circle
                  cx="516"
                  cy="76"
                  r={active.id === 'k6' ? 6 : 4}
                  fill={active.id === 'k6' ? '#C98A12' : '#15151A'}
                />

                <m.line
                  x1="516"
                  y1="76"
                  x2="72"
                  y2="96"
                  stroke={active.id === 'b6' ? '#15151A' : '#C98A12'}
                  strokeOpacity={active.id === 'b6' ? 0.35 : 1}
                  strokeWidth={active.id === 'b6' ? 1.2 : 2.2}
                  style={prefersReduced ? undefined : { pathLength: rayProgress }}
                />
                <m.line
                  x1="261"
                  y1="156"
                  x2="72"
                  y2="96"
                  stroke={active.id === 'b6' ? '#C98A12' : '#15151A'}
                  strokeOpacity={active.id === 'b6' ? 1 : 0.45}
                  strokeWidth={active.id === 'b6' ? 2.2 : 1.2}
                  strokeDasharray={active.id === 'b6' ? undefined : '4 3'}
                  style={prefersReduced ? undefined : { pathLength: rayProgress }}
                />

                <m.g style={prefersReduced ? undefined : { opacity: labelOpacity }}>
                  <text x="334" y="64" fill="#15151A" fontSize="12" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                    ROW K · 20.2 m · 0° LEVEL
                  </text>
                  <text x="142" y="144" fill="#15151A" fontSize="12" fontFamily="JetBrains Mono, monospace">
                    ROW B · 10.8 m · +13°
                  </text>
                </m.g>
              </svg>
            </div>
          </div>
        </div>

        {/* Bottom 3-Column Plain Steps + Architect Title Block */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#15151A]/18">
          {steps.map((step) => (
            <div key={step.num} className="p-6 sm:p-8 flex gap-4 items-baseline">
              <span className="font-mono text-[13px] font-medium text-[#9A6708] shrink-0">{step.num}</span>
              <p className={`text-[18px] sm:text-[19px] text-[#15151A] ${language === 'ne' ? 'leading-[1.6]' : 'leading-relaxed'}`}>
                {step.text}
              </p>
            </div>
          ))}
        </div>

        {/* Architect Title Block Bottom-Right */}
        <div className="flex justify-end border-t border-[#15151A]/18">
          <div className="border-l border-[#15151A]/20 px-5 py-2.5 font-mono text-[12px] text-[#15151A]/85 tracking-[0.04em]">
            AASAN · SHEET 01 · 1:1200
          </div>
        </div>
      </div>
    </section>
  );
};

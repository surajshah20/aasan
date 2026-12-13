import React, { useRef } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';

interface SightlineSectionProps {
  language: 'en' | 'ne';
}

export const SightlineSection: React.FC<SightlineSectionProps> = ({ language }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.78', 'end 0.65'],
  });

  const rayProgress = useTransform(scrollYProgress, [0, 0.75], [0, 1]);
  const labelOpacity = useTransform(scrollYProgress, [0.45, 0.85], [0, 1]);

  const steps =
    language === 'ne'
      ? [
          {
            num: '01',
            text: 'पङ्क्ति A सिट १ पिचबाट ७८ मिटर टाढा र ३.२ मिटर उचाइमा छ। पङ्क्ति N ९० मिटर र १०.७ मिटर उचाइमा छ।',
          },
          {
            num: '02',
            text: 'सिनेमाको पङ्क्ति K बाट २०.२ मिटर दूरीमा पूरै पर्दा ०° स्तरमा देखिन्छ। पङ्क्ति B बाट +१३° माथि हेर्नुपर्छ।',
          },
          {
            num: '03',
            text: 'सिट छान्नुहोस्, १० मिनेटको होल्डमा राख्नुहोस्, र QR पास लिनुहोस्।',
          },
        ]
      : [
          {
            num: '01',
            text: 'Row A, seat 1 is 78 m from the wickets at 3.2 m elevation. Row N is 90 m away at 10.7 m.',
          },
          {
            num: '02',
            text: 'From cinema row K you face the screen level at 20.2 m. From row B you look up 13°.',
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
      className="w-full bg-[#0A0A0B] text-[#F4F3EF] py-24 sm:py-32 px-4 sm:px-6 border-t border-white/[0.08]"
    >
      <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-start">
        {/* Left/Center: Two Architectural Thin-Line SVG Sightline Drawings */}
        <div className="lg:col-span-7 space-y-8">
          {/* 1. Stadium Top-Down Sightline Plan */}
          <div className="rounded-[10px] border border-white/[0.10] bg-[#111113] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 font-mono text-[11px] text-[#8F9096]">
              <span>TU CRICKET GROUND · PLAN</span>
              <span>SCALE 1:1200</span>
            </div>
            <svg viewBox="0 0 640 300" className="w-full h-auto" fill="none">
              {/* Outer bowl & inner boundary */}
              <ellipse cx="320" cy="150" rx="250" ry="122" stroke="rgba(244,243,239,0.22)" strokeWidth="1" />
              <ellipse cx="320" cy="150" rx="210" ry="98" stroke="rgba(244,243,239,0.38)" strokeWidth="1" />
              <ellipse cx="320" cy="150" rx="165" ry="76" stroke="rgba(244,243,239,0.18)" strokeDasharray="4 4" strokeWidth="1" />
              {/* Pitch strip */}
              <rect x="296" y="143" width="48" height="14" stroke="#F4F3EF" strokeWidth="1" />
              {/* Wickets */}
              <circle cx="302" cy="150" r="2.2" fill="#F4F3EF" />
              <circle cx="338" cy="150" r="2.2" fill="#F4F3EF" />

              {/* Chosen seat Row A1 (bottom pavilion) & Row N8 (upper pavilion) */}
              <circle cx="320" cy="248" r="4" fill="#F5B335" />
              <circle cx="372" cy="264" r="3.5" fill="#F4F3EF" />

              {/* Sightline rays */}
              <m.line
                x1="320"
                y1="248"
                x2="320"
                y2="150"
                stroke="#F5B335"
                strokeWidth="1.5"
                style={prefersReduced ? undefined : { pathLength: rayProgress }}
              />
              <m.line
                x1="372"
                y1="264"
                x2="320"
                y2="150"
                stroke="#F4F3EF"
                strokeOpacity="0.6"
                strokeWidth="1"
                strokeDasharray="3 3"
                style={prefersReduced ? undefined : { pathLength: rayProgress }}
              />

              {/* Measured Mono Labels */}
              <m.g style={prefersReduced ? undefined : { opacity: labelOpacity }}>
                <text x="328" y="206" fill="#F5B335" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  78 m · 2.3°
                </text>
                <text x="380" y="268" fill="#F4F3EF" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  ROW N · 90 m · 10.7 m UP
                </text>
                <text x="190" y="252" fill="#F5B335" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  ROW A · 3.2 m UP
                </text>
              </m.g>
            </svg>
          </div>

          {/* 2. Cinema Auditorium Side Profile */}
          <div className="rounded-[10px] border border-white/[0.10] bg-[#111113] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4 font-mono text-[11px] text-[#8F9096]">
              <span>QFX CIVIL MALL AUDI 1 · SECTION</span>
              <span>11 RISERS · 1.05 m PITCH</span>
            </div>
            <svg viewBox="0 0 640 220" className="w-full h-auto" fill="none">
              {/* Floor & 11 stepped risers */}
              <path
                d="M 40 185 L 220 185 L 220 176 L 250 176 L 250 166 L 280 166 L 280 156 L 310 156 L 310 146 L 340 146 L 340 136 L 370 136 L 370 126 L 400 126 L 400 116 L 430 116 L 430 106 L 460 106 L 460 96 L 490 96 L 490 86 L 540 86"
                stroke="rgba(244,243,239,0.45)"
                strokeWidth="1.2"
              />
              {/* Curved Screen */}
              <line x1="72" y1="36" x2="72" y2="156" stroke="#F4F3EF" strokeWidth="2.5" />
              <circle cx="72" cy="96" r="3" fill="#F4F3EF" />

              {/* Row B (front) & Row K (recliner) */}
              <circle cx="265" cy="154" r="3.5" fill="#F4F3EF" />
              <circle cx="515" cy="74" r="4" fill="#F5B335" />

              {/* Sightlines */}
              <m.line
                x1="515"
                y1="74"
                x2="72"
                y2="96"
                stroke="#F5B335"
                strokeWidth="1.5"
                style={prefersReduced ? undefined : { pathLength: rayProgress }}
              />
              <m.line
                x1="265"
                y1="154"
                x2="72"
                y2="96"
                stroke="#F4F3EF"
                strokeOpacity="0.6"
                strokeWidth="1"
                strokeDasharray="3 3"
                style={prefersReduced ? undefined : { pathLength: rayProgress }}
              />

              <m.g style={prefersReduced ? undefined : { opacity: labelOpacity }}>
                <text x="340" y="64" fill="#F5B335" fontSize="11" fontFamily="JetBrains Mono, monospace">
                  ROW K · 20.2 m · 0° LEVEL
                </text>
                <text x="150" y="142" fill="#F4F3EF" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  ROW B · 10.8 m · +13°
                </text>
              </m.g>
            </svg>
          </div>
        </div>

        {/* Right: Plain Numbered 3-Step List */}
        <div className="lg:col-span-5 lg:pt-6 space-y-8">
          {steps.map((step) => (
            <div key={step.num} className="border-t border-white/[0.10] pt-5 flex gap-5 items-baseline">
              <span className="font-mono text-sm text-[#F5B335] shrink-0">{step.num}</span>
              <p className={`text-base sm:text-lg text-[#F4F3EF] ${language === 'ne' ? 'leading-[1.6]' : 'leading-relaxed'}`}>
                {step.text}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

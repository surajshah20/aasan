import React, { useRef, useState } from 'react';
import { m, useScroll, useTransform, useMotionValueEvent, useReducedMotion } from 'framer-motion';

interface PinnedJourneySectionProps {
  language: 'en' | 'ne';
}

export const PinnedJourneySection: React.FC<PinnedJourneySectionProps> = ({ language }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const [activeStep, setActiveStep] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const next = latest < 0.34 ? 0 : latest < 0.68 ? 1 : 2;
    if (next !== activeStep) setActiveStep(next);
  });

  const step1Opacity = useTransform(scrollYProgress, [0, 0.28, 0.38], [1, 1, 0]);
  const step2Opacity = useTransform(scrollYProgress, [0.28, 0.38, 0.62, 0.72], [0, 1, 1, 0]);
  const step3Opacity = useTransform(scrollYProgress, [0.62, 0.72, 1], [0, 1, 1]);
  const svgDraw = useTransform(scrollYProgress, [0.02, 0.28], [0, 1]);
  const progressWidth = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  const steps = [
    {
      num: '01',
      label: language === 'ne' ? 'टीयू क्रिकेट मैदान · एरियल नक्सा' : 'TU Cricket Ground · Aerial Map',
      copy:
        language === 'ne'
          ? 'प्याभिलियन वा प्यारापेटको खण्ड छान्नुहोस्।'
          : 'Pick any stand across the ground from above.',
      img: '/images/landing/stadium-day.webp',
      img1200: '/images/landing/stadium-day-1200.webp',
    },
    {
      num: '02',
      label:
        language === 'ne'
          ? 'ग्रान्ड प्याभिलियन · पङ्क्ति A · सिट १'
          : 'Grand Pavilion · Row A · Seat 1',
      copy:
        language === 'ne'
          ? 'सिटबाटै पिचको वास्तविक उचाइ र कोण हेर्नुहोस्।'
          : 'Inspect the live pitch sightline at eye level.',
      img: '/images/landing/seat-view-day.webp',
      img1200: '/images/landing/seat-view-day-1200.webp',
    },
    {
      num: '03',
      label:
        language === 'ne'
          ? 'रोयल रिक्लाइनर · पङ्क्ति K · सिट ६'
          : 'Royal Recliner · Row K · Seat 6',
      copy:
        language === 'ne'
          ? 'सिनेमा हलको पर्दा, दूरी र रिक्लाइनर पङ्क्ति तुलना गर्नुहोस्।'
          : 'Compare cinema screen scale and recliner rows in 3D.',
      img: '/images/landing/cinema-hall.webp',
      img1200: '/images/landing/cinema-hall-1200.webp',
    },
  ];

  return (
    <section
      ref={containerRef}
      data-surface="dark"
      className="relative w-full bg-[#0A0A0B] text-[#EDEDED] md:h-[300vh]"
    >
      {/* Mobile / Reduced Motion: Clean stacked editorial reveals */}
      <div className={prefersReduced ? 'block py-20 px-4 sm:px-6 space-y-12 max-w-[1200px] mx-auto' : 'md:hidden py-20 px-4 space-y-12'}>
        {steps.map((s) => (
          <div key={s.num} className="space-y-4">
            <div className="relative aspect-[16/10] w-full rounded-[14px] overflow-hidden border border-white/[0.08] bg-[#111113]">
              <img
                src={s.img1200}
                alt={s.label}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-[#0A0A0B]/85 border border-white/[0.1] text-[11px] text-[#EDEDED]">
                {s.label}
              </div>
            </div>
            <div className="flex items-baseline gap-3">
              <span className="font-serif text-2xl text-[#F5B335]">{s.num}</span>
              <p className={`text-sm text-[#D9D2C5] ${language === 'ne' ? 'leading-[1.6]' : ''}`}>{s.copy}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Sticky Pinned 3-State Frame */}
      {!prefersReduced && (
        <div className="hidden md:flex sticky top-0 h-screen w-full flex-col justify-center px-6 py-16">
          <div className="w-full max-w-[1200px] mx-auto flex flex-col gap-6">
            {/* Step header & thin progress line */}
            <div className="flex items-end justify-between gap-6">
              <div className="flex items-baseline gap-4 min-w-0">
                <span className="font-serif text-4xl lg:text-5xl text-[#F5B335] tabular-nums">
                  {steps[activeStep].num}
                </span>
                <p
                  className={`text-base lg:text-lg text-[#EDEDED] truncate ${
                    language === 'ne' ? 'leading-[1.6]' : ''
                  }`}
                >
                  {steps[activeStep].copy}
                </p>
              </div>
              <span className="text-xs text-[#9A9AA2] tabular-nums shrink-0">
                {steps[activeStep].num} / 03
              </span>
            </div>

            <div className="w-full h-px bg-white/[0.10] relative overflow-hidden">
              <m.div style={{ width: progressWidth }} className="absolute inset-y-0 left-0 bg-[#F5B335]" />
            </div>

            {/* Sticky 16:9 Product Frame */}
            <div className="relative w-full h-[64vh] max-h-[680px] rounded-[14px] overflow-hidden border border-white/[0.08] bg-[#111113]">
              {/* State 1: Aerial Stadium + SVG section outlines */}
              <m.div style={{ opacity: step1Opacity }} className="absolute inset-0">
                <img
                  src={steps[0].img}
                  srcSet={`${steps[0].img1200} 1200w, ${steps[0].img} 1920w`}
                  sizes="(max-width: 1200px) 100vw, 1200px"
                  alt={steps[0].label}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <svg
                  viewBox="0 0 1200 675"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  fill="none"
                >
                  <m.ellipse
                    cx="600"
                    cy="345"
                    rx="355"
                    ry="205"
                    stroke="#F5B335"
                    strokeWidth="2"
                    strokeOpacity="0.85"
                    style={{ pathLength: svgDraw }}
                  />
                  <m.ellipse
                    cx="600"
                    cy="345"
                    rx="295"
                    ry="165"
                    stroke="#EDEDED"
                    strokeWidth="1.25"
                    strokeOpacity="0.55"
                    style={{ pathLength: svgDraw }}
                  />
                </svg>
                <div className="absolute bottom-5 left-5 px-3.5 py-1.5 rounded-full bg-[#0A0A0B]/85 border border-white/[0.1] text-xs text-[#EDEDED]">
                  {steps[0].label}
                </div>
              </m.div>

              {/* State 2: Stadium Seat View */}
              <m.div style={{ opacity: step2Opacity }} className="absolute inset-0">
                <img
                  src={steps[1].img}
                  srcSet={`${steps[1].img1200} 1200w, ${steps[1].img} 1920w`}
                  sizes="(max-width: 1200px) 100vw, 1200px"
                  alt={steps[1].label}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-5 left-5 px-3.5 py-1.5 rounded-full bg-[#0A0A0B]/85 border border-white/[0.1] text-xs text-[#EDEDED]">
                  {steps[1].label}
                </div>
              </m.div>

              {/* State 3: Cinema Hall */}
              <m.div style={{ opacity: step3Opacity }} className="absolute inset-0">
                <img
                  src={steps[2].img}
                  srcSet={`${steps[2].img1200} 1200w, ${steps[2].img} 1920w`}
                  sizes="(max-width: 1200px) 100vw, 1200px"
                  alt={steps[2].label}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-5 left-5 px-3.5 py-1.5 rounded-full bg-[#0A0A0B]/85 border border-white/[0.1] text-xs text-[#EDEDED]">
                  {steps[2].label}
                </div>
              </m.div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

import React, { useRef, useState } from 'react';
import { m, useScroll, useMotionValueEvent, useReducedMotion } from 'framer-motion';
import { Button } from '../../ui';

export interface HeroSeatFrame {
  id: string;
  venueId: string;
  eventId: string;
  sectionId: string;
  row: string;
  number: number;
  labelEn: string;
  labelNe: string;
  image: string;
  image1200: string;
  blur: string;
}

export const HERO_SEAT_FRAMES: HeroSeatFrame[] = [
  {
    id: 'pavilion-a1',
    venueId: 'tu_cricket_ground',
    eventId: 'event_tu_cricket_1',
    sectionId: 'tu_pavilion_end',
    row: 'A',
    number: 1,
    labelEn: 'PAVILION · ROW A · SEAT 1 · 78 m to the wickets · 3.2 m up · NPR 1,200',
    labelNe: 'प्याभिलियन · पङ्क्ति A · सिट १ · ७८ मि. पिच दूरी · ३.२ मि. उचाइ · रू १,२००',
    image: '/images/landing/seats/pavilion-a1.webp',
    image1200: '/images/landing/seats/pavilion-a1-1200.webp',
    blur: '/images/landing/seats/pavilion-a1-blur.webp',
  },
  {
    id: 'east-d12',
    venueId: 'tu_cricket_ground',
    eventId: 'event_tu_cricket_2',
    sectionId: 'tu_north_east',
    row: 'D',
    number: 12,
    labelEn: 'EAST STAND · ROW D · SEAT 12 · 70 m to the wickets · 4.7 m up · NPR 600',
    labelNe: 'पूर्व स्ट्यान्ड · पङ्क्ति D · सिट १२ · ७० मि. पिच दूरी · ४.७ मि. उचाइ · रू ६००',
    image: '/images/landing/seats/east-d12.webp',
    image1200: '/images/landing/seats/east-d12-1200.webp',
    blur: '/images/landing/seats/east-d12-blur.webp',
  },
  {
    id: 'pavilion-upper-n8',
    venueId: 'tu_cricket_ground',
    eventId: 'event_tu_cricket_1',
    sectionId: 'tu_pavilion_end',
    row: 'N',
    number: 8,
    labelEn: 'PAVILION UPPER · ROW N · SEAT 8 · 90 m to the wickets · 10.7 m up · NPR 1,500',
    labelNe: 'माथिल्लो प्याभिलियन · पङ्क्ति N · सिट ८ · ९० मि. पिच दूरी · १०.७ मि. उचाइ · रू १,५००',
    image: '/images/landing/seats/pavilion-upper-n8.webp',
    image1200: '/images/landing/seats/pavilion-upper-n8-1200.webp',
    blur: '/images/landing/seats/pavilion-upper-n8-blur.webp',
  },
  {
    id: 'west-f4',
    venueId: 'tu_cricket_ground',
    eventId: 'event_tu_cricket_2',
    sectionId: 'tu_west_stand',
    row: 'F',
    number: 4,
    labelEn: 'WEST STAND · ROW F · SEAT 4 · 72 m to the wickets · 5.7 m up · NPR 500',
    labelNe: 'पश्चिम स्ट्यान्ड · पङ्क्ति F · सिट ४ · ७२ मि. पिच दूरी · ५.७ मि. उचाइ · रू ५००',
    image: '/images/landing/seats/west-f4.webp',
    image1200: '/images/landing/seats/west-f4-1200.webp',
    blur: '/images/landing/seats/west-f4-blur.webp',
  },
  {
    id: 'cinema-b6',
    venueId: 'qfx_civil_audi1',
    eventId: 'event_qfx_movie_1',
    sectionId: 'qfx_audi1_standard',
    row: 'B',
    number: 6,
    labelEn: 'QFX AUDI 1 · ROW B · SEAT 6 · 10.8 m to screen · +13° angle · NPR 360',
    labelNe: 'QFX अडी १ · पङ्क्ति B · सिट ६ · १०.८ मि. पर्दा दूरी · +१३° कोण · रू ३६०',
    image: '/images/landing/seats/cinema-b6.webp',
    image1200: '/images/landing/seats/cinema-b6-1200.webp',
    blur: '/images/landing/seats/cinema-b6-blur.webp',
  },
  {
    id: 'cinema-k6',
    venueId: 'qfx_civil_audi1',
    eventId: 'event_qfx_movie_1',
    sectionId: 'qfx_audi1_recliner',
    row: 'K',
    number: 6,
    labelEn: 'ROYAL RECLINER · ROW K · SEAT 6 · 20.2 m to screen · 0° level · NPR 650',
    labelNe: 'रोयल रिक्लाइनर · पङ्क्ति K · सिट ६ · २०.२ मि. पर्दा दूरी · ०° स्तर · रू ६५०',
    image: '/images/landing/seats/cinema-k6.webp',
    image1200: '/images/landing/seats/cinema-k6-1200.webp',
    blur: '/images/landing/seats/cinema-k6-blur.webp',
  },
];

interface HeroSectionProps {
  language: 'en' | 'ne';
  onInspectSeat: (seat: HeroSeatFrame) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ language, onInspectSeat }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState(0);
  const [manualLocked, setManualLocked] = useState(false);
  const dragStartX = useRef<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (manualLocked || prefersReduced) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;
    const idx = Math.min(
      HERO_SEAT_FRAMES.length - 1,
      Math.max(0, Math.floor(latest * HERO_SEAT_FRAMES.length))
    );
    if (idx !== activeIdx) setActiveIdx(idx);
  });

  const current = HERO_SEAT_FRAMES[activeIdx];

  const stepSeat = (delta: number) => {
    setManualLocked(true);
    setActiveIdx((prev) => (prev + delta + HERO_SEAT_FRAMES.length) % HERO_SEAT_FRAMES.length);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    dragStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (Math.abs(dx) > 40) {
      stepSeat(dx < 0 ? 1 : -1);
    }
  };

  return (
    <section
      ref={containerRef}
      className={prefersReduced ? 'relative w-full h-screen min-h-[640px]' : 'relative w-full md:h-[220vh] h-screen min-h-[640px]'}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="sticky top-0 w-full h-screen min-h-[640px] overflow-hidden bg-[#0A0A0B] flex flex-col justify-between pt-20 pb-8 sm:pb-12 px-4 sm:px-6 cursor-ew-resize md:cursor-default"
      >
        {/* Crossfading Real 3D Seat-View Captures */}
        <div className="absolute inset-0 w-full h-full">
          {HERO_SEAT_FRAMES.map((frame, idx) => (
            <m.img
              key={frame.id}
              src={frame.image}
              srcSet={`${frame.image1200} 1200w, ${frame.image} 1920w`}
              sizes="100vw"
              alt={language === 'ne' ? frame.labelNe : frame.labelEn}
              fetchPriority={idx === 0 ? 'high' : 'auto'}
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
              initial={false}
              animate={{ opacity: idx === activeIdx ? 1 : 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.45, ease: [0.2, 0.8, 0.2, 1] }}
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
              style={{
                backgroundImage: `url(${frame.blur})`,
                backgroundSize: 'cover',
              }}
            />
          ))}

          {/* Soft left gradient behind headline (0 to 45% opacity, ~40% width) + subtle bottom legibility band */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(10,10,11,0.45) 0%, rgba(10,10,11,0.20) 24%, rgba(10,10,11,0) 42%), linear-gradient(180deg, rgba(10,10,11,0) 76%, rgba(10,10,11,0.58) 100%)',
            }}
          />
        </div>

        {/* Lower-left Headline (120 to 140px desktop on stadium; compact lower-left on cinema so screen stays unobstructed) */}
        <div className="relative z-10 max-w-[1200px] w-full mx-auto mt-auto mb-5 sm:mb-6">
          <div className={current.venueId === 'qfx_civil_audi1' ? 'max-w-[560px]' : 'max-w-[920px]'}>
            <h1
              className={`font-sans font-medium text-[#F4F3EF] tracking-[-0.035em] ${
                language === 'ne'
                  ? 'text-[40px] sm:text-[64px] lg:text-[84px] leading-[1.22]'
                  : current.venueId === 'qfx_civil_audi1'
                    ? 'text-[42px] sm:text-[64px] lg:text-[74px] leading-[0.96]'
                    : 'text-[48px] sm:text-[84px] lg:text-[124px] leading-[0.94]'
              } mb-5`}
            >
              {language === 'ne'
                ? 'त्यहाँ बस्नुअघि यहाँ बसेर हेर्नुहोस्।'
                : 'Sit here before you sit there.'}
            </h1>

            <Button variant="accent" size="lg" onClick={() => onInspectSeat(current)}>
              {language === 'ne' ? 'यो सिटको ३D दृश्य हेर्नुहोस्' : 'Open live 3D view'}
            </Button>
          </div>
        </div>

        {/* Bottom-left Mono Seat Telemetry + Step Controls */}
        <div className="relative z-10 max-w-[1200px] w-full mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-white/[0.16] pt-4">
          <div className="min-w-0">
            <p className="font-mono text-[13px] text-[#F4F3EF]/90 tracking-tight leading-relaxed sm:truncate">
              {language === 'ne' ? current.labelNe : current.labelEn}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {HERO_SEAT_FRAMES.map((frame, idx) => (
              <button
                key={frame.id}
                type="button"
                onClick={() => {
                  setManualLocked(true);
                  setActiveIdx(idx);
                }}
                aria-label={`View seat ${idx + 1}: ${frame.row}-${frame.number}`}
                className={`h-7 px-2.5 rounded-[6px] font-mono text-[11px] border transition-colors cursor-pointer ${
                  idx === activeIdx
                    ? 'bg-[#F5B335] text-[#0A0A0B] border-[#F5B335] font-medium'
                    : 'bg-[#0A0A0B]/70 text-[#F4F3EF]/80 border-white/[0.15] hover:border-white/[0.35]'
                }`}
              >
                {frame.row}{frame.number}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

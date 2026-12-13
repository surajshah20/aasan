import React, { useRef } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { Button } from '../../ui';

interface HeroSectionProps {
  language: 'en' | 'ne';
  onPrimaryAction: () => void;
  onBrowseCinemas: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  language,
  onPrimaryAction,
  onBrowseCinemas,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  });

  const nightOpacity = useTransform(scrollYProgress, [0.12, 0.72], [0, 1]);
  const plateScale = useTransform(scrollYProgress, [0, 0.85], [1.0, 1.06]);
  const headlineY = useTransform(scrollYProgress, [0, 0.55], [0, -48]);
  const headlineOpacity = useTransform(scrollYProgress, [0.18, 0.62], [1, 0]);
  const scrollCueOpacity = useTransform(scrollYProgress, [0, 0.14], [1, 0]);

  return (
    <section
      ref={containerRef}
      data-surface="dark"
      className={prefersReduced ? 'relative w-full h-screen min-h-[640px]' : 'relative w-full md:h-[150vh] h-screen min-h-[640px]'}
    >
      <div className="sticky top-0 w-full h-screen min-h-[640px] overflow-hidden bg-[#0A0A0B] flex flex-col justify-end pb-14 sm:pb-20 pt-20">
        {/* Full-bleed Day & Night Plates */}
        <m.div
          style={prefersReduced ? undefined : { scale: plateScale }}
          className="absolute inset-0 w-full h-full will-change-transform"
        >
          <img
            src="/images/landing/stadium-day.webp"
            srcSet="/images/landing/stadium-day-1200.webp 1200w, /images/landing/stadium-day.webp 1920w"
            sizes="100vw"
            alt={language === 'ne' ? 'टीयू क्रिकेट मैदान दिनको दृश्य' : 'TU Cricket Ground aerial day view'}
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-center"
            style={{
              backgroundImage: 'url(/images/landing/stadium-day-blur.webp)',
              backgroundSize: 'cover',
            }}
          />

          <m.img
            src="/images/landing/stadium-night.webp"
            srcSet="/images/landing/stadium-night-1200.webp 1200w, /images/landing/stadium-night.webp 1920w"
            sizes="100vw"
            alt=""
            aria-hidden="true"
            decoding="async"
            style={{ opacity: prefersReduced ? 0 : nightOpacity }}
            className="hidden md:block absolute inset-0 w-full h-full object-cover object-center will-change-[opacity]"
          />

          {/* Editorial dark scrim for WCAG AA legibility */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,10,11,0.42) 0%, rgba(10,10,11,0.18) 42%, rgba(10,10,11,0.86) 100%), linear-gradient(90deg, rgba(10,10,11,0.72) 0%, rgba(10,10,11,0.32) 55%, rgba(10,10,11,0.08) 100%)',
            }}
          />
        </m.div>

        {/* Foreground Typography */}
        <m.div
          style={prefersReduced ? undefined : { y: headlineY, opacity: headlineOpacity }}
          className="relative z-10 w-full max-w-[1200px] mx-auto px-4 sm:px-6"
        >
          <div className="max-w-[920px]">
            <h1
              className={`font-serif font-normal text-[#EDEDED] tracking-[-0.025em] ${
                language === 'ne'
                  ? 'text-[44px] sm:text-[72px] lg:text-[104px] leading-[1.25]'
                  : 'text-[48px] sm:text-[84px] lg:text-[128px] leading-[0.94]'
              } mb-6`}
            >
              {language === 'ne' ? (
                <>
                  टिकट काट्नुअघि आफ्नो{' '}
                  <span className="italic text-[#F5B335]">सिट</span> हेर्नुहोस्।
                </>
              ) : (
                <>
                  See your <span className="italic">seat</span>
                  <br className="hidden sm:inline" /> before you book.
                </>
              )}
            </h1>

            <p
              className={`text-[#D9D2C5] text-base sm:text-lg max-w-[460px] mb-8 ${
                language === 'ne' ? 'leading-[1.6]' : 'leading-relaxed'
              }`}
            >
              {language === 'ne'
                ? 'रंगशालाको पिच वा सिनेमाको पर्दा आफ्नै सिटबाट ३D मा पूर्वावलोकन गर्नुहोस्।'
                : 'Preview the pitch or cinema screen from your exact seat in 3D before paying.'}
            </p>

            <div className="flex flex-wrap items-center gap-6">
              <Button variant="accent" size="lg" onClick={onPrimaryAction}>
                {language === 'ne' ? 'खेल रोज्नुहोस्' : 'Choose a match'}
              </Button>

              <button
                type="button"
                onClick={onBrowseCinemas}
                className="text-sm font-medium text-[#EDEDED] hover:text-[#F5B335] transition-colors duration-150 cursor-pointer"
              >
                {language === 'ne' ? 'सिनेमा हल हेर्नुहोस् →' : 'Browse cinemas →'}
              </button>
            </div>
          </div>
        </m.div>

        {/* Scroll Cue */}
        {!prefersReduced && (
          <m.div
            style={{ opacity: scrollCueOpacity }}
            className="hidden md:flex absolute bottom-6 right-6 z-10 items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#D9D2C5]/80 pointer-events-none"
          >
            <span>{language === 'ne' ? 'स्क्रोल' : 'Scroll'}</span>
            <span className="w-6 h-px bg-[#D9D2C5]/50" />
          </m.div>
        )}
      </div>
    </section>
  );
};

import React, { useRef } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { Button } from '../../ui';

interface ClosingSectionProps {
  language: 'en' | 'ne';
  onAction: () => void;
}

export const ClosingSection: React.FC<ClosingSectionProps> = ({ language, onAction }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const scale = useTransform(scrollYProgress, [0, 1], [1.0, 1.07]);

  return (
    <section
      ref={sectionRef}
      data-surface="dark"
      className="relative w-full min-h-[90vh] bg-[#0A0A0B] text-[#EDEDED] flex items-center justify-center overflow-hidden px-4 sm:px-6 py-28"
    >
      <m.img
        src="/images/landing/stadium-night.webp"
        srcSet="/images/landing/stadium-night-1200.webp 1200w, /images/landing/stadium-night.webp 1920w"
        sizes="100vw"
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        style={prefersReduced ? undefined : { scale }}
        className="absolute inset-0 w-full h-full object-cover will-change-transform"
      />

      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,10,11,0.72) 0%, rgba(10,10,11,0.52) 50%, rgba(10,10,11,0.88) 100%)',
        }}
      />

      <m.div
        initial={prefersReduced ? undefined : { opacity: 0, y: 16 }}
        whileInView={prefersReduced ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 0.65, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative z-10 max-w-[900px] mx-auto text-center"
      >
        <h2
          className={`font-serif font-normal tracking-[-0.025em] text-[#EDEDED] mb-8 ${
            language === 'ne'
              ? 'text-[44px] sm:text-[72px] lg:text-[96px] leading-[1.25]'
              : 'text-[48px] sm:text-[88px] lg:text-[132px] leading-[0.95]'
          }`}
        >
          {language === 'ne' ? (
            <>
              तपाईंको <span className="italic text-[#F5B335]">सिट</span> तयार छ।
            </>
          ) : (
            <>
              Your <span className="italic">seat</span> is waiting.
            </>
          )}
        </h2>

        <Button variant="accent" size="lg" onClick={onAction}>
          {language === 'ne' ? '३D दृश्य सुरु गर्नुहोस्' : 'Enter 3D seat view'}
        </Button>
      </m.div>
    </section>
  );
};

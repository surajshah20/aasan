import React, { useRef } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';

interface StatementSectionProps {
  language: 'en' | 'ne';
}

export const StatementSection: React.FC<StatementSectionProps> = ({ language }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const markY = useTransform(scrollYProgress, [0, 1], [60, -70]);

  const sentence =
    language === 'ne'
      ? 'भुक्तानी गर्नुअघि नै कोण, दूरी र दर्शक दीर्घाको वास्तविक अनुभव लिनुहोस्।'
      : 'Know the angle, the distance, and the sightline before you pay a single rupee.';

  const words = sentence.split(' ');
  const italicWord = language === 'ne' ? 'वास्तविक' : 'sightline';

  return (
    <section
      ref={sectionRef}
      data-surface="cream"
      className="relative w-full bg-[#F3EEE4] text-[#0A0A0B] py-28 sm:py-40 px-4 sm:px-6 overflow-hidden"
    >
      {/* Oversized Clipped Crimson आसन Mark */}
      <m.div
        style={prefersReduced ? undefined : { y: markY }}
        aria-hidden="true"
        className="pointer-events-none select-none absolute -right-8 sm:right-6 top-1/2 -translate-y-1/2 font-serif font-semibold text-[180px] sm:text-[300px] lg:text-[380px] leading-none text-[#dc143c]/[0.11] whitespace-nowrap"
      >
        आसन
      </m.div>

      <div className="relative z-10 max-w-[1200px] mx-auto">
        <p
          className={`font-serif font-normal max-w-[960px] tracking-[-0.02em] ${
            language === 'ne'
              ? 'text-[36px] sm:text-[54px] lg:text-[68px] leading-[1.45]'
              : 'text-[40px] sm:text-[64px] lg:text-[84px] leading-[1.04]'
          }`}
        >
          {words.map((word, idx) => {
            const clean = word.replace(/[.,—]/g, '');
            const isItalic = clean === italicWord;
            if (prefersReduced) {
              return (
                <span key={idx} className={isItalic ? 'italic' : undefined}>
                  {word}{' '}
                </span>
              );
            }
            return (
              <m.span
                key={idx}
                initial={{ opacity: 0.16, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{
                  duration: 0.55,
                  delay: Math.min(idx * 0.035, 0.45),
                  ease: [0.2, 0.8, 0.2, 1],
                }}
                className={`inline-block mr-[0.26em] ${isItalic ? 'italic' : ''}`}
              >
                {word}
              </m.span>
            );
          })}
        </p>

        <p
          className={`mt-10 text-sm sm:text-base text-[#0A0A0B]/70 max-w-[520px] ${
            language === 'ne' ? 'leading-[1.6]' : 'leading-relaxed'
          }`}
        >
          {language === 'ne'
            ? 'नेपालका प्रमुख क्रिकेट मैदान र सिनेमा हलहरूको सटीक ३D सिट दृश्य — छिटो, स्पष्ट र विश्वसनीय।'
            : 'Accurate 3D sightlines for Nepal’s cricket grounds and cinema halls — built for clarity before checkout.'}
        </p>
      </div>
    </section>
  );
};

import React, { useRef } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';

interface HowItWorksSectionProps {
  language: 'en' | 'ne';
}

export const HowItWorksSection: React.FC<HowItWorksSectionProps> = ({ language }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.8', 'end 0.55'],
  });

  const lineScale = useTransform(scrollYProgress, [0, 1], [0, 1]);

  const steps = [
    {
      num: '01',
      title: language === 'ne' ? 'स्थान र खण्ड छान्नुहोस्' : 'Choose a stand or hall',
      desc:
        language === 'ne'
          ? 'टीयू मैदानको एरियल नक्सा वा QFX सिनेमा हलको पङ्क्तिबाट आफ्नो क्षेत्र छान्नुहोस्।'
          : 'Open the aerial TU Ground map or step straight inside a multiplex auditorium.',
    },
    {
      num: '02',
      title: language === 'ne' ? 'सिटबाट ३D दृश्य हेर्नुहोस्' : 'Inspect the live sightline',
      desc:
        language === 'ne'
          ? 'सिटमा क्लिक गरी पिच वा पर्दाको वास्तविक कोण, दूरी र उचाइ जाँच्नुहोस्।'
          : 'Fly into any seat to check the angle, elevation, and distance before committing.',
    },
    {
      num: '03',
      title: language === 'ne' ? 'सिट लक गरी पास लिनुहोस्' : 'Lock seats & get your pass',
      desc:
        language === 'ne'
          ? '१० मिनेटको होल्डसहित डेमो वालेटबाट भुक्तानी गरी तुरुन्तै QR पास डाउनलोड गर्नुहोस्।'
          : 'Hold up to 8 seats for 10 minutes, complete checkout, and export your QR pass.',
    },
  ];

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      data-surface="dark"
      className="w-full bg-[#0A0A0B] text-[#EDEDED] py-28 sm:py-36 px-4 sm:px-6 border-t border-white/[0.08]"
    >
      <div className="max-w-[1200px] mx-auto">
        <div className="mb-16 sm:mb-20">
          <p className="text-xs uppercase tracking-[0.08em] text-[#9A9AA2] mb-3">
            {language === 'ne' ? 'प्रक्रिया' : 'How it works'}
          </p>
          <h2
            className={`font-serif font-normal tracking-[-0.02em] ${
              language === 'ne' ? 'text-4xl sm:text-5xl leading-[1.35]' : 'text-4xl sm:text-6xl leading-none'
            }`}
          >
            {language === 'ne' ? (
              <>
                तीन चरणमा <span className="italic">निश्चिन्त</span> बुकिङ
              </>
            ) : (
              <>
                Three steps to <span className="italic">certainty</span>
              </>
            )}
          </h2>
        </div>

        {/* Connecting line drawn on scroll (desktop) */}
        <div className="hidden md:block relative w-full h-px bg-white/[0.08] mb-12 overflow-hidden">
          <m.div
            style={prefersReduced ? { scaleX: 1 } : { scaleX: lineScale, transformOrigin: 'left' }}
            className="absolute inset-0 bg-[#F5B335]/70"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 sm:gap-10">
          {steps.map((step, idx) => (
            <m.div
              key={step.num}
              initial={prefersReduced ? undefined : { opacity: 0, y: 16 }}
              whileInView={prefersReduced ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.6, delay: idx * 0.08, ease: [0.2, 0.8, 0.2, 1] }}
              className="border-t border-white/[0.08] pt-6 md:border-t-0 md:pt-0"
            >
              <span className="font-serif text-5xl sm:text-6xl text-[#F5B335] block mb-5 tabular-nums">
                {step.num}
              </span>
              <h3
                className={`text-lg sm:text-xl font-medium text-[#EDEDED] mb-2.5 ${
                  language === 'ne' ? 'leading-[1.5]' : ''
                }`}
              >
                {step.title}
              </h3>
              <p
                className={`text-sm text-[#9A9AA2] ${
                  language === 'ne' ? 'leading-[1.6]' : 'leading-relaxed'
                }`}
              >
                {step.desc}
              </p>
            </m.div>
          ))}
        </div>
      </div>
    </section>
  );
};

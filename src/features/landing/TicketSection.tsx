import React, { useRef } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';

interface TicketSectionProps {
  language: 'en' | 'ne';
  onBookSample: () => void;
}

export const TicketSection: React.FC<TicketSectionProps> = ({ language, onBookSample }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'center center'],
  });

  const x = useTransform(scrollYProgress, [0, 1], [36, 0]);
  const rotate = useTransform(scrollYProgress, [0, 1], [1.5, 0]);
  const opacity = useTransform(scrollYProgress, [0, 0.7], [0.4, 1]);

  return (
    <section
      id="ticket-preview"
      ref={sectionRef}
      className="w-full bg-[#111113] text-[#F4F3EF] py-24 sm:py-32 px-4 sm:px-6 border-t border-white/[0.08] overflow-hidden"
    >
      <div className="max-w-[1000px] mx-auto flex flex-col items-center gap-8">
        <p className={`text-sm sm:text-base text-[#8F9096] text-center ${language === 'ne' ? 'leading-[1.6]' : ''}`}>
          {language === 'ne'
            ? 'तिर्नुअघि सिटको स्थान प्रमाणित हुन्छ — पछि यही कोड पासमा छापिन्छ।'
            : 'Every coordinate verified before checkout — printed straight onto your pass.'}
        </p>

        {/* Physical Ticket Stub */}
        <m.div
          style={prefersReduced ? undefined : { x, rotate, opacity }}
          onClick={onBookSample}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onBookSample();
            }
          }}
          className="relative w-full max-w-[780px] rounded-[12px] bg-[#F4F3EF] text-[#0A0A0B] grid grid-cols-1 md:grid-cols-12 overflow-hidden shadow-2xl cursor-pointer group"
        >
          {/* Left Main Pass */}
          <div className="md:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b md:border-b-0 md:border-r border-dashed border-black/25 relative">
            {/* Solid Crimson आसन Strip */}
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] bg-[#dc143c] text-white text-xs font-medium">
                आसन · AASAN
              </span>
              <span className="font-mono text-xs text-[#0A0A0B]/70">ASN-882194</span>
            </div>

            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#0A0A0B]/65 mb-1">
                TU INTERNATIONAL CRICKET GROUND · KIRTIPUR
              </p>
              <h3 className="font-sans text-2xl sm:text-3xl font-medium tracking-[-0.02em]">
                Nepal vs Netherlands — T20 Final
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-black/15">
              <div>
                <p className="font-mono text-[10px] text-[#0A0A0B]/60">SEAT</p>
                <p className="font-mono text-2xl sm:text-3xl font-medium">A-01</p>
              </div>
              <div>
                <p className="font-mono text-[10px] text-[#0A0A0B]/60">DISTANCE</p>
                <p className="font-mono text-lg sm:text-xl font-medium">78 m · 3.2 m</p>
              </div>
              <div>
                <p className="font-mono text-[10px] text-[#0A0A0B]/60">PRICE</p>
                <p className="font-mono text-lg sm:text-xl font-medium">रू १,२००</p>
              </div>
            </div>

            {/* Perforation notches */}
            <span className="hidden md:block absolute -right-2.5 -top-2.5 w-5 h-5 rounded-full bg-[#111113]" aria-hidden="true" />
            <span className="hidden md:block absolute -right-2.5 -bottom-2.5 w-5 h-5 rounded-full bg-[#111113]" aria-hidden="true" />
          </div>

          {/* Right Tear Stub */}
          <div className="md:col-span-4 p-6 sm:p-8 flex flex-col items-center justify-between gap-4 bg-[#EAE8E1]">
            <div className="w-full flex items-center justify-between font-mono text-[10px] text-[#0A0A0B]/65">
              <span>BLOCK P1</span>
              <span>२८ मंसिर</span>
            </div>

            <div className="p-2.5 bg-white rounded-[6px] border border-black/10">
              <QRCodeSVG
                value="AASAN-ASN-882194-PAVILION-A-1"
                size={96}
                level="M"
                title="Booking verification QR code"
              />
            </div>

            <p className="font-mono text-[10px] text-[#0A0A0B]/65 text-center tracking-wide">
              DEMO — not valid for entry
            </p>
          </div>
        </m.div>
      </div>
    </section>
  );
};

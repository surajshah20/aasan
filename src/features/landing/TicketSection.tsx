import React, { useRef } from 'react';
import { m, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import eventsData from '../../data/events.json';
import { EventItem } from '../../types';
import { formatNepaliBSDate } from '../../lib/date';
import { computeSeatSightline, STADIUM_PITCH_CENTER } from '../../lib/sightline';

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

  const x = useTransform(scrollYProgress, [0, 1], [32, 0]);
  const rotateX = useTransform(scrollYProgress, [0, 1], [8, 0]);
  const rotateY = useTransform(scrollYProgress, [0, 1], [-4, 0]);
  const opacity = useTransform(scrollYProgress, [0, 0.7], [0.5, 1]);
  const tuEvent = (eventsData as unknown as EventItem[]).find((e) => e.id === 'event_tu_cricket_1') || (eventsData as unknown as EventItem[])[0];
  const bsDate = formatNepaliBSDate(tuEvent?.dateISO || '2026-11-28');
  const pavilionA1 = computeSeatSightline([0, 1.92, 76.2], STADIUM_PITCH_CENTER);

  return (
    <section
      id="ticket-preview"
      ref={sectionRef}
      className="w-full bg-[#1B1917] text-[#F4F3EF] py-24 sm:py-32 px-4 sm:px-6 border-t border-white/[0.08] overflow-hidden"
    >
      <div className="max-w-[1200px] mx-auto flex flex-col items-center gap-10" style={{ perspective: 1200 }}>
        <p className={`text-[17px] sm:text-[18px] text-[#E2DFD8] text-center ${language === 'ne' ? 'leading-[1.6]' : ''}`}>
          {language === 'ne'
            ? 'सिट, दूरी र मूल्य तपाईंको पासमा छापिन्छ।'
            : 'Seat, distance and price are printed on your pass.'}
        </p>

        {/* Physical Ticket Stub (~1.4x larger, 8° 3D scroll tilt, thin crimson accent) */}
        <m.div
          style={prefersReduced ? undefined : { x, rotateX, rotateY, opacity, transformStyle: 'preserve-3d' }}
          onClick={onBookSample}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onBookSample();
            }
          }}
          className="relative w-full max-w-[1040px] rounded-[14px] bg-[#F4F3EF] text-[#15151A] border-t-[3px] border-t-[#dc143c] grid grid-cols-1 md:grid-cols-12 overflow-hidden shadow-2xl cursor-pointer group"
        >
          {/* Left Main Pass */}
          <div className="md:col-span-8 p-8 sm:p-11 flex flex-col justify-between gap-8 border-b md:border-b-0 md:border-r border-dashed border-black/25 relative">
            {/* Solid Crimson आसन Strip */}
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[4px] bg-[#dc143c] text-white text-[13px] font-medium">
                आसन · AASAN
              </span>
              <span className="font-mono text-[13px] text-[#15151A]/80">ASN-882194</span>
            </div>

            <div>
              <p className="font-mono text-[12px] uppercase tracking-[0.06em] text-[#15151A]/75 mb-2">
                TU INTERNATIONAL CRICKET GROUND · KIRTIPUR
              </p>
              <h3 className="font-sans text-3xl sm:text-4xl font-medium tracking-[-0.02em]">
                {tuEvent?.title?.[language] || tuEvent?.title?.en || 'Nepal vs Netherlands: T20 Tri-Series Final'}
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-black/15">
              <div>
                <p className="font-mono text-[12px] text-[#15151A]/75">SEAT</p>
                <p className="font-mono text-3xl sm:text-4xl font-medium">A-01</p>
              </div>
              <div>
                <p className="font-mono text-[12px] text-[#15151A]/75">DISTANCE</p>
                <p className="font-mono text-xl sm:text-2xl font-medium">
                  {Math.round(pavilionA1.distanceM)} m · {pavilionA1.elevationM.toFixed(1)} m
                </p>
              </div>
              <div>
                <p className="font-mono text-[12px] text-[#15151A]/75">PRICE</p>
                <p className="font-mono text-xl sm:text-2xl font-medium">रू १,२००</p>
              </div>
            </div>

            {/* Perforation notches matching #1B1917 */}
            <span className="hidden md:block absolute -right-3 -top-3 w-6 h-6 rounded-full bg-[#1B1917]" aria-hidden="true" />
            <span className="hidden md:block absolute -right-3 -bottom-3 w-6 h-6 rounded-full bg-[#1B1917]" aria-hidden="true" />
          </div>

          {/* Right Tear Stub */}
          <div className="md:col-span-4 p-8 sm:p-11 flex flex-col items-center justify-between gap-6 bg-[#EAE8E1]">
            <div className="w-full flex items-center justify-between font-mono text-[12px] text-[#15151A]/80">
              <span>BLOCK P1</span>
              <span>{bsDate}</span>
            </div>

            <div className="p-3 bg-white rounded-[8px] border border-black/10">
              <QRCodeSVG
                value="AASAN-ASN-882194-PAVILION-A-1"
                size={128}
                level="M"
                title="Booking verification QR code"
              />
            </div>

            <p className="font-mono text-[12px] text-[#15151A]/80 text-center tracking-wide">
              DEMO · Not valid for entry
            </p>
          </div>
        </m.div>
      </div>
    </section>
  );
};

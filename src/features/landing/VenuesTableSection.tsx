import React, { useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Venue } from '../../types';
import { formatPrice } from '../../lib/money';

interface VenuesTableSectionProps {
  language: 'en' | 'ne';
  venues: Venue[];
  onSelectVenue: (venueId: string) => void;
}

export const VenuesTableSection: React.FC<VenuesTableSectionProps> = ({
  language,
  venues,
  onSelectVenue,
}) => {
  const prefersReduced = useReducedMotion();
  const [typeFilter, setTypeFilter] = useState<'all' | 'stadium' | 'cinema'>('all');
  const [hoveredVenue, setHoveredVenue] = useState<Venue | null>(null);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });

  const filtered = useMemo(() => {
    return venues.filter((v) => (typeFilter === 'all' ? true : v.type === typeFilter));
  }, [venues, typeFilter]);

  const previewImgFor = (venue: Venue) =>
    venue.type === 'stadium'
      ? '/images/landing/seats/pavilion-a1-1200.webp'
      : '/images/landing/seats/cinema-k6-1200.webp';

  return (
    <section
      id="venues-table"
      className="relative w-full bg-[#0A0A0B] text-[#F4F3EF] py-20 sm:py-28 px-4 sm:px-6 border-t border-white/[0.08]"
    >
      <div className="max-w-[1200px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <h2
            className={`font-sans font-medium text-2xl sm:text-3xl tracking-[-0.02em] ${
              language === 'ne' ? 'leading-[1.4]' : ''
            }`}
          >
            {language === 'ne' ? 'उपलब्ध स्थानहरू' : 'Venues'}
          </h2>

          <div
            role="tablist"
            aria-label="Filter venues"
            className="inline-flex rounded-[8px] border border-white/[0.12] p-0.5 bg-[#111113] self-start"
          >
            {(
              [
                { id: 'all', en: 'All', ne: 'सबै' },
                { id: 'stadium', en: 'Stadium', ne: 'रंगशाला' },
                { id: 'cinema', en: 'Cinema', ne: 'सिनेमा' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={typeFilter === tab.id}
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-medium transition-colors cursor-pointer ${
                  typeFilter === tab.id
                    ? 'bg-[#F5B335] text-[#0A0A0B]'
                    : 'text-[#8F9096] hover:text-[#F4F3EF]'
                }`}
              >
                {language === 'ne' ? tab.ne : tab.en}
              </button>
            ))}
          </div>
        </div>

        <div
          className="border-t border-white/[0.10]"
          onMouseMove={(e) => setCursor({ x: e.clientX, y: e.clientY })}
          onMouseLeave={() => setHoveredVenue(null)}
        >
          {filtered.map((venue) => {
            const minPrice = Math.min(...venue.sections.map((s) => s.priceNPR));
            const title = language === 'ne' ? venue.name.ne : venue.name.en;
            const kind =
              venue.type === 'stadium'
                ? language === 'ne'
                  ? 'क्रिकेट मैदान'
                  : 'Stadium'
                : venue.chain || 'Cinema';

            return (
              <div
                key={venue.id}
                role="button"
                tabIndex={0}
                onMouseEnter={() => setHoveredVenue(venue)}
                onClick={() => onSelectVenue(venue.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectVenue(venue.id);
                  }
                }}
                className="group grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-baseline py-5 border-b border-white/[0.08] cursor-pointer transition-colors hover:bg-white/[0.025] px-2 -mx-2 rounded-[6px]"
              >
                <div className="sm:col-span-5 text-xl sm:text-2xl font-medium text-[#F4F3EF] group-hover:text-[#F5B335] transition-colors">
                  {title}
                </div>
                <div className="sm:col-span-3 text-sm text-[#8F9096]">{venue.city}</div>
                <div className="sm:col-span-2 font-mono text-xs text-[#8F9096] uppercase">
                  {kind}
                </div>
                <div className="sm:col-span-2 sm:text-right font-mono text-sm text-[#F4F3EF] tabular-nums mt-1 sm:mt-0">
                  {language === 'ne'
                    ? `${formatPrice(minPrice, language)} बाट`
                    : `from ${formatPrice(minPrice, language)}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cursor-following Live-Capture Preview (Desktop) */}
      {!prefersReduced && hoveredVenue && (
        <div
          aria-hidden="true"
          className="hidden lg:block fixed z-40 pointer-events-none w-[240px] h-[135px] rounded-[8px] overflow-hidden border border-white/[0.16] shadow-2xl bg-[#111113]"
          style={{
            left: cursor.x + 20,
            top: cursor.y - 68,
          }}
        >
          <img
            src={previewImgFor(hoveredVenue)}
            alt=""
            className="w-full h-full object-cover"
          />
        </div>
      )}
    </section>
  );
};

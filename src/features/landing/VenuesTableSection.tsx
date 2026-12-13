import React, { useMemo, useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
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
  const [search, setSearch] = useState('');
  const [hoveredVenue, setHoveredVenue] = useState<Venue | null>(null);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return venues.filter((v) => {
      if (typeFilter !== 'all' && v.type !== typeFilter) return false;
      if (!q) return true;
      return (
        v.name.en.toLowerCase().includes(q) ||
        v.name.ne.toLowerCase().includes(q) ||
        v.city.toLowerCase().includes(q) ||
        (v.location?.toLowerCase().includes(q) ?? false) ||
        (v.chain?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [venues, typeFilter, search]);

  const previewImgFor = (venue: Venue) =>
    venue.type === 'stadium'
      ? '/images/landing/stadium-day-1200.webp'
      : '/images/landing/cinema-hall-1200.webp';

  return (
    <section
      id="venues-table"
      data-surface="cream"
      className="relative w-full bg-[#F3EEE4] text-[#0A0A0B] py-24 sm:py-32 px-4 sm:px-6"
    >
      <div className="max-w-[1200px] mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs uppercase tracking-[0.08em] text-[#0A0A0B]/75 mb-2">
              {language === 'ne' ? 'सबै स्थानहरू' : 'All venues'}
            </p>
            <h2
              className={`font-serif font-normal tracking-[-0.02em] ${
                language === 'ne' ? 'text-4xl sm:text-5xl leading-[1.35]' : 'text-4xl sm:text-6xl leading-none'
              }`}
            >
              {language === 'ne' ? (
                <>
                  रंगशाला र <span className="italic">सिनेमा</span> सूची
                </>
              ) : (
                <>
                  Venues across <span className="italic">Nepal</span>
                </>
              )}
            </h2>
          </div>

          {/* Quiet Segmented Filter + Search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter venues by type"
              className="inline-flex rounded-[8px] border border-black/[0.14] p-0.5 bg-[#EBE4D6]"
            >
              {(
                [
                  { id: 'all', en: 'All', ne: 'सबै' },
                  { id: 'stadium', en: 'Stadiums', ne: 'रंगशाला' },
                  { id: 'cinema', en: 'Cinemas', ne: 'सिनेमा' },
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
                      ? 'bg-[#0A0A0B] text-[#F3EEE4]'
                      : 'text-[#0A0A0B]/80 hover:text-[#0A0A0B]'
                  }`}
                >
                  {language === 'ne' ? tab.ne : tab.en}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={language === 'ne' ? 'स्थान वा सहर खोज्नुहोस्...' : 'Search hall or city...'}
              aria-label={language === 'ne' ? 'स्थान खोज्नुहोस्' : 'Search venues'}
              className="h-9 px-3.5 rounded-[8px] border border-black/[0.18] bg-[#F3EEE4] text-sm text-[#0A0A0B] placeholder:text-[#0A0A0B]/65 focus:outline-none focus:border-[#0A0A0B]"
            />
          </div>
        </div>

        {/* Editorial Table */}
        <div
          className="border-t border-black/[0.14]"
          onMouseMove={(e) => setCursor({ x: e.clientX, y: e.clientY })}
          onMouseLeave={() => setHoveredVenue(null)}
        >
          <div className="hidden sm:grid grid-cols-12 gap-4 py-3 text-[12px] uppercase tracking-[0.06em] text-[#0A0A0B]/75 border-b border-black/[0.12]">
            <div className="col-span-5">{language === 'ne' ? 'स्थान' : 'Venue'}</div>
            <div className="col-span-3">{language === 'ne' ? 'ठेगाना' : 'Location'}</div>
            <div className="col-span-2">{language === 'ne' ? 'प्रकार' : 'Format'}</div>
            <div className="col-span-2 text-right">{language === 'ne' ? 'सुरुवाती मूल्य' : 'From'}</div>
          </div>

          {filtered.map((venue) => {
            const minPrice = Math.min(...venue.sections.map((s) => s.priceNPR));
            const title = language === 'ne' ? venue.name.ne : venue.name.en;
            const kind =
              venue.type === 'stadium'
                ? language === 'ne'
                  ? 'क्रिकेट रंगशाला'
                  : 'Cricket Ground'
                : venue.chain || (language === 'ne' ? 'सिनेमा हल' : 'Cinema');

            return (
              <m.div
                key={venue.id}
                role="button"
                tabIndex={0}
                initial={prefersReduced ? undefined : { opacity: 0, y: 12 }}
                whileInView={prefersReduced ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
                onMouseEnter={() => setHoveredVenue(venue)}
                onClick={() => onSelectVenue(venue.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectVenue(venue.id);
                  }
                }}
                className="group grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-baseline py-5 border-b border-black/[0.10] cursor-pointer transition-transform duration-200 ease-studio hover:sm:translate-x-2"
              >
                <div className="sm:col-span-5 font-serif text-2xl sm:text-[26px] text-[#0A0A0B] group-hover:italic transition-all">
                  {title}
                </div>
                <div className="sm:col-span-3 text-sm text-[#0A0A0B]/80">{venue.location}</div>
                <div className="sm:col-span-2 text-xs uppercase tracking-[0.05em] text-[#0A0A0B]/75">
                  {kind}
                </div>
                <div className="sm:col-span-2 sm:text-right text-sm font-medium text-[#0A0A0B] tabular-nums mt-1 sm:mt-0">
                  {formatPrice(minPrice, language)}
                </div>
              </m.div>
            );
          })}

          {filtered.length === 0 && (
            <p className="py-12 text-center text-sm text-[#0A0A0B]/75">
              {language === 'ne' ? 'कुनै स्थान भेटिएन।' : 'No matching venues found.'}
            </p>
          )}
        </div>
      </div>

      {/* Cursor-following Editorial Image Preview (Desktop) */}
      {!prefersReduced && hoveredVenue && (
        <div
          aria-hidden="true"
          className="hidden lg:block fixed z-40 pointer-events-none w-[220px] h-[132px] rounded-[10px] overflow-hidden border border-black/15 shadow-2xl bg-[#111113]"
          style={{
            left: cursor.x + 20,
            top: cursor.y - 66,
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

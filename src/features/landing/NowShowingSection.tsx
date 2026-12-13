import React, { useRef } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { formatPrice } from '../../lib/money';

interface NowShowingItem {
  id: string;
  venueId: string;
  eventId: string;
  title: string;
  subtitle: string;
  city: string;
  fromNPR: number;
  image: string;
  image1200: string;
}

interface NowShowingSectionProps {
  language: 'en' | 'ne';
  items: NowShowingItem[];
  onSelect: (venueId: string, eventId: string) => void;
}

export const NowShowingSection: React.FC<NowShowingSectionProps> = ({
  language,
  items,
  onSelect,
}) => {
  const railRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const isDragging = useRef(false);
  const startX = useRef(0);
  const scrollLeftStart = useRef(0);
  const movedDist = useRef(0);

  const onMouseDown = (e: React.MouseEvent) => {
    const el = railRef.current;
    if (!el) return;
    isDragging.current = true;
    movedDist.current = 0;
    startX.current = e.pageX - el.offsetLeft;
    scrollLeftStart.current = el.scrollLeft;
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current || !railRef.current) return;
    e.preventDefault();
    const x = e.pageX - railRef.current.offsetLeft;
    const walk = (x - startX.current) * 1.25;
    movedDist.current = Math.abs(x - startX.current);
    railRef.current.scrollLeft = scrollLeftStart.current - walk;
  };

  const onMouseUp = () => {
    isDragging.current = false;
  };

  return (
    <section
      id="now-showing"
      data-surface="cream"
      className="w-full bg-[#F3EEE4] text-[#0A0A0B] py-24 sm:py-32 overflow-hidden"
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 mb-10 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.08em] text-[#0A0A0B]/75 mb-2">
            {language === 'ne' ? 'हालैका कार्यक्रमहरू' : 'Now showing'}
          </p>
          <h2
            className={`font-serif font-normal tracking-[-0.02em] ${
              language === 'ne' ? 'text-4xl sm:text-5xl leading-[1.35]' : 'text-4xl sm:text-6xl leading-none'
            }`}
          >
            {language === 'ne' ? (
              <>
                मैदान र <span className="italic">पर्दा</span>
              </>
            ) : (
              <>
                Grounds &amp; <span className="italic">Screens</span>
              </>
            )}
          </h2>
        </div>

        <p className="hidden sm:block text-xs text-[#0A0A0B]/75">
          {language === 'ne' ? 'तानेर वा स्क्रोल गरेर हेर्नुहोस् →' : 'Drag or scroll horizontally →'}
        </p>
      </div>

      {/* Horizontal Drag / Swipe Carousel of Large 40vw Panels */}
      <div
        ref={railRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        className="flex gap-5 sm:gap-8 overflow-x-auto no-scrollbar snap-x snap-mandatory px-4 sm:px-[max(1.5rem,calc((100vw-1200px)/2))] cursor-grab active:cursor-grabbing"
      >
        {items.map((item, idx) => (
          <m.article
            key={item.id}
            initial={prefersReduced ? undefined : { opacity: 0, y: 16 }}
            whileInView={prefersReduced ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, delay: idx * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
            onClick={() => {
              if (movedDist.current < 8) onSelect(item.venueId, item.eventId);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(item.venueId, item.eventId);
              }
            }}
            className="group shrink-0 w-[82vw] sm:w-[44vw] lg:w-[40vw] max-w-[580px] snap-start cursor-pointer"
          >
            <div className="relative aspect-[16/10] w-full rounded-[14px] overflow-hidden bg-[#111113] mb-4">
              <img
                src={item.image}
                srcSet={`${item.image1200} 1200w, ${item.image} 1920w`}
                sizes="(max-width: 640px) 82vw, 40vw"
                alt={item.title}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="w-full h-full object-cover transition-transform duration-500 ease-studio group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B]/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <span className="absolute bottom-4 right-4 px-3.5 py-1.5 rounded-full bg-[#F5B335] text-[#0A0A0B] text-xs font-medium opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 ease-studio">
                {language === 'ne' ? 'सिट हेर्नुहोस् →' : 'View seats →'}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-4 border-b border-black/[0.12] pb-4">
              <div className="min-w-0">
                <h3
                  className={`font-serif text-2xl sm:text-3xl text-[#0A0A0B] truncate ${
                    language === 'ne' ? 'leading-[1.4]' : ''
                  }`}
                >
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#0A0A0B]/75 mt-0.5 truncate">
                  {item.subtitle} · {item.city}
                </p>
              </div>
              <span className="text-xs sm:text-sm font-medium text-[#0A0A0B] tabular-nums shrink-0">
                {language === 'ne'
                  ? `${formatPrice(item.fromNPR, language)} बाट`
                  : `from ${formatPrice(item.fromNPR, language)}`}
              </span>
            </div>
          </m.article>
        ))}
      </div>
    </section>
  );
};

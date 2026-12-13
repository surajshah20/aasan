import React, { useEffect, useMemo } from 'react';
import { LazyMotion, domAnimation } from 'framer-motion';
import { useT } from '../../i18n/useT';
import { useBookingStore } from '../../store/useBookingStore';
import venuesData from '../../data/venues.json';
import eventsData from '../../data/events.json';
import { Venue } from '../../types';
import { HeroSection } from './HeroSection';
import { StatementSection } from './StatementSection';
import { PinnedJourneySection } from './PinnedJourneySection';
import { NowShowingSection } from './NowShowingSection';
import { HowItWorksSection } from './HowItWorksSection';
import { VenuesTableSection } from './VenuesTableSection';
import { ClosingSection } from './ClosingSection';

export const LandingHero: React.FC = () => {
  const { language } = useT();
  const { selectVenue } = useBookingStore();

  const venues = venuesData as unknown as Venue[];
  const stadiumVenue = venues.find((v) => v.type === 'stadium') || venues[0];

  // Smooth scrolling via Lenis on desktop when reduced-motion is not requested
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || window.innerWidth < 768) return;

    let rafId = 0;
    let lenisInstance: { raf: (t: number) => void; destroy: () => void } | null = null;
    let cancelled = false;

    import('lenis').then(({ default: Lenis }) => {
      if (cancelled) return;
      const lenis = new Lenis({
        duration: 1.05,
        smoothWheel: true,
      });
      lenisInstance = lenis;
      const raf = (time: number) => {
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    });

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      lenisInstance?.destroy();
    };
  }, []);

  const nowShowingItems = useMemo(() => {
    const stadiumEvents = eventsData.filter((e) => e.venueId === stadiumVenue.id);
    const items = [
      ...stadiumEvents.map((ev, idx) => ({
        id: ev.id,
        venueId: stadiumVenue.id,
        eventId: ev.id,
        title: language === 'ne' ? ev.title.ne : ev.title.en,
        subtitle: language === 'ne' ? stadiumVenue.name.ne : stadiumVenue.name.en,
        city: stadiumVenue.city,
        fromNPR: Math.min(...stadiumVenue.sections.map((s) => s.priceNPR)),
        image: idx % 2 === 0 ? '/images/landing/stadium-day.webp' : '/images/landing/stadium-night.webp',
        image1200: idx % 2 === 0 ? '/images/landing/stadium-day-1200.webp' : '/images/landing/stadium-night-1200.webp',
      })),
      {
        id: 'cinema-lalit-maya',
        venueId: 'qfx_civil_audi1',
        eventId: 'event_qfx_movie_1',
        title: language === 'ne' ? 'ललित माया' : 'Lalit Maya',
        subtitle: language === 'ne' ? 'QFX सिभिल मल · अडी १' : 'QFX Civil Mall · Audi 1',
        city: 'Kathmandu',
        fromNPR: 350,
        image: '/images/landing/cinema-hall.webp',
        image1200: '/images/landing/cinema-hall-1200.webp',
      },
      {
        id: 'stadium-eye-level',
        venueId: stadiumVenue.id,
        eventId: stadiumEvents[0]?.id || 'event_tu_cricket_1',
        title: language === 'ne' ? 'ग्रान्ड प्याभिलियन दृश्य' : 'Grand Pavilion Sightline',
        subtitle: language === 'ne' ? 'पङ्क्ति A · सिट १' : 'Row A · Seat 1',
        city: 'Kirtipur',
        fromNPR: 1200,
        image: '/images/landing/seat-view-day.webp',
        image1200: '/images/landing/seat-view-day-1200.webp',
      },
    ];
    return items;
  }, [language, stadiumVenue]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <LazyMotion features={domAnimation}>
      <div className="bg-[#0A0A0B] text-[#EDEDED] select-none">
        <HeroSection
          language={language}
          onPrimaryAction={() => selectVenue(stadiumVenue.id, eventsData[0]?.id)}
          onBrowseCinemas={() => scrollToSection('venues-table')}
        />

        <StatementSection language={language} />

        <PinnedJourneySection language={language} />

        <NowShowingSection
          language={language}
          items={nowShowingItems}
          onSelect={(venueId, eventId) => selectVenue(venueId, eventId)}
        />

        <HowItWorksSection language={language} />

        <VenuesTableSection
          language={language}
          venues={venues}
          onSelectVenue={(venueId) => {
            const ev = eventsData.find((e) => e.venueId === venueId);
            selectVenue(venueId, ev?.id);
          }}
        />

        <ClosingSection
          language={language}
          onAction={() => selectVenue(stadiumVenue.id, eventsData[0]?.id)}
        />
      </div>
    </LazyMotion>
  );
};

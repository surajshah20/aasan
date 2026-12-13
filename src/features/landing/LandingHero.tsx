import React from 'react';
import { LazyMotion, domAnimation } from 'framer-motion';
import { useT } from '../../i18n/useT';
import { useBookingStore } from '../../store/useBookingStore';
import venuesData from '../../data/venues.json';
import eventsData from '../../data/events.json';
import { Venue } from '../../types';
import { HeroSection } from './HeroSection';
import { SightlineSection } from './SightlineSection';
import { VenuesTableSection } from './VenuesTableSection';
import { TicketSection } from './TicketSection';

export const LandingHero: React.FC = () => {
  const { language } = useT();
  const { selectVenue, flyToSeat } = useBookingStore();
  const venues = venuesData as unknown as Venue[];

  return (
    <LazyMotion features={domAnimation}>
      <div className="bg-[#0A0A0B] text-[#F4F3EF] select-none">
        <HeroSection
          language={language}
          onInspectSeat={(seat) => {
            selectVenue(seat.venueId, seat.eventId);
            if (seat.venueId === 'tu_cricket_ground') {
              flyToSeat({
                sectionId: seat.sectionId,
                sectionName: seat.labelEn.split('·')[0].trim(),
                row: seat.row,
                number: seat.number,
                priceNPR: 1200,
                tier: 'VIP',
                cameraPosition: [0, 3.2, 78],
                cameraTarget: [0, 0.2, 0],
              });
            }
          }}
        />

        <SightlineSection language={language} />

        <VenuesTableSection
          language={language}
          venues={venues}
          onSelectVenue={(venueId) => {
            const ev = eventsData.find((e) => e.venueId === venueId);
            selectVenue(venueId, ev?.id);
          }}
        />

        <TicketSection
          language={language}
          onBookSample={() => selectVenue('tu_cricket_ground', 'event_tu_cricket_1')}
        />
      </div>
    </LazyMotion>
  );
};

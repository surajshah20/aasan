import React, { useState, useMemo } from 'react';
import { useT } from '../../i18n/useT';
import { useBookingStore } from '../../store/useBookingStore';
import venuesData from '../../data/venues.json';
import eventsData from '../../data/events.json';
import { Venue } from '../../types';
import { HeroStadiumBackground } from './HeroStadiumBackground';
import { Button, Input, Tabs, Row } from '../../ui';

export const LandingHero: React.FC = () => {
  const { language } = useT();
  const { selectVenue } = useBookingStore();

  const [chainFilter, setChainFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const venues = venuesData as unknown as Venue[];
  const stadiumVenue = venues.find((v) => v.type === 'stadium') || venues[0];
  const cinemaVenues = useMemo(() => venues.filter((v) => v.type === 'cinema'), [venues]);
  const stadiumEvents = eventsData.filter((e) => e.venueId === stadiumVenue.id);

  const chainOptions = useMemo(() => {
    const unique = Array.from(new Set(cinemaVenues.map((c) => c.chain).filter(Boolean))) as string[];
    return [
      { value: 'all', label: language === 'ne' ? 'सबै' : 'All' },
      ...unique.map((c) => ({
        value: c,
        label: c.replace(/\s*Cinemas?/i, '').trim(),
      })),
    ];
  }, [cinemaVenues, language]);

  const filteredCinemas = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return cinemaVenues.filter((venue) => {
      const matchesChain = chainFilter === 'all' || venue.chain === chainFilter;
      if (!q) return matchesChain;
      const matchesQuery =
        venue.name.en.toLowerCase().includes(q) ||
        venue.name.ne.toLowerCase().includes(q) ||
        (venue.chain?.toLowerCase().includes(q) ?? false) ||
        (venue.location?.toLowerCase().includes(q) ?? false);
      return matchesChain && matchesQuery;
    });
  }, [cinemaVenues, chainFilter, searchQuery]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="bg-[#0A0A0B] text-[#EDEDED] select-none">
      {/* 1. HERO */}
      <section className="relative w-full h-[calc(100vh-0px)] min-h-[600px] max-h-[920px] flex flex-col justify-center overflow-hidden pt-14">
        <HeroStadiumBackground />

        <div className="relative z-10 w-full max-w-[1200px] mx-auto px-4 sm:px-6 my-auto">
          <div className="max-w-[540px]">
            <h1 className="text-[36px] sm:text-[56px] font-semibold tracking-[-0.02em] text-[#EDEDED] leading-[1.08] mb-5">
              {language === 'ne'
                ? 'सिट छान्नुअघि प्रत्यक्ष दृश्य हेर्नुहोस्।'
                : 'See your seat before you book.'}
            </h1>

            <p className="text-base sm:text-[18px] text-[#9A9AA2] font-normal leading-relaxed mb-8 max-w-[440px]">
              {language === 'ne'
                ? 'रंगशालाको मैदान वा सिनेमाको पर्दा आफ्नै सिटको आँखाबाट ३D मा हेर्नुहोस्।'
                : 'Preview the pitch or cinema screen from your exact seat in 3D before paying.'}
            </p>

            <div className="flex flex-wrap items-center gap-5">
              <Button
                variant="accent"
                size="lg"
                onClick={() => scrollToSection('stadium-section')}
              >
                {language === 'ne' ? 'खेल रोज्नुहोस्' : 'Choose a match'}
              </Button>

              <button
                type="button"
                onClick={() => scrollToSection('cinemas-table')}
                className="text-sm font-medium text-[#EDEDED] hover:text-[#F5B335] transition-colors duration-150 cursor-pointer"
              >
                {language === 'ne' ? 'सिनेमा हल हेर्नुहोस् →' : 'Browse cinemas →'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PRODUCT SHOT: 3D CINEMA VIEW */}
      <section className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div
          onClick={() => selectVenue('qfx_civil_audi1', 'event_qfx_movie_1')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              selectVenue('qfx_civil_audi1', 'event_qfx_movie_1');
            }
          }}
          className="group relative w-full aspect-[16/9] sm:aspect-[21/9] rounded-[14px] border border-white/[0.08] overflow-hidden bg-[#111113] cursor-pointer"
        >
          <img
            src="/landing/cinema-card-bg.webp"
            alt={language === 'ne' ? '३D सिनेमा सिट दृश्य' : '3D Cinema auditorium seat preview'}
            className="w-full h-full object-cover transition-transform duration-300 ease-studio group-hover:scale-[1.015]"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B]/90 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-[#9A9AA2] mb-1">
                {language === 'ne' ? 'रोयल रिक्लाइनर · पङ्क्ति K · सिट ७' : 'Royal Recliner · Row K · Seat 7'}
              </p>
              <p className="text-base sm:text-xl font-medium text-[#EDEDED]">
                {language === 'ne' ? 'ललित माया — ३D हल दृश्य खोल्नुहोस्' : 'Lalit Maya — Enter 3D Auditorium'}
              </p>
            </div>
            <span className="text-xs sm:text-sm text-[#F5B335] font-medium shrink-0">
              {language === 'ne' ? 'हेर्नुहोस् →' : 'Preview →'}
            </span>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS (3 numbered steps, no icons) */}
      <section id="how-it-works" className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-20 sm:py-28 border-t border-white/[0.08]">
        <div className="mb-12">
          <h2 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-[#EDEDED]">
            {language === 'ne' ? 'कसरी काम गर्छ' : 'How it works'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 sm:gap-12">
          <div>
            <p className="text-xs font-mono text-[#9A9AA2] tabular-nums mb-3">01</p>
            <h3 className="text-base font-medium text-[#EDEDED] mb-2">
              {language === 'ne' ? 'खेल वा हल रोज्नुहोस्' : 'Pick a venue'}
            </h3>
            <p className="text-[14px] sm:text-[15px] text-[#9A9AA2] leading-relaxed">
              {language === 'ne'
                ? 'टि.यु. क्रिकेट मैदानका स्ट्यान्ड वा काठमाडौं उपत्यकाका सिनेमा हलहरू छान्नुहोस्।'
                : 'Choose an upcoming match at TU Cricket Ground or a screening across Kathmandu Valley.'}
            </p>
          </div>

          <div>
            <p className="text-xs font-mono text-[#9A9AA2] tabular-nums mb-3">02</p>
            <h3 className="text-base font-medium text-[#EDEDED] mb-2">
              {language === 'ne' ? 'सिटको दृश्य जाँच्नुहोस्' : 'Sit in the seat'}
            </h3>
            <p className="text-[14px] sm:text-[15px] text-[#9A9AA2] leading-relaxed">
              {language === 'ne'
                ? 'कुनै पनि सिटमा क्लिक गरी त्यहाँबाट देखिने मैदान वा पर्दाको कोण ३D मा हेर्नुहोस्।'
                : 'Click any seat to fly to eye level and inspect the exact sightline before committing.'}
            </p>
          </div>

          <div>
            <p className="text-xs font-mono text-[#9A9AA2] tabular-nums mb-3">03</p>
            <h3 className="text-base font-medium text-[#EDEDED] mb-2">
              {language === 'ne' ? 'तुरुन्त पास प्राप्त गर्नुहोस्' : 'Get your pass'}
            </h3>
            <p className="text-[14px] sm:text-[15px] text-[#9A9AA2] leading-relaxed">
              {language === 'ne'
                ? 'eSewa, Khalti, Fonepay वा IME Pay मार्फत डेमो भुक्तानी पूरा गरी QR टिकट डाउनलोड गर्नुहोस्।'
                : 'Complete the mock wallet flow and download your QR pass as PDF or image.'}
            </p>
          </div>
        </div>
      </section>

      {/* 4. UPCOMING MATCHES (TU Cricket Ground) */}
      <section id="stadium-section" className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-20 sm:py-24 border-t border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-[#EDEDED] mb-1">
              {stadiumVenue.name[language]}
            </h2>
            <p className="text-[14px] sm:text-[15px] text-[#9A9AA2]">
              Kirtipur, Kathmandu · {language === 'ne' ? 'आगामी खेलहरू' : 'Upcoming matches'}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => selectVenue(stadiumVenue.id, stadiumEvents[0]?.id)}
          >
            {language === 'ne' ? '३D मैदान खोल्नुहोस्' : 'Open 3D stadium'}
          </Button>
        </div>

        <div className="border-t border-white/[0.08]">
          {stadiumEvents.map((evt) => (
            <Row
              key={evt.id}
              interactive
              role="button"
              tabIndex={0}
              onClick={() => selectVenue(stadiumVenue.id, evt.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectVenue(stadiumVenue.id, evt.id);
                }
              }}
              className="py-4 px-2 sm:px-3"
            >
              <div className="min-w-0">
                <p className="text-sm sm:text-[15px] font-medium text-[#EDEDED] truncate">
                  {evt.title[language]}
                </p>
                <p className="text-xs text-[#9A9AA2] mt-0.5 tabular-nums">
                  {evt.dateISO} · {evt.time}
                </p>
              </div>
              <div className="flex items-center gap-6 shrink-0">
                <span className="text-[14px] sm:text-[15px] text-[#EDEDED] tabular-nums">
                  {language === 'ne' ? 'रू ४५० बाट' : 'from NPR 450'}
                </span>
                <span className="hidden sm:inline text-sm text-[#9A9AA2]">
                  {language === 'ne' ? 'उपलब्ध' : 'Available'}
                </span>
              </div>
            </Row>
          ))}
        </div>
      </section>

      {/* 5. CINEMAS TABLE */}
      <section id="cinemas-table" className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-20 sm:py-28 border-t border-white/[0.08]">
        <div className="mb-8">
          <h2 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.02em] text-[#EDEDED] mb-1">
            {language === 'ne' ? 'सिनेमा हलहरू' : 'Cinemas & Screens'}
          </h2>
          <p className="text-[14px] sm:text-[15px] text-[#9A9AA2]">
            {language === 'ne'
              ? 'पङ्क्तिमा क्लिक गरी ३D हल दृश्य हेर्नुहोस्।'
              : 'Select any hall to inspect seat sightlines in 3D.'}
          </p>
        </div>

        {/* Quiet segmented control + larger search input */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <Tabs options={chainOptions} value={chainFilter} onChange={setChainFilter} />

          <div className="w-full md:w-72">
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'ne' ? 'हल वा स्थान खोज्नुहोस्...' : 'Search cinema, hall, or city...'
              }
              aria-label={language === 'ne' ? 'सिनेमा खोज्नुहोस्' : 'Search cinemas'}
            />
          </div>
        </div>

        {/* Minimal table (Desktop) & Clean rows (Mobile) */}
        <div className="border-t border-white/[0.08]">
          {/* Desktop Table */}
          <table className="hidden sm:table w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[12px] uppercase tracking-[0.04em] text-[#9A9AA2] font-normal">
                <th className="py-3 px-3 font-normal">{language === 'ne' ? 'हल / चेन' : 'Hall'}</th>
                <th className="py-3 px-3 font-normal">{language === 'ne' ? 'स्थान' : 'City'}</th>
                <th className="py-3 px-3 font-normal">{language === 'ne' ? 'स्थिति' : 'Availability'}</th>
                <th className="py-3 px-3 font-normal text-right">
                  {language === 'ne' ? 'न्यूनतम मूल्य' : 'From'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08]">
              {filteredCinemas.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[14px] sm:text-[15px] text-[#9A9AA2]">
                    {language === 'ne' ? 'कुनै हल भेटिएन।' : 'No cinemas match your search.'}
                  </td>
                </tr>
              ) : (
                filteredCinemas.map((cinema) => {
                  const minPrice = Math.min(...cinema.sections.map((s) => s.priceNPR));
                  const matchedEvent =
                    eventsData.find((e) => e.venueId === cinema.id) || eventsData[0];

                  return (
                    <tr
                      key={cinema.id}
                      onClick={() => selectVenue(cinema.id, matchedEvent.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectVenue(cinema.id, matchedEvent.id);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      className="h-14 text-[14px] sm:text-[15px] text-[#EDEDED] hover:bg-[#17171A] transition-colors duration-150 ease-studio cursor-pointer"
                    >
                      <td className="px-3 font-medium">
                        {cinema.name[language]}
                      </td>
                      <td className="px-3 text-[#9A9AA2]">
                        {cinema.location}
                      </td>
                      <td className="px-3 text-[#9A9AA2] text-[14px]">
                        {language === 'ne' ? 'उपलब्ध' : 'Available'}
                      </td>
                      <td className="px-3 text-right text-[#EDEDED] tabular-nums">
                        NPR {minPrice}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Mobile Clean Rows (< sm) */}
          <div className="sm:hidden divide-y divide-white/[0.08]">
            {filteredCinemas.length === 0 ? (
              <div className="py-10 text-center text-[14px] text-[#9A9AA2]">
                {language === 'ne' ? 'कुनै हल भेटिएन।' : 'No cinemas match your search.'}
              </div>
            ) : (
              filteredCinemas.map((cinema) => {
                const minPrice = Math.min(...cinema.sections.map((s) => s.priceNPR));
                const matchedEvent =
                  eventsData.find((e) => e.venueId === cinema.id) || eventsData[0];

                return (
                  <div
                    key={cinema.id}
                    onClick={() => selectVenue(cinema.id, matchedEvent.id)}
                    role="button"
                    tabIndex={0}
                    className="py-3.5 px-1 flex items-center justify-between gap-3 active:bg-[#17171A] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[#EDEDED] truncate">
                        {cinema.name[language]}
                      </p>
                      <p className="text-xs text-[#9A9AA2] truncate mt-0.5">
                        {cinema.location}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[14px] text-[#EDEDED] tabular-nums">NPR {minPrice}</p>
                      <p className="text-xs text-[#9A9AA2]">
                        {language === 'ne' ? 'उपलब्ध' : 'Available'}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

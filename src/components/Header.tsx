import React, { useState, useMemo, useEffect } from 'react';
import { useT } from '../i18n/useT';
import { useBookingStore } from '../store/useBookingStore';
import venuesData from '../data/venues.json';
import eventsData from '../data/events.json';
import { Venue, EventItem } from '../types';
import { Menu, X } from 'lucide-react';
import { cn } from '../ui';

export const Header: React.FC = () => {
  const { t, language, setLanguage } = useT();
  const {
    currentView,
    setView,
    isLiteMode,
    autoLiteFallback,
    setLiteMode,
    qualityTier,
    setQualityTier,
    selectedVenueId,
    selectedEventId,
    selectedShowtime,
    bookingResult,
  } = useBookingStore();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [overPaper, setOverPaper] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 16);
      const sightlines = document.getElementById('sightlines');
      if (sightlines) {
        const rect = sightlines.getBoundingClientRect();
        setOverPaper(rect.top <= 28 && rect.bottom >= 28);
      } else {
        setOverPaper(false);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [currentView]);

  const venues = venuesData as unknown as Venue[];
  const events = eventsData as unknown as EventItem[];

  const activeVenueId =
    currentView === 'ticket' && bookingResult?.venueId
      ? bookingResult.venueId
      : selectedVenueId || bookingResult?.venueId || 'tu_cricket_ground';
  const activeEventId =
    currentView === 'ticket' && bookingResult?.eventId
      ? bookingResult.eventId
      : selectedEventId ||
        bookingResult?.eventId ||
        (activeVenueId === 'tu_cricket_ground' ? 'event_tu_cricket_1' : 'event_qfx_movie_1');

  const currentVenue = venues.find((v) => v.id === activeVenueId) || venues[0];
  const currentEvent =
    events.find((e) => e.id === activeEventId) ||
    events.find((e) => e.venueId === currentVenue.id) ||
    events[0];

  const isCinema = currentVenue.type === 'cinema';

  const contextSummary = useMemo(() => {
    const title = isCinema
      ? (language === 'ne' ? currentEvent.title?.ne || currentEvent.title?.en : currentEvent.title?.en) || 'Lalit Maya'
      : (language === 'ne' ? currentEvent.title?.ne || currentEvent.title?.en : currentEvent.title?.en) || 'Nepal vs Netherlands';

    const shortTitle = isCinema
      ? title.split('(')[0].trim()
      : title.split(':')[0].trim();

    let venueStr = '';
    if (isCinema) {
      const chain = currentVenue.chain || 'QFX';
      const rawName = currentVenue.name?.[language] || currentVenue.name?.en || 'Civil Mall, Audi 1';
      venueStr = rawName.toLowerCase().startsWith(chain.toLowerCase())
        ? rawName
        : `${chain} ${rawName}`;
    } else {
      venueStr = currentVenue.name?.[language] || currentVenue.name?.en || 'TU Cricket Ground';
    }

    const dateISO = currentEvent.dateISO || '2026-11-28';
    let dateStr = '';
    if (isCinema && dateISO === '2026-11-25') {
      dateStr = language === 'ne' ? 'आज' : 'Today';
    } else {
      try {
        const [y, m, d] = dateISO.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        dateStr = `${d} ${months[dateObj.getMonth()] || 'Nov'}`;
      } catch {
        dateStr = dateISO;
      }
    }

    let timeStr = (selectedShowtime || currentEvent.time || '1:15 PM').trim();
    if (timeStr.startsWith('0')) timeStr = timeStr.substring(1);

    return `${shortTitle} · ${venueStr} · ${dateStr} ${timeStr}`;
  }, [currentVenue, currentEvent, selectedShowtime, isCinema, language]);

  const scrollToSection = (id: string) => {
    setMobileNavOpen(false);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isLanding = currentView === 'landing';
  const useInk = isLanding && overPaper;

  return (
    <header
      className={cn(
        'z-50 w-full h-14 px-4 sm:px-6 transition-colors duration-200 ease-studio select-none',
        isLanding ? 'fixed top-0 left-0 right-0' : 'sticky top-0',
        isLanding && !scrolled
          ? 'bg-transparent border-b border-transparent'
          : useInk
            ? 'bg-[#EFEBE3]/92 backdrop-blur-md border-b border-[#15151A]/[0.10]'
            : 'bg-[#0A0A0B]/92 backdrop-blur-md border-b border-white/[0.08]'
      )}
    >
      <div className="h-full max-w-[1200px] mx-auto flex items-center justify-between gap-4">
        {/* Left: Wordmark (on landing) OR small left-aligned context text (on inner screens) */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (!isLanding) setView('landing');
              else window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 shrink-0 cursor-pointer group"
          >
            <span className="w-6 h-6 flex items-center justify-center shrink-0">
              <img src="/brand/symbol.svg" alt="Aasan" className="w-5 h-5 object-contain" />
            </span>
            <span
              className={cn(
                'font-medium text-sm tracking-tight transition-colors duration-200',
                useInk ? 'text-[#15151A]' : 'text-[#F4F3EF]'
              )}
            >
              {t('app_name')}
            </span>
          </button>

          {!isLanding && (
            <p className="hidden sm:block text-xs sm:text-sm text-[#9A9AA2] truncate min-w-0 font-normal">
              {contextSummary}
            </p>
          )}
        </div>

        {/* Center Nav Links on Landing (Desktop) */}
        {isLanding && (
          <nav
            className={cn(
              'hidden md:flex items-center gap-7 text-[14px] transition-colors duration-200',
              useInk ? 'text-[#15151A]/85' : 'text-[#F4F3EF]/90'
            )}
          >
            <button
              type="button"
              onClick={() => scrollToSection('sightlines')}
              className={cn(
                'transition-colors duration-150 cursor-pointer',
                useInk ? 'hover:text-[#15151A]' : 'hover:text-white'
              )}
            >
              {language === 'ne' ? 'दृष्टि-रेखा' : 'Sightlines'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('venues-table')}
              className={cn(
                'transition-colors duration-150 cursor-pointer',
                useInk ? 'hover:text-[#15151A]' : 'hover:text-white'
              )}
            >
              {language === 'ne' ? 'स्थानहरू' : 'Venues'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('ticket-preview')}
              className={cn(
                'transition-colors duration-150 cursor-pointer',
                useInk ? 'hover:text-[#15151A]' : 'hover:text-white'
              )}
            >
              {language === 'ne' ? 'पास' : 'Ticket'}
            </button>
          </nav>
        )}

        {/* Right: 3D | 2D (venue screen only) + EN | नेपाली language toggle */}
        <div className="flex items-center gap-4 shrink-0">
          {currentView === 'venue' && isLiteMode && autoLiteFallback && (
            <button
              type="button"
              onClick={() => setLiteMode(false)}
              className="px-2.5 py-1 rounded-full bg-[#F5B335]/15 border border-[#F5B335]/40 text-[#F5B335] text-[11px] font-medium hover:bg-[#F5B335]/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              {language === 'ne' ? '३D दृश्य हेर्नुहोस्' : 'Try 3D view'}
            </button>
          )}

          {currentView === 'venue' && (
            <div className="flex items-center gap-2 text-xs" role="group" aria-label="Render quality">
              <button
                type="button"
                onClick={() => {
                  setLiteMode(false);
                  setQualityTier('high');
                }}
                className={cn(
                  'transition-opacity duration-150 cursor-pointer text-[#F4F3EF]',
                  !isLiteMode && qualityTier === 'high' ? 'opacity-100 font-medium' : 'opacity-50 hover:opacity-80'
                )}
              >
                High
              </button>
              <span className="text-white/[0.18] select-none">|</span>
              <button
                type="button"
                onClick={() => {
                  setLiteMode(false);
                  setQualityTier('medium');
                }}
                className={cn(
                  'transition-opacity duration-150 cursor-pointer text-[#F4F3EF]',
                  !isLiteMode && qualityTier === 'medium' ? 'opacity-100 font-medium' : 'opacity-50 hover:opacity-80'
                )}
              >
                Med
              </button>
              <span className="text-white/[0.18] select-none">|</span>
              <button
                type="button"
                onClick={() => setLiteMode(true)}
                className={cn(
                  'transition-opacity duration-150 cursor-pointer text-[#F4F3EF]',
                  isLiteMode ? 'opacity-100 font-medium' : 'opacity-50 hover:opacity-80'
                )}
              >
                2D
              </button>
            </div>
          )}

          {currentView === 'venue' && (
            <span className="h-3.5 w-px bg-white/[0.12]" aria-hidden="true" />
          )}

          <div className="flex items-center gap-2 text-xs" role="group" aria-label="Language">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={cn(
                'transition-opacity duration-150 cursor-pointer',
                useInk ? 'text-[#15151A]' : 'text-[#F4F3EF]',
                language === 'en' ? 'opacity-100 font-medium' : 'opacity-50 hover:opacity-80'
              )}
            >
              EN
            </button>
            <span className={cn('select-none', useInk ? 'text-[#15151A]/25' : 'text-white/[0.18]')}>|</span>
            <button
              type="button"
              onClick={() => setLanguage('ne')}
              className={cn(
                'transition-opacity duration-150 cursor-pointer',
                useInk ? 'text-[#15151A]' : 'text-[#F4F3EF]',
                language === 'ne' ? 'opacity-100 font-medium' : 'opacity-50 hover:opacity-80'
              )}
            >
              नेपाली
            </button>
          </div>

          {isLanding && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              className={cn(
                'md:hidden p-1.5 -mr-1.5 rounded-[8px] transition-colors',
                useInk ? 'text-[#15151A]/80 hover:text-[#15151A]' : 'text-[#8F9096] hover:text-[#F4F3EF]'
              )}
              aria-label="Toggle navigation menu"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Navigation Drawer on Landing */}
      {isLanding && mobileNavOpen && (
        <div className="md:hidden fixed top-14 left-0 right-0 bg-[#0A0A0B]/95 backdrop-blur-md border-b border-white/[0.08] px-4 py-4 space-y-2 z-50 animate-fadeIn">
          <button
            type="button"
            onClick={() => scrollToSection('sightlines')}
            className="block w-full text-left py-2 text-sm text-[#8F9096] hover:text-[#F4F3EF] transition-colors"
          >
            {language === 'ne' ? 'दृष्टि-रेखा' : 'Sightlines'}
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('venues-table')}
            className="block w-full text-left py-2 text-sm text-[#8F9096] hover:text-[#F4F3EF] transition-colors"
          >
            {language === 'ne' ? 'स्थानहरू' : 'Venues'}
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('ticket-preview')}
            className="block w-full text-left py-2 text-sm text-[#8F9096] hover:text-[#F4F3EF] transition-colors"
          >
            {language === 'ne' ? 'पास' : 'Ticket'}
          </button>
        </div>
      )}
    </header>
  );
};

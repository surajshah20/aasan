import React, { useState, useMemo, useEffect } from 'react';
import { useT } from '../i18n/useT';
import { useBookingStore } from '../store/useBookingStore';
import venuesData from '../data/venues.json';
import eventsData from '../data/events.json';
import { Venue, EventItem } from '../types';
import { ArrowLeft, Menu, X } from 'lucide-react';
import { cn } from '../ui';

export const Header: React.FC = () => {
  const { t, language, setLanguage } = useT();
  const {
    currentView,
    setView,
    isLiteMode,
    setLiteMode,
    selectedVenueId,
    selectedEventId,
    selectedShowtime,
    bookingResult,
  } = useBookingStore();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
      : title.split(/[—–-]/)[0].trim();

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

  return (
    <header
      className={cn(
        'z-50 w-full h-14 px-4 sm:px-6 transition-colors duration-200 ease-studio select-none',
        isLanding ? 'fixed top-0 left-0 right-0' : 'sticky top-0',
        isLanding && !scrolled
          ? 'bg-transparent border-b border-transparent'
          : 'bg-[#0A0A0B]/90 backdrop-blur-md border-b border-white/[0.08]'
      )}
    >
      <div className="h-full max-w-[1200px] mx-auto flex items-center justify-between gap-4">
        {/* Left: Wordmark (on landing) OR small left-aligned context text (on inner screens) */}
        <div className="flex items-center gap-3 min-w-0">
          {!isLanding && (
            <button
              type="button"
              onClick={() => setView('landing')}
              className="p-1.5 -ml-1.5 rounded-[8px] text-[#8A8A90] hover:text-[#EDEDED] hover:bg-white/[0.05] transition-colors duration-150 shrink-0 cursor-pointer"
              title={t('back_to_home')}
              aria-label={t('back_to_home')}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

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
            <span className="font-medium text-sm tracking-tight text-[#EDEDED]">
              {t('app_name')}
            </span>
          </button>

          {!isLanding && (
            <p className="hidden sm:block text-xs sm:text-sm text-[#8A8A90] truncate min-w-0 font-normal">
              {contextSummary}
            </p>
          )}
        </div>

        {/* Center/Left-aligned Nav Links on Landing (Desktop) */}
        {isLanding && (
          <nav className="hidden md:flex items-center gap-7 text-sm text-[#8A8A90]">
            <button
              type="button"
              onClick={() => scrollToSection('stadium-section')}
              className="hover:text-[#EDEDED] transition-colors duration-150 cursor-pointer"
            >
              {language === 'ne' ? 'खेलहरू' : 'Matches'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('cinemas-table')}
              className="hover:text-[#EDEDED] transition-colors duration-150 cursor-pointer"
            >
              {language === 'ne' ? 'सिनेमा हलहरू' : 'Cinemas'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-[#EDEDED] transition-colors duration-150 cursor-pointer"
            >
              {language === 'ne' ? 'कसरी काम गर्छ' : 'How it works'}
            </button>
          </nav>
        )}

        {/* Right: Quiet 3D | 2D toggle + EN | नेपाली text toggle */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {(currentView === 'venue' || isLanding) && (
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setLiteMode(false)}
                className={cn(
                  'transition-colors duration-150 cursor-pointer',
                  !isLiteMode ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90] hover:text-[#EDEDED]'
                )}
              >
                3D
              </button>
              <span className="text-white/[0.14] select-none">|</span>
              <button
                type="button"
                onClick={() => setLiteMode(true)}
                className={cn(
                  'transition-colors duration-150 cursor-pointer',
                  isLiteMode ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90] hover:text-[#EDEDED]'
                )}
              >
                2D
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={cn(
                'transition-colors duration-150 cursor-pointer',
                language === 'en' ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90] hover:text-[#EDEDED]'
              )}
            >
              EN
            </button>
            <span className="text-white/[0.14] select-none">|</span>
            <button
              type="button"
              onClick={() => setLanguage('ne')}
              className={cn(
                'transition-colors duration-150 cursor-pointer',
                language === 'ne' ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90] hover:text-[#EDEDED]'
              )}
            >
              नेपाली
            </button>
          </div>

          {isLanding && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              className="md:hidden p-1.5 -mr-1.5 rounded-[8px] text-[#8A8A90] hover:text-[#EDEDED] transition-colors"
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
            onClick={() => scrollToSection('stadium-section')}
            className="block w-full text-left py-2 text-sm text-[#8A8A90] hover:text-[#EDEDED] transition-colors"
          >
            {language === 'ne' ? 'खेलहरू' : 'Matches'}
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('cinemas-table')}
            className="block w-full text-left py-2 text-sm text-[#8A8A90] hover:text-[#EDEDED] transition-colors"
          >
            {language === 'ne' ? 'सिनेमा हलहरू' : 'Cinemas'}
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('how-it-works')}
            className="block w-full text-left py-2 text-sm text-[#8A8A90] hover:text-[#EDEDED] transition-colors"
          >
            {language === 'ne' ? 'कसरी काम गर्छ' : 'How it works'}
          </button>
        </div>
      )}
    </header>
  );
};

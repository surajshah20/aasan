import React, { Suspense, lazy, useState, useEffect } from 'react';
import { useBookingStore, getSeatId } from '../../store/useBookingStore';
import { useT } from '../../i18n/useT';
import venuesData from '../../data/venues.json';
import { VenueMap2D } from './VenueMap2D';
import { SeatPicker } from '../seats/SeatPicker';
import { SeatViewBar } from './SeatViewBar';
import { formatPrice } from '../../lib/money';
import { Venue, EventItem } from '../../types';
import eventsData from '../../data/events.json';
import { ArrowLeft, X } from 'lucide-react';
import { Branded3DLoader, WebGLContextLostFallback, NotFoundState, OfflineBanner } from './VenueStatusFallback';
import { Button, Panel, Pill, Row } from '../../ui';
import { getGPUTier } from 'detect-gpu';

const CinemaMap3D = lazy(() => import('./CinemaMap3D').then((m) => ({ default: m.CinemaMap3D })));
const StadiumMap3D = lazy(() => import('./StadiumMap3D').then((m) => ({ default: m.StadiumMap3D })));

export const VenueOverview: React.FC = () => {
  const { t, language } = useT();
  const {
    selectedVenueId,
    selectedEventId,
    selectedShowtime,
    setShowtime,
    activeSectionId,
    activeSeat,
    cameraMode,
    isLiteMode,
    setLiteMode,
    setAutoLiteFallback,
    setQualityTier,
    selectSection,
    backToOverview,
    setView,
    selectedSeats,
    toggleSeat,
  } = useBookingStore();

  const [hintVisible, setHintVisible] = useState(true);
  const [showAutoSuggest2D, setShowAutoSuggest2D] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  const venues = venuesData as unknown as Venue[];
  const currentVenue = venues.find((v) => v.id === selectedVenueId);

  const events = eventsData as unknown as EventItem[];
  const activeEvent =
    events.find((e) => e.id === selectedEventId) ||
    (currentVenue ? events.find((e) => e.venueId === currentVenue.id) : null) ||
    events[0];

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };

    window.addEventListener('webglcontextlost', handleContextLost);
    window.addEventListener('webglcontextrestored', handleContextRestored);
    return () => {
      window.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, []);

  useEffect(() => {
    setHintVisible(true);
    const timer = setTimeout(() => setHintVisible(false), 4000);
    return () => clearTimeout(timer);
  }, [cameraMode]);

  useEffect(() => {
    if (isLiteMode) {
      setShowAutoSuggest2D(false);
      return;
    }
    const isDismissed = sessionStorage.getItem('aasan_dismiss_2d_banner') === 'true';
    if (isDismissed) return;

    let shouldSuggest = false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('suggest2d') === 'true') shouldSuggest = true;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      shouldSuggest = true;
    }
    const nav = navigator as any;
    if (nav.connection && (nav.connection.saveData === true || ['slow-2g', '2g'].includes(nav.connection.effectiveType))) {
      shouldSuggest = true;
    }
    if (nav.deviceMemory && nav.deviceMemory <= 4) shouldSuggest = true;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) shouldSuggest = true;
    } catch {
      shouldSuggest = true;
    }

    if (shouldSuggest) setShowAutoSuggest2D(true);
  }, [isLiteMode]);

  // Automatic 1s GPU FPS probe on venue 3D mount: drop to Lite mode if < 30fps or weak hardware
  useEffect(() => {
    if (isLiteMode || typeof window === 'undefined') return;
    if (sessionStorage.getItem('aasan_gpu_probed') === 'true') return;

    const nav = navigator as any;
    const isVeryWeakHardware =
      (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) ||
      (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2);

    if (isVeryWeakHardware) {
      sessionStorage.setItem('aasan_gpu_probed', 'true');
      setLiteMode(true);
      setAutoLiteFallback(true);
      return;
    }

    let cancelled = false;
    let rafId = 0;

    // 1. Auto-detect GPU tier via detect-gpu
    getGPUTier()
      .then((gpu) => {
        if (cancelled) return;
        if (gpu.tier === 0 || gpu.type === 'BENCHMARK' && gpu.fps && gpu.fps < 20) {
          sessionStorage.setItem('aasan_gpu_probed', 'true');
          setLiteMode(true);
          setAutoLiteFallback(true);
        } else if (gpu.tier === 1) {
          setQualityTier('medium');
        } else {
          setQualityTier('high');
        }
      })
      .catch(() => {
        // Fallback to FPS probe below
      });

    // 2. 1s FPS safety probe
    const delayTimer = setTimeout(() => {
      if (cancelled) return;
      let frames = 0;
      const start = performance.now();

      const tick = () => {
        if (cancelled) return;
        frames++;
        const elapsed = performance.now() - start;
        if (elapsed >= 1000) {
          sessionStorage.setItem('aasan_gpu_probed', 'true');
          const fps = (frames / elapsed) * 1000;
          if (fps < 30) {
            setLiteMode(true);
            setAutoLiteFallback(true);
          }
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(delayTimer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isLiteMode, setLiteMode, setAutoLiteFallback, setQualityTier]);

  if (!currentVenue) {
    return (
      <div className="w-full h-full">
        <NotFoundState onBackToVenues={() => setView('landing')} />
      </div>
    );
  }

  const activeSection = currentVenue.sections.find((s) => s.id === activeSectionId);
  const isInSeatView = !!activeSeat;
  const totalNPR = selectedSeats.reduce((sum, s) => sum + s.priceNPR, 0);

  const handleDismissBanner = () => {
    setShowAutoSuggest2D(false);
    sessionStorage.setItem('aasan_dismiss_2d_banner', 'true');
  };

  const handleAccept2D = () => {
    setShowAutoSuggest2D(false);
    sessionStorage.setItem('aasan_dismiss_2d_banner', 'true');
    setLiteMode(true);
  };

  return (
    <div
      className="relative w-full h-full bg-[#0A0A0B] overflow-hidden select-none"
      onPointerDown={() => setHintVisible(false)}
    >
      {/* Low-power / Reduced-motion 2D suggestion */}
      {showAutoSuggest2D && !isLiteMode && (
        <div
          role="region"
          aria-label="Display mode suggestion"
          className="absolute top-14 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-lg animate-fadeIn"
        >
          <Panel raised className="flex items-center justify-between gap-3 px-4 py-2.5">
            <p className="text-xs text-[#EDEDED] leading-snug">
              {language === 'ne'
                ? '२D पहुँचयोग्य दृश्य प्रयोग गर्न चाहनुहुन्छ?'
                : 'Reduced motion or low power detected. Switch to 2D accessible view?'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="accent" size="sm" onClick={handleAccept2D}>
                {language === 'ne' ? '२D दृश्य' : 'Use 2D'}
              </Button>
              <button
                type="button"
                onClick={handleDismissBanner}
                className="p-1 text-[#8A8A90] hover:text-[#EDEDED] transition-colors cursor-pointer"
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </Panel>
        </div>
      )}

      {/* Top-left Quiet Back Link */}
      <div className="absolute top-3.5 left-3 sm:left-4 z-30">
        <button
          type="button"
          onClick={isInSeatView ? backToOverview : () => setView('landing')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111113]/90 border border-white/[0.08] text-xs text-[#EDEDED] hover:bg-[#17171A] backdrop-blur-md transition-colors duration-150 ease-studio cursor-pointer"
          aria-label={isInSeatView ? t('back_to_map') : t('back_to_home')}
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#8A8A90]" />
          <span className="hidden sm:inline">{isInSeatView ? t('back_to_map') : t('back_to_home')}</span>
        </button>
      </div>

      {/* Overview Discovery Hint (cinema only, fades after 4s or interaction) */}
      {!isInSeatView && currentVenue.type === 'cinema' && (
        <div
          className={`absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-opacity duration-300 ease-studio ${hintVisible ? 'opacity-100' : 'opacity-0'
            }`}
        >
          <Pill className="text-[11px] text-[#8A8A90] whitespace-nowrap">
            {language === 'ne' ? 'सिटमा क्लिक गरी दृश्य हेर्नुहोस्' : 'Click any seat to inspect its view'}
          </Pill>
        </div>
      )}

      {/* Cinema Showtime Picker (Overview only) */}
      {currentVenue.type === 'cinema' && !isInSeatView && (
        <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <Pill className="py-1 px-2 gap-1">
            {(activeEvent.showtimes || ['11:15 AM', '02:45 PM', '06:30 PM', '09:30 PM']).map((st) => {
              const isActive = (selectedShowtime || activeEvent.time) === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setShowtime(st)}
                  className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums transition-colors duration-150 cursor-pointer ${isActive
                    ? 'bg-[#F5B335] text-[#0A0A0B] font-medium'
                    : 'text-[#8A8A90] hover:text-[#EDEDED]'
                    }`}
                >
                  {st}
                </button>
              );
            })}
          </Pill>
        </div>
      )}

      {/* Main 3D Viewport or 2D Accessible Fallback */}
      <div className="w-full h-full relative">
        {!isLiteMode ? (
          webglLost ? (
            <WebGLContextLostFallback
              onReload={() => window.location.reload()}
              onSwitchTo2D={() => setLiteMode(true)}
            />
          ) : (
            <Suspense fallback={<Branded3DLoader onSwitchTo2D={() => setLiteMode(true)} />}>
              {currentVenue.type === 'cinema' ? (
                <CinemaMap3D sections={currentVenue.sections} onSelectSection={selectSection} />
              ) : (
                <StadiumMap3D sections={currentVenue.sections} onSelectSection={selectSection} />
              )}
            </Suspense>
          )
        ) : (
          <div className="w-full h-full overflow-y-auto pt-14 pb-24 px-4 sm:px-6">
            {!activeSection ? (
              <VenueMap2D
                type={currentVenue.type}
                sections={currentVenue.sections}
                onSelectSection={selectSection}
              />
            ) : (
              <div className="w-full max-w-[1200px] mx-auto pt-4 animate-fadeIn">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 mb-6">
                  <div>
                    <button
                      type="button"
                      onClick={() => selectSection(null)}
                      className="text-xs text-[#8A8A90] hover:text-[#EDEDED] flex items-center gap-1 mb-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{t('back_to_map')}</span>
                    </button>
                    <h2 className="text-xl font-medium text-[#EDEDED]">
                      {activeSection.name[language]}
                    </h2>
                    <p className="text-xs text-[#8A8A90] mt-0.5 tabular-nums">
                      {activeSection.tier} · {formatPrice(activeSection.priceNPR, language)}
                    </p>
                  </div>
                </div>

                <SeatPicker
                  section={activeSection}
                  onProceedToCheckout={() => setView('checkout')}
                />
              </div>
            )}
          </div>
        )}

        {/* Single Seat Action Bar (Seat View) */}
        {isInSeatView && !isLiteMode && <SeatViewBar />}

        {/* Slim 320px Right Panel (Desktop) / Bottom Sheet (Mobile) for Selected Seats Cart */}
        {!isInSeatView && selectedSeats.length > 0 && !isLiteMode && (
          <div className="absolute bottom-0 left-0 right-0 sm:bottom-auto sm:top-16 sm:right-4 sm:left-auto z-40 sm:w-80 pointer-events-auto animate-fadeIn">
            <Panel className="rounded-b-none sm:rounded-[14px] p-4 bg-[#111113]/95 backdrop-blur-md">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <span className="text-xs font-medium text-[#EDEDED]">
                  {t('seats_selected', { count: selectedSeats.length })}
                </span>
                <span className="text-[11px] text-[#8A8A90] tabular-nums">
                  {language === 'ne' ? 'अधिकतम ८ सिट' : 'Up to 8 seats'}
                </span>
              </div>

              <div className="max-h-36 sm:max-h-56 overflow-y-auto divide-y divide-white/[0.08]">
                {selectedSeats.map((s) => {
                  const seatKey = getSeatId(s);
                  const prefix = s.blockLabel
                    ? s.blockLabel
                    : s.standName
                      ? s.standName.replace(' Stand', '').replace(' · Lower', '').replace(' · Upper', '').trim()
                      : s.sectionId;

                  return (
                    <Row key={seatKey} className="py-2.5 border-b-0">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#EDEDED] truncate">
                          {prefix} · Row {s.row} · Seat {s.number}
                        </p>
                        <p className="text-[11px] text-[#8A8A90] tabular-nums">
                          {formatPrice(s.priceNPR, language)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSeat(s)}
                        className="p-1 text-[#8A8A90] hover:text-[#EDEDED] transition-colors cursor-pointer shrink-0"
                        aria-label={`Remove seat ${prefix} ${s.row}${s.number}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </Row>
                  );
                })}
              </div>

              <div className="pt-3 mt-1 border-t border-white/[0.08] flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-[#8A8A90]">{language === 'ne' ? 'जम्मा' : 'Total'}</p>
                  <p className="text-lg font-medium text-[#EDEDED] tabular-nums">
                    {formatPrice(totalNPR, language)}
                  </p>
                </div>
                <Button variant="accent" size="md" onClick={() => setView('checkout')}>
                  {language === 'ne' ? 'चेकआउट' : 'Checkout'}
                </Button>
              </div>
            </Panel>
          </div>
        )}
      </div>

      {isOffline && <OfflineBanner onRetry={() => window.location.reload()} />}
    </div>
  );
};

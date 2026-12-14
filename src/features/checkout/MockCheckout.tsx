import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useBookingStore, getSeatId } from '../../store/useBookingStore';
import { useT } from '../../i18n/useT';
import { formatPrice } from '../../lib/money';
import venuesData from '../../data/venues.json';
import eventsData from '../../data/events.json';
import { Venue, EventItem, Booking } from '../../types';
import { DemoWalletModal } from './DemoWalletModal';
import { ArrowLeft } from 'lucide-react';
import { Button, Input, Panel } from '../../ui';

export const MockCheckout: React.FC = () => {
  const { t, language } = useT();
  const {
    selectedVenueId,
    selectedEventId,
    selectedSeats,
    clearSeats,
    setView,
    setToastMessage,
    completeBooking,
  } = useBookingStore();

  const [selectedGateway, setSelectedGateway] = useState<'esewa' | 'khalti' | 'fonepay' | 'imepay'>('esewa');
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);

  const remembered = useMemo(() => {
    try {
      const saved = localStorage.getItem('aasan_remembered_buyer');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }, []);

  const sessionSaved = useMemo(() => {
    try {
      const saved = sessionStorage.getItem('aasan_current_buyer');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }, []);

  const [fullName, setFullName] = useState<string>(
    sessionSaved?.fullName || remembered?.fullName || ''
  );
  const [phone, setPhone] = useState<string>(
    sessionSaved?.phone || remembered?.phone || ''
  );
  const [email, setEmail] = useState<string>(sessionSaved?.email || '');
  const [rememberMe, setRememberMe] = useState<boolean>(!!remembered);
  const [touched, setTouched] = useState<{ fullName?: boolean; phone?: boolean; email?: boolean }>({});
  const [submitted, setSubmitted] = useState(false);

  const isNameValid = useMemo(() => {
    const trimmed = fullName.trim();
    if (trimmed.length < 2 || trimmed.length > 60) return false;
    return /^[a-zA-Z\u0900-\u097F\s.'-]+$/.test(trimmed);
  }, [fullName]);

  const isPhoneValid = useMemo(() => {
    const cleanPhone = phone.replace(/[\s-]/g, '');
    return /^(97|98)\d{8}$/.test(cleanPhone);
  }, [phone]);

  const isEmailValid = useMemo(() => {
    if (!email.trim()) return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  }, [email]);

  const isFormValid = isNameValid && isPhoneValid && isEmailValid;

  useEffect(() => {
    try {
      sessionStorage.setItem('aasan_current_buyer', JSON.stringify({ fullName, phone, email }));
    } catch {
      // ignore
    }
  }, [fullName, phone, email]);

  const handleRememberToggle = (checked: boolean) => {
    setRememberMe(checked);
    try {
      if (checked && isNameValid && isPhoneValid) {
        localStorage.setItem('aasan_remembered_buyer', JSON.stringify({ fullName, phone }));
      } else {
        localStorage.removeItem('aasan_remembered_buyer');
      }
    } catch {
      // ignore
    }
  };

  const handleClearRemembered = (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      localStorage.removeItem('aasan_remembered_buyer');
      sessionStorage.removeItem('aasan_current_buyer');
    } catch {
      // ignore
    }
    setFullName('');
    setPhone('');
    setEmail('');
    setRememberMe(false);
    setTouched({});
  };

  const holdSecondsFromQuery = useMemo(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const customHold = p.get('holdSeconds');
      if (customHold && !isNaN(Number(customHold))) {
        return Math.max(5, parseInt(customHold, 10));
      }
    }
    return 600;
  }, []);

  const totalHoldDuration = holdSecondsFromQuery;

  const expiryTimestamp = useMemo(() => {
    if (typeof window === 'undefined') return Date.now() + totalHoldDuration * 1000;
    try {
      const saved = sessionStorage.getItem('aasan_seat_hold_expiry');
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (parsed > Date.now()) return parsed;
      }
      const newExpiry = Date.now() + totalHoldDuration * 1000;
      sessionStorage.setItem('aasan_seat_hold_expiry', newExpiry.toString());
      return newExpiry;
    } catch {
      return Date.now() + totalHoldDuration * 1000;
    }
  }, [totalHoldDuration]);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    Math.max(0, Math.floor((expiryTimestamp - Date.now()) / 1000))
  );
  const hasExpiredRef = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => {
      const diff = Math.max(0, Math.floor((expiryTimestamp - Date.now()) / 1000));
      setRemainingSeconds(diff);

      if (diff <= 0 && !hasExpiredRef.current) {
        hasExpiredRef.current = true;
        clearInterval(timer);
        try {
          sessionStorage.removeItem('aasan_seat_hold_expiry');
        } catch {
          // ignore
        }
        clearSeats();
        setToastMessage(
          language === 'ne'
            ? 'तपाईंका सिटहरू फुकुवा गरिएका छन्। कृपया पुनः छान्नुहोस्।'
            : 'Your seats were released. Please select again.'
        );
        setView('venue');
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [expiryTimestamp, clearSeats, setView, setToastMessage, language]);

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const progressPercent = Math.max(0, Math.min(100, (remainingSeconds / totalHoldDuration) * 100));
  const isTimerLow = remainingSeconds <= 60;

  const venues = venuesData as unknown as Venue[];
  const events = eventsData as unknown as EventItem[];
  const venue = venues.find((v) => v.id === selectedVenueId) || venues[0];
  const event = events.find((e) => e.id === selectedEventId) || events[0];
  const totalNPR = selectedSeats.reduce((sum, s) => sum + s.priceNPR, 0);

  const gateways = [
    { id: 'esewa' as const, name: 'eSewa', note: 'Digital wallet' },
    { id: 'khalti' as const, name: 'Khalti', note: 'Digital wallet' },
    { id: 'fonepay' as const, name: 'Fonepay', note: 'QR & mobile banking' },
    { id: 'imepay' as const, name: 'IME Pay', note: 'Digital wallet' },
  ];

  const handleProceedToPayment = () => {
    setSubmitted(true);
    setTouched({ fullName: true, phone: true, email: true });

    if (!isFormValid) return;
    if (remainingSeconds <= 0) {
      setToastMessage(
        language === 'ne'
          ? 'सिट आरक्षण समय सकियो। कृपया पुनः सिट छान्नुहोस्।'
          : 'Hold expired. Please reselect your seats.'
      );
      return;
    }

    if (rememberMe) {
      try {
        localStorage.setItem('aasan_remembered_buyer', JSON.stringify({ fullName, phone }));
      } catch {
        // ignore
      }
    }

    setIsWalletModalOpen(true);
  };

  const handlePaymentSuccess = (method: string) => {
    try {
      sessionStorage.removeItem('aasan_seat_hold_expiry');
    } catch {
      // ignore
    }

    const newBooking: Booking = {
      id: `ASN-${Math.floor(100000 + Math.random() * 900000)}`,
      eventId: event.id,
      venueId: venue.id,
      seats: selectedSeats,
      totalNPR,
      paymentMethod: method as any,
      createdAtISO: new Date().toISOString(),
      customerName: fullName.trim() || 'Aasan Guest',
      customerPhone: `+977 ${phone.replace(/[\s-]/g, '')}`,
    };

    setIsWalletModalOpen(false);
    completeBooking(newBooking);
  };

  if (selectedSeats.length === 0) {
    return (
      <div className="min-h-[calc(100vh-56px)] max-w-md mx-auto px-4 py-20 flex flex-col items-center justify-center text-center select-none">
        <h2 className="text-lg font-medium text-[#EDEDED] mb-2">
          {language === 'ne' ? 'तपाईंको कार्ट खाली छ' : 'No seats selected'}
        </h2>
        <p className="text-sm text-[#8A8A90] mb-6">
          {language === 'ne'
            ? 'कृपया ३D नक्साबाट सिट छान्नुहोस्।'
            : 'Select seats from the venue map to continue.'}
        </p>
        <Button variant="accent" onClick={() => setView('venue')}>
          {language === 'ne' ? 'सिट चयनमा फर्कनुहोस्' : 'Return to venue'}
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-56px)] max-w-xl mx-auto px-4 py-8 sm:py-12 select-none animate-fadeIn">
      {/* Back */}
      <button
        type="button"
        onClick={() => setView('venue')}
        className="inline-flex items-center gap-1.5 text-xs text-[#8A8A90] hover:text-[#EDEDED] mb-6 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{t('back_to_map')}</span>
      </button>

      {/* Thin Hold Timer Line + mm:ss */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-[#8A8A90]">
            {language === 'ne' ? 'सिट होल्ड समय' : 'Seat hold'}
          </span>
          <span
            className={`font-mono tabular-nums font-medium ${
              isTimerLow ? 'text-[#F5B335]' : 'text-[#EDEDED]'
            }`}
          >
            {formatCountdown(remainingSeconds)}
          </span>
        </div>
        <div className="w-full h-[2px] bg-white/[0.08] overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ease-linear ${
              isTimerLow ? 'bg-[#F5B335]' : 'bg-[#EDEDED]/60'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Compact Order Summary */}
      <Panel className="p-4 sm:p-5 mb-8">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-white/[0.08]">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#EDEDED] truncate">
              {event.title[language] || event.title.en}
            </p>
            <p className="text-xs text-[#8A8A90] mt-0.5">
              {venue.name[language] || venue.name.en} · {event.dateISO} · {event.time}
            </p>
          </div>
          <p className="text-base font-medium text-[#EDEDED] tabular-nums shrink-0">
            {formatPrice(totalNPR, language)}
          </p>
        </div>

        <div className="pt-3 flex flex-wrap gap-2 text-xs text-[#8A8A90]">
          {selectedSeats.map((s) => {
            const prefix = s.blockLabel
              ? s.blockLabel
              : s.standName
                ? s.standName.replace(' Stand', '').replace(' · Lower', '').replace(' · Upper', '').trim()
                : s.sectionId;
            return (
              <span key={getSeatId(s)} className="tabular-nums">
                {prefix} · {s.row}
                {s.number}
              </span>
            );
          })}
        </div>
      </Panel>

      {/* Step 1: Attendee Details */}
      <div className="space-y-4 mb-8">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-medium text-[#EDEDED]">
            {language === 'ne' ? '१. टिकट धनीको विवरण' : '1. Attendee details'}
          </h2>
          {remembered && (
            <button
              type="button"
              onClick={handleClearRemembered}
              className="text-xs text-[#8A8A90] hover:text-[#EDEDED] transition-colors cursor-pointer"
            >
              {language === 'ne' ? 'मेटाउनुहोस्' : 'Clear'}
            </button>
          )}
        </div>

        <div>
          <label htmlFor="full-name" className="block text-xs text-[#8A8A90] mb-1.5">
            {language === 'ne' ? 'पूरा नाम *' : 'Full name *'}
          </label>
          <Input
            id="full-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            onBlur={() => setTouched((p) => ({ ...p, fullName: true }))}
            placeholder={language === 'ne' ? 'उदा: सुरेश शर्मा' : 'Suresh Sharma'}
            error={(touched.fullName || submitted) && !isNameValid}
            aria-invalid={(touched.fullName || submitted) && !isNameValid}
          />
          {(touched.fullName || submitted) && !isNameValid && (
            <p className="text-[11px] text-[#F5B335] mt-1">
              {language === 'ne'
                ? 'नाम २ देखि ६० अक्षरको हुनुपर्छ।'
                : 'Enter 2 to 60 letters.'}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="mobile-number" className="block text-xs text-[#8A8A90] mb-1.5">
            {language === 'ne' ? 'मोबाइल नम्बर *' : 'Mobile number *'}
          </label>
          <div className="flex">
            <span className="inline-flex items-center px-3 h-10 rounded-l-[8px] border border-r-0 border-white/[0.08] bg-[#17171A] text-xs font-mono text-[#8A8A90]">
              +977
            </span>
            <Input
              id="mobile-number"
              type="tel"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              onBlur={() => setTouched((p) => ({ ...p, phone: true }))}
              placeholder="98XXXXXXXX"
              className="rounded-l-none font-mono tabular-nums"
              error={(touched.phone || submitted) && !isPhoneValid}
              aria-invalid={(touched.phone || submitted) && !isPhoneValid}
            />
          </div>
          {(touched.phone || submitted) && !isPhoneValid && (
            <p className="text-[11px] text-[#F5B335] mt-1">
              {language === 'ne'
                ? '९८ वा ९७ बाट सुरु हुने १० अंकको नम्बर प्रविष्ट गर्नुहोस्।'
                : 'Enter a 10-digit number starting with 98 or 97.'}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="email" className="block text-xs text-[#8A8A90] mb-1.5">
            {language === 'ne' ? 'इमेल (वैकल्पिक)' : 'Email (optional)'}
          </label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched((p) => ({ ...p, email: true }))}
            placeholder="name@example.com"
            error={(touched.email || submitted) && !isEmailValid}
            aria-invalid={(touched.email || submitted) && !isEmailValid}
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-[#8A8A90] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => handleRememberToggle(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-white/20 bg-[#111113] accent-[#F5B335] cursor-pointer"
          />
          <span>{language === 'ne' ? 'यस यन्त्रमा सुरक्षित राख्नुहोस्' : 'Remember on this device'}</span>
        </label>
      </div>

      {/* Step 2: Monochrome Wallet Radio List */}
      <div className="space-y-3 mb-8">
        <h2 className="text-base font-medium text-[#EDEDED]">
          {language === 'ne' ? '२. भुक्तानी विधि' : '2. Payment method'}
        </h2>

        <Panel className="divide-y divide-white/[0.08] overflow-hidden">
          {gateways.map((gw) => {
            const isSelected = selectedGateway === gw.id;
            return (
              <div
                key={gw.id}
                role="radio"
                aria-checked={isSelected}
                tabIndex={0}
                onClick={() => setSelectedGateway(gw.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedGateway(gw.id);
                  }
                }}
                className={`px-4 py-3.5 flex items-center justify-between cursor-pointer transition-colors duration-150 ${
                  isSelected ? 'bg-[#17171A]' : 'hover:bg-[#17171A]/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-[6px] border border-white/[0.08] bg-[#0A0A0B] flex items-center justify-center text-[10px] font-mono text-[#EDEDED]">
                    {gw.id.substring(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-[#EDEDED]">{gw.name}</p>
                    <p className="text-xs text-[#8A8A90]">{gw.note}</p>
                  </div>
                </div>

                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    isSelected ? 'border-[#F5B335]' : 'border-white/25'
                  }`}
                >
                  {isSelected && <span className="w-2 h-2 rounded-full bg-[#F5B335]" />}
                </span>
              </div>
            );
          })}
        </Panel>
      </div>

      {/* Primary Amber CTA */}
      <Button
        variant="accent"
        size="lg"
        onClick={handleProceedToPayment}
        disabled={remainingSeconds <= 0}
        className="w-full"
      >
        {language === 'ne'
          ? `भुक्तानी अघि बढाउनुहोस् (${formatPrice(totalNPR, language)})`
          : `Proceed to Pay (${formatPrice(totalNPR, language)})`}
      </Button>

      <DemoWalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        gatewayId={selectedGateway}
        amountNPR={totalNPR}
        customerPhone={phone.replace(/[\s-]/g, '')}
        onPaymentSuccess={handlePaymentSuccess}
      />
    </div>
  );
};

import React, { useEffect, useState, useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { useBookingStore } from '../../store/useBookingStore';
import { useT } from '../../i18n/useT';
import { formatPrice } from '../../lib/money';
import venuesData from '../../data/venues.json';
import eventsData from '../../data/events.json';
import { Venue, EventItem, SelectedSeat } from '../../types';
import {
  FileText,
  Image,
  Download,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import { Button, Panel } from '../../ui';
import { 
  generateTicketPDF, 
  generateTicketPNGs, 
  createSingleTicketCanvas, 
  TicketGenData, 
  ProcessedSeatItem 
} from './ticketGenerator';

export const TicketView: React.FC = () => {
  const { t, language } = useT();
  const { bookingResult, resetAll, setView } = useBookingStore();
  const [copied, setCopied] = useState(false);
  const [activeCarouselIdx, setActiveCarouselIdx] = useState(0);

  const venues = venuesData as unknown as Venue[];
  const events = eventsData as unknown as EventItem[];

  const booking = bookingResult;
  const event = events.find((e) => e.id === booking?.eventId) || events[0];
  const venue = venues.find((v) => v.id === booking?.venueId) || venues[0];

  useEffect(() => {
    // Fire celebratory confetti on mount
    try {
      confetti({
        particleCount: 75,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#dc143c', '#003893', '#f4f1ea', '#38bdf8'],
      });
    } catch {
      // ignore
    }
  }, []);

  // Format Gateway with exact required capitalization: "eSewa", "Khalti", "Fonepay", "IME Pay"
  const formattedPaymentMethod = useMemo(() => {
    if (!booking) return 'eSewa';
    const method = (booking.paymentMethod || 'esewa').toLowerCase();
    switch (method) {
      case 'esewa':
        return 'eSewa';
      case 'khalti':
        return 'Khalti';
      case 'fonepay':
        return 'Fonepay';
      case 'imepay':
        return 'IME Pay';
      default:
        return 'eSewa';
    }
  }, [booking]);

  // Format Date and Time as "Sat, 28 Nov 2026 · 1:15 PM"
  const formattedDateTime = useMemo(() => {
    if (!event) return 'Sat, 28 Nov 2026 · 1:15 PM';
    try {
      const dateISO = event.dateISO || '2026-11-28';
      const [y, m, d] = dateISO.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const dayName = days[dateObj.getDay()] || 'Sat';
      const monthName = months[dateObj.getMonth()] || 'Nov';
      
      let timeClean = (event.time || '01:15 PM').trim();
      if (timeClean.startsWith('0')) {
        timeClean = timeClean.substring(1);
      }
      return `${dayName}, ${d} ${monthName} ${y} · ${timeClean}`;
    } catch {
      return `${event.dateISO} · ${event.time}`;
    }
  }, [event]);

  // Venue Name & Location (Real names, never repeating city twice)
  const { venueHeadline, venueSubline } = useMemo(() => {
    const isStadium = venue?.type === 'stadium' || venue?.id === 'tu_cricket_ground';
    if (isStadium) {
      return {
        venueHeadline: 'TU International Cricket Ground, Kirtipur',
        venueSubline: 'Tribhuvan University, Kirtipur, Kathmandu Valley',
      };
    }
    // Cinema: Hall and chain
    const chain = venue?.chain || 'QFX Cinemas';
    let rawVenueName = venue?.name?.[language] || venue?.name?.en || 'QFX Cinemas — Civil Mall';
    rawVenueName = rawVenueName.replace(/\s*\([^)]*Audi[^)]*\)/gi, '').replace(/\s*\([^)]*अडी[^)]*\)/gi, '').trim();
    const displayName = (rawVenueName.startsWith('QFX') || rawVenueName.toLowerCase().startsWith(chain.toLowerCase()))
      ? rawVenueName
      : `${chain} — ${rawVenueName}`;
    const hallName = event?.hallName ? event.hallName.split('(')[0].trim() : (language === 'ne' ? 'अडी १' : 'Audi 1');
    return {
      venueHeadline: `${displayName} (${hallName})`,
      venueSubline: venue?.location || `${venue?.city || 'Kathmandu'}, Nepal`,
    };
  }, [venue, event, language]);

  // Seats with exact standard formatting:
  // Stadium: "<Stand/Tier> · Block <id> · Row <letter> · Seat <number>" (e.g. "Grand Pavilion — Lower · Block P1 · Row A · Seat 1")
  // Cinema: "Audi 1 · Row <letter> · Seat <number>" (e.g. "Audi 1 · Row K · Seat 6")
  const processedSeats = useMemo<ProcessedSeatItem[]>(() => {
    if (!booking?.seats) return [];
    const isCinema = venue?.type === 'cinema';
    const cinemaHall = event?.hallName ? event.hallName.split('(')[0].trim() : 'Audi 1';

    return booking.seats.map((seat: SelectedSeat) => {
      if (isCinema) {
        const fullLabel = `${cinemaHall} · Row ${seat.row} · Seat ${seat.number}`;
        return {
          ...seat,
          standName: cinemaHall,
          blockLabel: cinemaHall,
          groupKey: cinemaHall,
          groupTitle: cinemaHall,
          fullLabel,
          shortSeat: `Row ${seat.row} · Seat ${seat.number}`,
          gateOrStand: cinemaHall,
          qrData: `${booking.id} · ${fullLabel}`,
        };
      }

      // Stadium stand & block resolution
      let stand = seat.standName;
      if (!stand) {
        const sec = (seat.sectionId || '').toLowerCase();
        if (sec.includes('pavilion')) stand = 'Grand Pavilion — Lower';
        else if (sec.includes('canopy')) stand = 'North Stand — VIP Canopy';
        else if (sec.includes('north_east')) stand = 'East Stand — Lower';
        else if (sec.includes('west')) stand = 'West Stand — Lower';
        else if (sec.includes('south_west')) stand = 'South-West Hill Stand';
        else stand = seat.tier ? `Stand — ${seat.tier}` : 'Grand Pavilion — Lower';
      }

      let block = seat.blockLabel || (seat.blockId ? `Block ${seat.blockId.toUpperCase()}` : 'Block P1');
      if (!block.toLowerCase().startsWith('block')) {
        block = `Block ${block}`;
      }

      const groupKey = `${stand} · ${block}`;
      const fullLabel = `${stand} · ${block} · Row ${seat.row} · Seat ${seat.number}`;
      const shortSeat = `Row ${seat.row} · Seat ${seat.number}`;
      const gateOrStand = block.toUpperCase();

      return {
        ...seat,
        standName: stand,
        blockLabel: block,
        groupKey,
        groupTitle: groupKey,
        fullLabel,
        shortSeat,
        gateOrStand,
        qrData: `${booking.id} · ${fullLabel}`,
      };
    });
  }, [booking, venue, event]);

  const handleCopyBookingId = async () => {
    if (!booking?.id) return;
    try {
      await navigator.clipboard.writeText(booking.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const [isGenerating, setIsGenerating] = useState(false);

  const ticketData: TicketGenData = useMemo(() => ({
    booking: booking!,
    venue,
    event,
    seats: processedSeats,
    language,
    formattedPaymentMethod,
    formattedDateTime,
    venueHeadline,
    venueSubline,
  }), [booking, venue, event, processedSeats, language, formattedPaymentMethod, formattedDateTime, venueHeadline, venueSubline]);

  const handleDownloadPDF = async () => {
    if (!booking) return;
    setIsGenerating(true);
    try {
      await generateTicketPDF(ticketData);
    } catch (err) {
      console.error('Error generating PDF:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveImages = async () => {
    if (!booking) return;
    setIsGenerating(true);
    try {
      await generateTicketPNGs(ticketData);
    } catch (err) {
      console.error('Error generating PNGs:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadAll = async () => {
    if (!booking) return;
    setIsGenerating(true);
    try {
      await generateTicketPDF(ticketData);
      await new Promise((r) => setTimeout(r, 400));
      await generateTicketPNGs(ticketData);
    } catch (err) {
      console.error('Error downloading all:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    (window as any).__generateTicketPDF = handleDownloadPDF;
    (window as any).__generateTicketPNGs = handleSaveImages;
    (window as any).__generateSingleTicketCanvas = (idx = 0) => createSingleTicketCanvas(ticketData, idx);
    (window as any).__ticketData = ticketData;
  }, [ticketData]);

  if (!booking) {
    return (
      <div className="py-20 text-center">
        <p className="text-[#8A8A90] text-sm mb-4">No booking found.</p>
        <Button variant="accent" onClick={resetAll}>
          {t('back_to_home')}
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-56px)] max-w-lg mx-auto px-4 py-8 sm:py-12 flex flex-col items-center select-none animate-fadeIn">
      <div className="w-full flex items-center justify-between mb-6 no-print">
        <button
          type="button"
          onClick={() => setView('venue')}
          className="inline-flex items-center gap-1.5 text-xs text-[#8A8A90] hover:text-[#EDEDED] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t('back_to_map') || 'Back'}</span>
        </button>

        <span className="text-xs text-[#8A8A90]">{t('booking_confirmed')}</span>
      </div>

      {/* Minimal Pass Panel */}
      <Panel className="w-full p-5 sm:p-7 mb-6 no-print">
        {/* Event + Booking ID */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-5 border-b border-white/[0.08]">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-medium text-[#EDEDED] leading-snug">
              {event?.title?.[language] || event?.title?.en}
            </h1>
            <p className="text-xs text-[#8A8A90] mt-1">{formattedDateTime}</p>
            <p className="text-xs text-[#8A8A90] mt-0.5">{venueHeadline}</p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#17171A] border border-white/[0.08] font-mono text-xs text-[#EDEDED] self-start shrink-0 tabular-nums">
            <span>{booking.id}</span>
            <button
              type="button"
              onClick={handleCopyBookingId}
              className="p-0.5 text-[#8A8A90] hover:text-[#EDEDED] transition-colors cursor-pointer"
              title="Copy Booking ID"
              aria-label="Copy Booking ID"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#F5B335]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Holder & Total */}
        <div className="grid grid-cols-2 gap-4 py-4 border-b border-white/[0.08] text-xs">
          <div>
            <p className="text-[#8A8A90] mb-0.5">{language === 'ne' ? 'टिकट धनी' : 'Attendee'}</p>
            <p className="text-sm font-medium text-[#EDEDED]">{booking.customerName || 'Aasan Guest'}</p>
            {booking.customerPhone && (
              <p className="text-[11px] font-mono text-[#8A8A90] tabular-nums mt-0.5">
                {booking.customerPhone}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-[#8A8A90] mb-0.5">{formattedPaymentMethod}</p>
            <p className="text-sm font-medium text-[#EDEDED] tabular-nums">
              {formatPrice(booking.totalNPR, language)}
            </p>
          </div>
        </div>

        {/* Seats */}
        <div className="py-4 border-b border-white/[0.08]">
          <p className="text-xs text-[#8A8A90] mb-2.5">
            {t('selected_seats_label')} ({processedSeats.length})
          </p>
          <div className="space-y-2">
            {processedSeats.map((seat) => (
              <div
                key={`${seat.sectionId}-${seat.row}-${seat.number}`}
                className="flex items-center justify-between text-xs py-1"
              >
                <span className="text-[#EDEDED]">{seat.fullLabel}</span>
                <span className="text-[#8A8A90] tabular-nums shrink-0 ml-2">
                  {formatPrice(seat.priceNPR, language)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* QR Pass */}
        <div className="pt-5">
          {processedSeats.length > 1 && (
            <div className="flex items-center justify-between mb-3 text-xs text-[#8A8A90]">
              <span className="tabular-nums">
                Pass {activeCarouselIdx + 1} of {processedSeats.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveCarouselIdx((p) => Math.max(0, p - 1))}
                  disabled={activeCarouselIdx === 0}
                  className="p-1 rounded-[8px] border border-white/[0.08] text-[#EDEDED] disabled:opacity-30 cursor-pointer"
                  aria-label="Previous QR"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCarouselIdx((p) => Math.min(processedSeats.length - 1, p + 1))}
                  disabled={activeCarouselIdx === processedSeats.length - 1}
                  className="p-1 rounded-[8px] border border-white/[0.08] text-[#EDEDED] disabled:opacity-30 cursor-pointer"
                  aria-label="Next QR"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-4 p-4 rounded-[8px] bg-[#17171A] border border-white/[0.08]">
            <div className="bg-white p-2 rounded-[8px] shrink-0">
              <QRCodeSVG
                value={processedSeats[activeCarouselIdx]?.qrData || ''}
                size={96}
                level="M"
                bgColor="#ffffff"
                fgColor="#0A0A0B"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#EDEDED] truncate">
                {processedSeats[activeCarouselIdx]?.shortSeat}
              </p>
              <p className="text-xs text-[#8A8A90] truncate mt-0.5">
                {processedSeats[activeCarouselIdx]?.groupKey}
              </p>
              <p className="text-[11px] font-mono text-[#8A8A90] tabular-nums mt-1">
                {booking.id}-S{activeCarouselIdx + 1}
              </p>
            </div>
          </div>
        </div>

        {/* Discreet footer line */}
        <p className="text-[11px] text-[#8A8A90] text-center mt-5 pt-4 border-t border-white/[0.08]">
          DEMO — not valid for entry
        </p>
      </Panel>

      {/* Export & Book Another */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 w-full no-print">
        <Button
          id="btn-download-pdf"
          variant="secondary"
          size="md"
          onClick={handleDownloadPDF}
          disabled={isGenerating}
          className="flex-1 min-w-[120px]"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{isGenerating ? 'Generating...' : 'Download PDF'}</span>
        </Button>

        <Button
          id="btn-save-images"
          variant="secondary"
          size="md"
          onClick={handleSaveImages}
          disabled={isGenerating}
          className="flex-1 min-w-[120px]"
        >
          <Image className="w-3.5 h-3.5" />
          <span>{isGenerating ? 'Generating...' : 'Save images'}</span>
        </Button>

        <Button
          id="btn-download-all"
          variant="secondary"
          size="md"
          onClick={handleDownloadAll}
          disabled={isGenerating}
          className="flex-1 min-w-[120px]"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isGenerating ? 'Generating...' : 'Download all'}</span>
        </Button>

        <Button variant="accent" size="md" onClick={resetAll} className="w-full sm:w-auto">
          {t('book_another')}
        </Button>
      </div>

      {/* Fallback Print View (only visible when window.print() is called) */}
      <div className="print-only">
        {processedSeats.map((seat, pIdx) => (
          <div key={`print-ticket-${pIdx}`} className="print-ticket-card">
            <div className="print-ticket-crimson-bar" />
            <div className="print-ticket-body">
              <div className="print-ticket-main">
                <div className="print-ticket-header">
                  <div>
                    <span className="print-badge">AASAN ELECTRONIC PASS</span>
                    <h2 className="print-title">{event?.title?.[language] || event?.title?.en}</h2>
                    <p className="print-venue">{venueHeadline} • {venueSubline}</p>
                    <p className="print-date">{formattedDateTime}</p>
                  </div>
                  <div className="print-booking-id">
                    <span>ID: {booking.id}</span>
                  </div>
                </div>

                <div className="print-seat-box">
                  <span className="print-seat-title">{seat.fullLabel}</span>
                </div>

                <div className="print-meta-row">
                  <div><strong>Price:</strong> {formatPrice(seat.priceNPR, language)}</div>
                  <div><strong>Payment:</strong> {formattedPaymentMethod}</div>
                  <div><strong>Status:</strong> DEMO TICKET — NOT VALID FOR ENTRY</div>
                </div>
              </div>

              <div className="print-ticket-stub">
                <div className="print-stub-badge">{seat.gateOrStand}</div>
                <div className="print-stub-seat">{seat.shortSeat}</div>
                <QRCodeSVG
                  value={seat.qrData}
                  size={100}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#000000"
                />
                <div className="print-stub-id">{booking.id}</div>
              </div>
            </div>
          </div>
        ))}
        <div className="print-disclaimer">
          Demo concept. Not affiliated with any venue or cinema. Not valid for actual entry.
        </div>
      </div>
    </div>
  );
};
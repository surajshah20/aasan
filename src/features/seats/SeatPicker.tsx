import React, { useState } from 'react';
import { Section, SelectedSeat } from '../../types';
import { useBookingStore, getSeatId } from '../../store/useBookingStore';
import { useT } from '../../i18n/useT';
import { formatPrice } from '../../lib/money';
import { Check, X, Accessibility, Trash2 } from 'lucide-react';
import { Button, Panel } from '../../ui';

interface SeatPickerProps {
  section: Section;
  onProceedToCheckout: () => void;
}

export const SeatPicker: React.FC<SeatPickerProps> = ({
  section,
  onProceedToCheckout,
}) => {
  const { t, language } = useT();
  const { selectedSeats, toggleSeat, clearSeats, getSoldSeatKeys } = useBookingStore();
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const soldKeys = getSoldSeatKeys();
  const startLetterCode = (section.startRowLetter || 'A').charCodeAt(0);

  const isSectionSoldOut = React.useMemo(() => {
    const total = section.rows * section.seatsPerRow;
    let sold = 0;
    for (let r = 0; r < section.rows; r++) {
      const rowLetter = String.fromCharCode(startLetterCode + r);
      for (let s = 1; s <= section.seatsPerRow; s++) {
        if (soldKeys.includes(`${rowLetter}-${s}`)) {
          sold++;
        }
      }
    }
    return total > 0 && sold >= total;
  }, [section, soldKeys, startLetterCode]);

  // Compute total for currently selected seats
  const totalAmount = selectedSeats.reduce((sum, s) => sum + s.priceNPR, 0);

  const handleSeatClick = (rowLetter: string, seatNum: number, isSold: boolean) => {
    if (isSold) return;

    const seatItem: SelectedSeat = {
      sectionId: section.id,
      row: rowLetter,
      number: seatNum,
      priceNPR: section.priceNPR,
      tier: section.tier,
    };

    const res = toggleSeat(seatItem);
    if (!res.success && res.reason === 'max_reached') {
      setToastMessage(t('max_seats_alert'));
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  return (
    <div className="w-full flex flex-col items-center select-none pb-28">
      {/* Toast Warning */}
      {toastMessage && (
        <div className="fixed top-16 z-50 px-4 py-2 rounded-full bg-[#17171A] border border-[#F5B335]/50 text-[#EDEDED] text-xs font-medium animate-fadeIn">
          {toastMessage}
        </div>
      )}

      {/* Sold Out Banner */}
      {isSectionSoldOut && (
        <Panel className="w-full max-w-md mx-auto mb-6 p-4 text-center animate-fadeIn">
          <p className="text-xs text-[#EDEDED] mb-2">
            {language === 'ne' ? 'यस खण्डका सबै सिटहरू बिक्री भइसकेका छन्।' : 'All seats in this section are sold out.'}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => useBookingStore.getState().selectSection(null)}
          >
            {language === 'ne' ? 'अर्को खण्ड छान्नुहोस्' : 'Pick another section'}
          </Button>
        </Panel>
      )}

      {/* Screen Orientation Indicator */}
      <div className="w-full max-w-xl mx-auto mb-8 text-center">
        <div className="h-[2px] w-3/4 mx-auto bg-white/25 rounded-full mb-2" />
        <p className="text-[11px] text-[#8A8A90] tracking-wider uppercase">
          {t('screen_this_way')}
        </p>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-5 mb-8 text-xs text-[#8A8A90] px-5 py-2 rounded-full border border-white/[0.08] bg-[#111113]">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded-[4px] bg-[#3A3A40] border border-white/[0.08]" />
          <span>{t('seat_available')}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded-[4px] bg-[#F5B335] text-[#0A0A0B] flex items-center justify-center">
            <Check className="w-3 h-3" />
          </div>
          <span className="text-[#EDEDED] font-medium">{t('seat_selected')}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded-[4px] bg-[#1A1A1E] border border-white/[0.06] flex items-center justify-center">
            <X className="w-2.5 h-2.5 text-[#8A8A90]/40" />
          </div>
          <span>{t('seat_sold')}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded-[4px] border border-[#71717A] text-[#EDEDED] flex items-center justify-center">
            <Accessibility className="w-3 h-3" />
          </div>
          <span>{t('seat_accessible')}</span>
        </div>
      </div>

      {/* Interactive Seat Rows */}
      <div className="w-full max-w-3xl overflow-x-auto py-2 px-4 flex flex-col items-center">
        <div className="space-y-3 min-w-max">
          {Array.from({ length: section.rows }).map((_, rIdx) => {
            const rowLetter = String.fromCharCode(startLetterCode + rIdx);
            const halfSeats = Math.ceil(section.seatsPerRow / 2);

            return (
              <div key={rowLetter} className="flex items-center gap-3 sm:gap-4">
                {/* Left Row Letter */}
                <span className="w-6 text-center text-xs font-bold text-muted/70">
                  {rowLetter}
                </span>

                {/* Left Block of Seats */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {Array.from({ length: halfSeats }).map((_, sIdx) => {
                    const seatNum = sIdx + 1;
                    const seatKey = `${rowLetter}-${seatNum}`;
                    const isSold = soldKeys.includes(seatKey);
                    const isSelected = selectedSeats.some(
                      (s) => s.sectionId === section.id && s.row === rowLetter && s.number === seatNum
                    );
                    const isAccessible = sIdx === 0 && rIdx === 0;

                    return (
                      <button
                        key={seatNum}
                        onClick={() => handleSeatClick(rowLetter, seatNum, isSold)}
                        disabled={isSold}
                        aria-label={`Row ${rowLetter} seat ${seatNum}, ${
                          isSold ? 'Sold' : isSelected ? 'Selected' : 'Available'
                        }, ${formatPrice(section.priceNPR, language)}`}
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] flex items-center justify-center text-[11px] tabular-nums transition-colors duration-150 focus:outline-none focus:ring-1 focus:ring-[#F5B335] ${
                          isSold
                            ? 'bg-[#1A1A1E] text-[#8A8A90]/30 border border-white/[0.04] cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#F5B335] text-[#0A0A0B] font-medium'
                            : isAccessible
                            ? 'bg-transparent border border-[#71717A] text-[#EDEDED] hover:bg-[#17171A]'
                            : 'bg-[#3A3A40] hover:bg-[#52525B] border border-white/[0.08] text-[#EDEDED]'
                        }`}
                      >
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        ) : isSold ? (
                          <X className="w-3 h-3 opacity-30" />
                        ) : isAccessible ? (
                          <Accessibility className="w-3.5 h-3.5" />
                        ) : (
                          seatNum
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Center Aisle Spacer */}
                <div className="w-6 sm:w-10 text-center text-[10px] text-muted/30 font-mono">
                  ••
                </div>

                {/* Right Block of Seats */}
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {Array.from({ length: section.seatsPerRow - halfSeats }).map((_, sIdx) => {
                    const seatNum = halfSeats + sIdx + 1;
                    const seatKey = `${rowLetter}-${seatNum}`;
                    const isSold = soldKeys.includes(seatKey);
                    const isSelected = selectedSeats.some(
                      (s) => s.sectionId === section.id && s.row === rowLetter && s.number === seatNum
                    );

                    return (
                      <button
                        key={seatNum}
                        onClick={() => handleSeatClick(rowLetter, seatNum, isSold)}
                        disabled={isSold}
                        aria-label={`Row ${rowLetter} seat ${seatNum}, ${
                          isSold ? 'Sold' : isSelected ? 'Selected' : 'Available'
                        }, ${formatPrice(section.priceNPR, language)}`}
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] flex items-center justify-center text-[11px] tabular-nums transition-colors duration-150 focus:outline-none focus:ring-1 focus:ring-[#F5B335] ${
                          isSold
                            ? 'bg-[#1A1A1E] text-[#8A8A90]/30 border border-white/[0.04] cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#F5B335] text-[#0A0A0B] font-medium'
                            : 'bg-[#3A3A40] hover:bg-[#52525B] border border-white/[0.08] text-[#EDEDED]'
                        }`}
                      >
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        ) : isSold ? (
                          <X className="w-3 h-3 opacity-30" />
                        ) : (
                          seatNum
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Right Row Letter */}
                <span className="w-6 text-center text-xs font-bold text-muted/70">
                  {rowLetter}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Bottom Cart Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-[#111113]/95 backdrop-blur-md border-t border-white/[0.08] px-4 sm:px-8 py-3.5">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Selected Seats */}
          <div className="flex items-center gap-3 w-full sm:w-auto overflow-x-auto py-1">
            <div className="shrink-0 text-xs text-[#8A8A90] tabular-nums">
              <span className="font-medium text-[#EDEDED]">{selectedSeats.length}</span> / 8 {t('seats_selected')}
            </div>

            {selectedSeats.length > 0 && (
              <div className="flex items-center gap-1.5 flex-nowrap">
                {selectedSeats.map((seat) => (
                  <span
                    key={getSeatId(seat)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#17171A] border border-white/[0.08] text-[#EDEDED] text-xs tabular-nums"
                  >
                    <span>{seat.row}{seat.number}</span>
                    <button
                      type="button"
                      onClick={() => toggleSeat(seat)}
                      className="text-[#8A8A90] hover:text-[#EDEDED] cursor-pointer"
                      title="Remove seat"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={clearSeats}
                  className="p-1 text-[#8A8A90] hover:text-[#EDEDED] cursor-pointer"
                  title="Clear all"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Price & Checkout Action */}
          <div className="flex items-center justify-between sm:justify-end gap-5 w-full sm:w-auto">
            <div className="text-right">
              <p className="text-[11px] text-[#8A8A90]">{t('total')}</p>
              <p className="text-lg font-medium text-[#EDEDED] tabular-nums">
                {formatPrice(totalAmount, language)}
              </p>
            </div>

            <Button
              variant="accent"
              size="md"
              onClick={onProceedToCheckout}
              disabled={selectedSeats.length === 0}
            >
              {t('continue_to_checkout')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo } from 'react';
import { useBookingStore } from '../../store/useBookingStore';
import { useT } from '../../i18n/useT';
import { formatPrice } from '../../lib/money';
import { Button, Panel } from '../../ui';

export const SeatViewBar: React.FC = () => {
  const { language } = useT();
  const { activeSeat, returnToOverview, bookCurrentSeat, addAnotherSeat, selectedSeats } =
    useBookingStore();

  const seatLine = useMemo(() => {
    if (!activeSeat) return '';
    let blockText = '';
    const rawBlock = activeSeat.blockLabel || activeSeat.blockId || '';
    if (rawBlock) {
      if (rawBlock.toLowerCase().startsWith('block ')) {
        blockText = rawBlock;
      } else if (rawBlock.includes('_b')) {
        const parts = rawBlock.split('_b');
        const prefix = parts[0].split('_')[0].toUpperCase();
        blockText = `Block ${prefix}${parts[1]}`;
      } else {
        blockText = `Block ${rawBlock}`;
      }
    } else if (activeSeat.standName?.toLowerCase().includes('pavilion')) {
      blockText = 'Block P1';
    }

    const tierLabel = activeSeat.tier ? ` · ${activeSeat.tier}` : '';
    const base = blockText
      ? `${blockText} · Row ${activeSeat.row} · Seat ${activeSeat.number}`
      : `Row ${activeSeat.row} · Seat ${activeSeat.number}`;

    return `${base}${tierLabel}`;
  }, [activeSeat]);

  if (!activeSeat) return null;

  return (
    <div className="absolute bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-40 w-full max-w-[780px] px-3 sm:px-4 pointer-events-auto animate-fadeIn select-none flex justify-center">
      <Panel className="w-full sm:w-auto px-4 sm:px-5 py-3 rounded-[14px] md:rounded-full bg-[#111113]/95 backdrop-blur-md flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 md:gap-6">
        {/* Left: Seat name + muted tier/row + tabular price */}
        <div className="flex items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-[#EDEDED] truncate">
                {activeSeat.sectionName}
              </span>
              {activeSeat.isRestrictedView && (
                <span className="text-[11px] text-[#8A8A90] whitespace-nowrap">
                  {language === 'ne' ? 'सीमित दृश्य' : 'Restricted view'}
                </span>
              )}
            </div>
            <p className="text-xs text-[#8A8A90] tabular-nums truncate mt-0.5">{seatLine}</p>
          </div>

          <span className="text-base sm:text-lg font-medium text-[#F5B335] tabular-nums whitespace-nowrap shrink-0 md:pl-4 md:border-l md:border-white/[0.08]">
            {formatPrice(activeSeat.priceNPR, language)}
          </span>
        </div>

        {/* Right: Ghost buttons + single filled amber CTA */}
        <div className="grid grid-cols-3 md:flex items-center gap-2 shrink-0">
          <Button variant="ghost" size="sm" onClick={returnToOverview} className="w-full md:w-auto">
            {language === 'ne' ? 'अन्य सिट' : 'Other seats'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={addAnotherSeat}
            disabled={selectedSeats.length >= 8}
            className="w-full md:w-auto"
          >
            {selectedSeats.length >= 8
              ? language === 'ne'
                ? 'सीमा (८)'
                : 'Limit (8)'
              : language === 'ne'
                ? 'थप्नुहोस्'
                : 'Add seat'}
          </Button>

          <Button
            variant="accent"
            size="sm"
            onClick={bookCurrentSeat}
            className="w-full md:w-auto"
          >
            {language === 'ne' ? 'बुक गर्नुहोस्' : 'Book this seat'}
          </Button>
        </div>
      </Panel>
    </div>
  );
};

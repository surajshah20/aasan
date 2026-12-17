import React, { useMemo } from 'react';
import { useBookingStore, getSeatId } from '../../store/useBookingStore';
import { useT } from '../../i18n/useT';
import { formatPrice } from '../../lib/money';
import { computeSeatSightline } from '../../lib/sightline';
import { Button, Panel } from '../../ui';

export const SeatViewBar: React.FC = () => {
  const { language } = useT();
  const { activeSeat, returnToOverview, bookCurrentSeat, addAnotherSeat, selectedSeats } =
    useBookingStore();

  const { effectiveSeats, totalNPR, seatLine, telemetryLine } = useMemo(() => {
    if (!activeSeat) {
      return { effectiveSeats: [], totalNPR: 0, seatLine: '', telemetryLine: '' };
    }

    const activeId = getSeatId(activeSeat);
    const activeAlreadyInList = selectedSeats.some((s) => getSeatId(s) === activeId);
    const list = activeAlreadyInList
      ? selectedSeats
      : [
          ...selectedSeats,
          {
            sectionId: activeSeat.sectionId,
            row: activeSeat.row,
            number: activeSeat.number,
            priceNPR: activeSeat.priceNPR,
            tier: activeSeat.tier,
            isRestrictedView: activeSeat.isRestrictedView,
            blockId: activeSeat.blockId,
            blockLabel: activeSeat.blockLabel,
            standId: activeSeat.standId,
            standName: activeSeat.standName,
          },
        ];

    const total = list.reduce((sum, s) => sum + s.priceNPR, 0);

    const formatBlock = (s: { blockLabel?: string; blockId?: string; standName?: string }) => {
      const rawBlock = s.blockLabel || s.blockId || '';
      if (rawBlock) {
        if (rawBlock.toLowerCase().startsWith('block ')) return rawBlock;
        if (rawBlock.includes('_b')) {
          const parts = rawBlock.split('_b');
          const prefix = parts[0].split('_')[0].toUpperCase();
          return `Block ${prefix}${parts[1]}`;
        }
        return `Block ${rawBlock}`;
      }
      if (s.standName?.toLowerCase().includes('pavilion')) return 'Block P1';
      return '';
    };

    const tierLabel = activeSeat.tier ? ` · ${activeSeat.tier}` : '';
    let line = '';
    if (list.length === 1) {
      const blockText = formatBlock(activeSeat);
      const base = blockText
        ? `${blockText} · Row ${activeSeat.row} · Seat ${activeSeat.number}`
        : `Row ${activeSeat.row} · Seat ${activeSeat.number}`;
      line = `${base}${tierLabel}`;
    } else {
      const labels = list.map((s) => {
        const b = formatBlock(s).replace(/^Block\s+/i, '');
        return b ? `${b} · ${s.row}${s.number}` : `${s.row}${s.number}`;
      });
      line = `${list.length} seats: ${labels.join(', ')}`;
    }

    const metrics = computeSeatSightline(activeSeat.cameraPosition, activeSeat.cameraTarget);
    const isCinema = activeSeat.cameraTarget[2] < -5;
    const targetWord = isCinema
      ? language === 'ne'
        ? 'पर्दा'
        : 'screen'
      : language === 'ne'
        ? 'पिच'
        : 'pitch';
    const angleText =
      Math.abs(metrics.angleDeg) < 0.6
        ? language === 'ne'
          ? '०° स्तर'
          : '0° level'
        : `${metrics.angleDeg > 0 ? '+' : ''}${metrics.angleDeg.toFixed(1)}°`;
    const telemetry = `${metrics.distanceM.toFixed(1)} m to ${targetWord} · ${angleText}`;

    return {
      effectiveSeats: list,
      totalNPR: total,
      seatLine: line,
      telemetryLine: telemetry,
    };
  }, [activeSeat, selectedSeats, language]);

  if (!activeSeat) return null;

  const seatCount = effectiveSeats.length;
  const bookLabel =
    seatCount > 1
      ? language === 'ne'
        ? `${seatCount} सिट बुक`
        : `Book ${seatCount} seats`
      : language === 'ne'
        ? 'बुक गर्नुहोस्'
        : 'Book this seat';

  return (
    <div className="absolute bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-40 w-full max-w-[820px] px-3 sm:px-4 pointer-events-auto animate-fadeIn select-none flex justify-center">
      <Panel className="w-full sm:w-auto px-4 sm:px-5 py-3 rounded-[14px] md:rounded-full bg-[#111113]/95 backdrop-blur-md flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 md:gap-6">
        {/* Left: Seat name + all selected seats + real sightline telemetry + total tabular price */}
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
            <p className="text-xs text-[#EDEDED]/85 tabular-nums truncate mt-0.5">{seatLine}</p>
            <p className="font-mono text-[11px] text-[#8A8A90] tabular-nums truncate mt-0.5">
              {telemetryLine}
            </p>
          </div>

          <span className="text-base sm:text-lg font-medium text-[#F5B335] tabular-nums whitespace-nowrap shrink-0 md:pl-4 md:border-l md:border-white/[0.08]">
            {formatPrice(totalNPR, language)}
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
            {bookLabel}
          </Button>
        </div>
      </Panel>
    </div>
  );
};

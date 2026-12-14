import React, { useMemo, useState } from 'react';
import { Section, VenueType } from '../../types';
import { useBookingStore, getSeatId } from '../../store/useBookingStore';
import { useT } from '../../i18n/useT';
import { ChevronRight, ArrowLeft, Check, X } from 'lucide-react';
import { buildStadiumDrillDownData } from './stadiumDrillDownData';
import { Button, Panel, Row } from '../../ui';

interface VenueMap2DProps {
  type: VenueType;
  sections: Section[];
  onSelectSection: (sectionId: string) => void;
}

export const VenueMap2D: React.FC<VenueMap2DProps> = ({
  type,
  sections,
  onSelectSection,
}) => {
  const { t, language } = useT();
  const {
    activeSectionId,
    hoveredSectionId,
    setHoveredSection,
    stadiumLevel,
    selectedStandId,
    selectedBlockId,
    selectStand,
    selectBlock,
    drillBack,
    selectedSeats,
    toggleSeat,
    getSoldSeatKeys,
    maxSeats,
  } = useBookingStore();

  const [announcement, setAnnouncement] = useState<string>('');
  const soldKeys = useMemo(() => getSoldSeatKeys(), [getSoldSeatKeys]);

  const { stands, standsMap, blocksMap, lowerSeatsData, upperSeatsData } = useMemo(() => {
    return buildStadiumDrillDownData(sections, soldKeys);
  }, [sections, soldKeys]);

  const allSeats = useMemo(() => {
    return [...lowerSeatsData, ...upperSeatsData];
  }, [lowerSeatsData, upperSeatsData]);

  if (type === 'cinema') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-4 select-none">
        {/* Minimal Screen Indicator */}
        <div className="w-full max-w-md mb-8 flex flex-col items-center">
          <div className="w-4/5 h-[2px] bg-white/25 rounded-full mb-2" />
          <span className="text-[11px] text-[#8A8A90] tracking-wider uppercase">
            {t('screen_this_way')}
          </span>
        </div>

        {/* 2D Cinema Tiers */}
        <div className="w-full max-w-lg space-y-3">
          {sections.map((section) => {
            const isSelected = activeSectionId === section.id;
            const isHovered = hoveredSectionId === section.id;

            return (
              <Panel
                key={section.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectSection(section.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSection(section.id);
                  }
                }}
                onMouseEnter={() => setHoveredSection(section.id)}
                onMouseLeave={() => setHoveredSection(null)}
                className={`p-4 cursor-pointer transition-colors duration-150 ${
                  isSelected
                    ? 'bg-[#17171A] border-[#F5B335]/60'
                    : isHovered
                    ? 'bg-[#17171A] border-white/20'
                    : 'hover:bg-[#17171A]'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-[#EDEDED]">
                      {section.name[language]}
                    </span>
                    <span className="text-xs text-[#8A8A90]">{section.tier}</span>
                  </div>
                  <span className="text-sm font-medium text-[#EDEDED] tabular-nums">
                    NPR {section.priceNPR}
                  </span>
                </div>

                <div className="space-y-1.5 opacity-80">
                  {Array.from({ length: Math.min(section.rows, 3) }).map((_, rIdx) => (
                    <div key={rIdx} className="flex justify-center items-center gap-1">
                      {Array.from({ length: 14 }).map((_, sIdx) => (
                        <div
                          key={sIdx}
                          className={`w-3 h-2 rounded-t-[2px] ${sIdx === 7 ? 'mr-3' : ''} ${
                            isSelected
                              ? 'bg-[#F5B335]'
                              : isHovered
                              ? 'bg-[#EDEDED]/50'
                              : 'bg-[#3A3A40]'
                          }`}
                        />
                      ))}
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-[#8A8A90]">
                  <span>
                    {section.rows} rows · {section.seatsPerRow} seats/row
                  </span>
                  <span>Select seats →</span>
                </div>
              </Panel>
            );
          })}
        </div>
      </div>
    );
  }

  // ─── STADIUM 2D / ACCESSIBLE MODE ───
  const currentStand = selectedStandId ? standsMap.get(selectedStandId) : null;
  const currentBlock = selectedBlockId ? blocksMap.get(selectedBlockId) : null;

  return (
    <div className="w-full max-w-[1200px] mx-auto p-4 select-none">
      {/* Breadcrumb */}
      <nav aria-label="Stadium Breadcrumb" className="mb-5 flex items-center gap-1.5 text-xs">
        {stadiumLevel !== 'overview' && (
          <button
            type="button"
            onClick={drillBack}
            className="p-1 rounded-[8px] text-[#8A8A90] hover:text-[#EDEDED] hover:bg-[#17171A] transition-colors mr-1 cursor-pointer"
            title="Go back"
            aria-label="Go back"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => selectStand(null)}
          className={`transition-colors cursor-pointer ${
            stadiumLevel === 'overview' ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90] hover:text-[#EDEDED]'
          }`}
        >
          Stadium
        </button>
        {currentStand && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-white/20" />
            <button
              type="button"
              onClick={() => selectBlock(null)}
              className={`transition-colors cursor-pointer ${
                stadiumLevel === 'stand' ? 'text-[#EDEDED] font-medium' : 'text-[#8A8A90] hover:text-[#EDEDED]'
              }`}
            >
              {currentStand.nameEn}
            </button>
          </>
        )}
        {currentBlock && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-white/20" />
            <span className="text-[#EDEDED] font-medium">Block {currentBlock.label}</span>
          </>
        )}
      </nav>

      {/* LEVEL 1 (Overview): Clean Stand Rows */}
      {stadiumLevel === 'overview' && (
        <div>
          <h2 className="text-base font-medium text-[#EDEDED] mb-1">Select a stand</h2>
          <p className="text-xs text-[#8A8A90] mb-4">
            16 stadium sections around TU Cricket Ground.
          </p>
          <div className="border-t border-white/[0.08]">
            {stands.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => selectStand(st.id)}
                className="w-full text-left"
              >
                <Row interactive className="py-3.5 px-2">
                  <div>
                    <p className="text-sm font-medium text-[#EDEDED]">{st.nameEn}</p>
                    <p className="text-xs text-[#8A8A90] mt-0.5">
                      {st.blocks.length} blocks · {st.tierType}
                    </p>
                  </div>
                  <span className="text-sm text-[#EDEDED] tabular-nums shrink-0">
                    NPR {st.priceNPR}
                  </span>
                </Row>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* LEVEL 2 (Stand View): Blocks inside the Stand */}
      {stadiumLevel === 'stand' && currentStand && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-medium text-[#EDEDED]">{currentStand.nameEn}</h2>
              <p className="text-xs text-[#8A8A90]">
                Select a block · NPR {currentStand.priceNPR} · {currentStand.tierType}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {currentStand.blocks.map((blk) => {
              const ratio = blk.availableSeats / (blk.totalSeats || 1);
              const statusText = ratio <= 0.1 ? 'Sold out' : ratio <= 0.4 ? 'Few left' : 'Available';

              return (
                <button
                  key={blk.id}
                  type="button"
                  onClick={() => selectBlock(blk.id)}
                  className="text-left p-3.5 rounded-[14px] border border-white/[0.08] bg-[#111113] hover:bg-[#17171A] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-[#EDEDED]">Block {blk.label}</span>
                    <span className="text-[11px] text-[#8A8A90]">{statusText}</span>
                  </div>
                  <p className="text-xs text-[#8A8A90] tabular-nums">
                    Rows {blk.rowStart}-{blk.rowEnd}
                  </p>
                  <p className="text-xs text-[#EDEDED] tabular-nums mt-1">
                    {blk.availableSeats} / {blk.totalSeats} seats
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* LEVEL 3 (Block View): Tappable Accessible Seats Grid */}
      {stadiumLevel === 'block' && currentBlock && (
        <div role="region" aria-label={`Block ${currentBlock.label} Seats`}>
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {announcement}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-medium text-[#EDEDED]">
                Block {currentBlock.label} · {currentBlock.standName}
              </h2>
              <p className="text-xs text-[#8A8A90] tabular-nums mt-0.5">
                NPR {currentBlock.priceNPR} · Rows {currentBlock.rowStart}-{currentBlock.rowEnd} · Up to {maxSeats} seats
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const availableInBlock = allSeats.filter(
                  (s) => s.blockId === currentBlock.id && !soldKeys.includes(`${s.row}-${s.number}`)
                );
                const unselected = availableInBlock.filter(
                  (s) => !selectedSeats.some((sel) => getSeatId(sel) === getSeatId(s))
                );
                const toPick = unselected.slice(0, Math.min(2, maxSeats - selectedSeats.length));
                toPick.forEach((seat) => {
                  toggleSeat({
                    sectionId: seat.sectionId,
                    standId: seat.standId,
                    standName: seat.standName,
                    blockId: seat.blockId,
                    blockLabel: seat.blockLabel,
                    row: seat.row,
                    number: seat.number,
                    priceNPR: seat.priceNPR,
                    tier: seat.tier,
                  });
                });
                if (toPick.length > 0) {
                  setAnnouncement(`Selected ${toPick.length} best available seats in Block ${currentBlock.label}.`);
                }
              }}
            >
              {language === 'ne' ? 'उत्कृष्ट २ सिट' : 'Best available (2)'}
            </Button>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#8A8A90] mb-4">
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-[4px] bg-[#3A3A40] border border-white/[0.08]" />
              <span>Available</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-[4px] bg-[#F5B335] text-[#0A0A0B] flex items-center justify-center">
                <Check className="w-3 h-3" />
              </div>
              <span className="text-[#EDEDED]">Selected</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded-[4px] bg-[#1A1A1E] border border-white/[0.06] flex items-center justify-center">
                <X className="w-2.5 h-2.5 text-[#8A8A90]/40" />
              </div>
              <span>Sold</span>
            </div>
          </div>

          {/* Seat Grid */}
          <Panel role="grid" aria-label={`Block ${currentBlock.label} Seats Grid`} className="p-4 space-y-2.5">
            {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'P']
              .filter((r) => r >= currentBlock.rowStart && r <= currentBlock.rowEnd)
              .map((rowLetter) => {
                const rowSeats = allSeats.filter(
                  (s) => s.blockId === currentBlock.id && s.row === rowLetter
                );
                if (rowSeats.length === 0) return null;

                return (
                  <div key={rowLetter} role="row" className="flex items-center gap-2">
                    <span className="w-6 text-xs text-[#8A8A90] text-right tabular-nums select-none">
                      {rowLetter}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                      {rowSeats.map((seat) => {
                        const seatKey = `${seat.row}-${seat.number}`;
                        const isSold = soldKeys.includes(seatKey);
                        const isSelected = selectedSeats.some(
                          (sel) => getSeatId(sel) === getSeatId(seat)
                        );
                        const ariaLabel = `Row ${seat.row}, seat ${seat.number}, ${
                          isSold ? 'sold' : isSelected ? 'selected' : 'available'
                        }, NPR ${seat.priceNPR}`;

                        return (
                          <button
                            key={seat.instanceId}
                            type="button"
                            role="gridcell"
                            tabIndex={isSold ? -1 : 0}
                            disabled={isSold}
                            aria-selected={isSelected}
                            aria-label={ariaLabel}
                            onClick={() => {
                              const outcome = toggleSeat({
                                sectionId: seat.sectionId,
                                standId: seat.standId,
                                standName: seat.standName,
                                blockId: seat.blockId,
                                blockLabel: seat.blockLabel,
                                row: seat.row,
                                number: seat.number,
                                priceNPR: seat.priceNPR,
                                tier: seat.tier,
                              });
                              setAnnouncement(
                                isSelected
                                  ? `Row ${seat.row}, seat ${seat.number} removed`
                                  : outcome.success
                                  ? `Row ${seat.row}, seat ${seat.number}, ${seat.tier}, NPR ${seat.priceNPR}, selected`
                                  : `Seat limit of ${maxSeats} reached.`
                              );
                            }}
                            className={`w-7 h-7 rounded-[6px] text-[10px] tabular-nums transition-colors flex items-center justify-center cursor-pointer focus:ring-1 focus:ring-[#F5B335] focus:outline-none ${
                              isSelected
                                ? 'bg-[#F5B335] text-[#0A0A0B] font-medium'
                                : isSold
                                ? 'bg-[#1A1A1E] border border-white/[0.04] text-[#8A8A90]/30 cursor-not-allowed'
                                : 'bg-[#3A3A40] hover:bg-[#52525B] text-[#EDEDED] border border-white/[0.08]'
                            }`}
                            title={ariaLabel}
                          >
                            {isSelected ? (
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            ) : isSold ? (
                              <X className="w-2.5 h-2.5" />
                            ) : (
                              seat.number
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </Panel>
        </div>
      )}
    </div>
  );
};

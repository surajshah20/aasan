import React from 'react';
import { useT } from '../i18n/useT';
import { useBookingStore } from '../store/useBookingStore';

export const Footer: React.FC = () => {
  const { language, toggleLanguage } = useT();
  const { isLiteMode, toggleLiteMode } = useBookingStore();

  return (
    <footer className="w-full border-t border-white/[0.08] bg-[#0A0A0B] py-10 px-4 sm:px-6 text-xs text-[#9A9AA2]">
      <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img src="/brand/symbol.svg" alt="Aasan" className="w-4 h-4 object-contain" />
          <span className="text-[#EDEDED] font-medium">Aasan</span>
          <span className="text-white/[0.12]">·</span>
          <span>
            {language === 'ne'
              ? 'नेपालको ३D सिट पूर्वावलोकन टिकटिङ'
              : '3D seat preview ticketing for Nepal'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={toggleLiteMode}
            className="hover:text-[#EDEDED] transition-colors duration-150 cursor-pointer"
          >
            {isLiteMode
              ? language === 'ne'
                ? '३D दृश्य'
                : '3D view'
              : language === 'ne'
              ? '२D पहुँचयोग्य दृश्य'
              : '2D accessible view'}
          </button>
          <span className="text-white/[0.12]">·</span>
          <button
            type="button"
            onClick={toggleLanguage}
            className="hover:text-[#EDEDED] transition-colors duration-150 cursor-pointer"
          >
            {language === 'ne' ? 'English' : 'नेपाली'}
          </button>
          <span className="text-white/[0.12]">·</span>
          <span className="text-xs text-[#9A9AA2]">
            {language === 'ne'
              ? 'डेमो अवधारणा · कुनै पनि स्थानसँग आबद्ध छैन'
              : 'Demo concept · Not affiliated with any venue'}
          </span>
          <span className="text-white/[0.12]">·</span>
          <span className="text-xs text-[#9A9AA2]">
            CC0 HDRIs by Poly Haven
          </span>
        </div>
      </div>
    </footer>
  );
};

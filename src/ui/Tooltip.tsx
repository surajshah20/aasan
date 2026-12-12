import React from 'react';
import { cn } from './Button';

export interface TooltipProps {
  label: string;
  price?: string;
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({ label, price, className }) => {
  return (
    <div
      className={cn(
        'pointer-events-none inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111113]/95 border border-white/[0.1] text-xs text-[#EDEDED] backdrop-blur-md whitespace-nowrap animate-fadeIn',
        className
      )}
    >
      <span>{label}</span>
      {price && (
        <span className="px-2 py-0.5 rounded-full bg-[#F5B335] text-[#0A0A0B] font-medium tabular-nums text-[11px]">
          {price}
        </span>
      )}
    </div>
  );
};

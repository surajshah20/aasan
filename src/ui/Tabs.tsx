import React from 'react';
import { cn } from './Button';

export interface TabOption {
  value: string;
  label: string;
}

export interface TabsProps {
  options: TabOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({ options, value, onChange, className }) => {
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex items-center p-0.5 rounded-[8px] bg-[#111113] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'px-3 py-1.5 rounded-[6px] text-sm font-medium transition-colors duration-150 ease-studio whitespace-nowrap cursor-pointer',
              active
                ? 'bg-[#17171A] text-[#EDEDED]'
                : 'text-[#9A9AA2] hover:text-[#EDEDED]'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};

import React from 'react';
import { cn } from './Button';

export interface PillProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'accent' | 'muted';
}

export const Pill: React.FC<PillProps> = ({ className, variant = 'default', children, ...props }) => {
  const variants = {
    default: 'bg-[#111113]/90 text-[#EDEDED] border border-white/[0.08]',
    accent: 'bg-[#F5B335] text-[#0A0A0B] border border-[#F5B335] font-medium tabular-nums',
    muted: 'bg-[#17171A] text-[#8A8A90] border border-white/[0.08]',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs leading-none backdrop-blur-md transition-colors duration-150 ease-studio',
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

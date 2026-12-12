import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'accent' | 'solid' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  pill?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', pill = false, type = 'button', ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-1.5 font-medium transition-all duration-150 ease-studio focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5B335] disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none whitespace-nowrap active:scale-[0.98]';

    const variants = {
      accent: 'bg-[#F5B335] text-[#0A0A0B] hover:bg-[#f7be52]',
      solid: 'bg-[#EDEDED] text-[#0A0A0B] hover:bg-white',
      secondary:
        'bg-[#17171A] text-[#EDEDED] border border-white/[0.08] hover:border-white/[0.16] hover:bg-[#1e1e22]',
      ghost: 'bg-transparent text-[#8A8A90] hover:text-[#EDEDED] hover:bg-white/[0.05]',
    };

    const sizes = {
      sm: 'h-8 px-3 text-xs',
      md: 'h-10 px-4 text-sm',
      lg: 'h-11 px-5 text-sm',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(base, variants[variant], sizes[size], pill ? 'rounded-full' : 'rounded-[8px]', className)}
        {...props}
      />
    );
  }
);

Button.displayName = 'Button';

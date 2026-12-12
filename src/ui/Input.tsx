import React from 'react';
import { cn } from './Button';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'w-full h-10 px-3.5 rounded-[8px] bg-[#111113] border text-sm text-[#EDEDED] placeholder-[#8A8A90] transition-colors duration-150 ease-studio focus:outline-none',
          error
            ? 'border-[#F5B335] focus:border-[#F5B335]'
            : 'border-white/[0.08] focus:border-white/[0.24]',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';

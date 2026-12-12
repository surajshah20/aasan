import React from 'react';
import { cn } from './Button';

export interface RowProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export const Row: React.FC<RowProps> = ({ className, interactive = false, children, ...props }) => {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 border-b border-white/[0.08] transition-colors duration-150 ease-studio',
        interactive && 'hover:bg-[#17171A] cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

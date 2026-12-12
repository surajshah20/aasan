import React from 'react';
import { cn } from './Button';

export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  raised?: boolean;
}

export const Panel: React.FC<PanelProps> = ({ className, raised = false, children, ...props }) => {
  return (
    <div
      className={cn(
        'rounded-[14px] border border-white/[0.08] transition-colors duration-150 ease-studio',
        raised ? 'bg-[#17171A]' : 'bg-[#111113]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

import React from 'react';

export interface HyphenEmptyStateProps {
  icon?: React.ReactNode;
  kicker?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  codeCommand?: string;
  className?: string;
}

export const HyphenEmptyState: React.FC<HyphenEmptyStateProps> = ({
  icon,
  kicker,
  title,
  description,
  action,
  codeCommand,
  className = '',
}) => {
  return (
    <div
      className={` rounded-lg bg-element/10 text-center p-5 select-none ${className}`}
    >
      {icon && <div className="flex justify-center text-text-secondary/70 mb-2">{icon}</div>}
      
      {kicker && (
        <span className="text-[11px] font-mono text-[#f05a28] tracking-widest lowercase block mb-2">
          {kicker}
        </span>
      )}

      {title && (
        <div className="font-semibold text-text-primary text-[12px] leading-snug">
          {title}
        </div>
      )}

      {description && (
        <div className="text-[11px] text-text-secondary mt-1 leading-relaxed max-w-sm mx-auto">
          {description}
        </div>
      )}

      {codeCommand && (
        <div className="mt-2.5">
          <code className="inline-block px-2.5 py-1 rounded bg-element text-[10.5px] font-mono text-text-primary">
            {codeCommand}
          </code>
        </div>
      )}

      {action && <div className="mt-3.5 flex justify-center">{action}</div>}
    </div>
  );
};

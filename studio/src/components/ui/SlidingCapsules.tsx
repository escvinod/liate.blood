import React, { useRef, useState, useEffect } from 'react';

export interface CapsuleOption<T extends string> {
  id: T;
  label: string | React.ReactNode;
}

interface SlidingCapsulesProps<T extends string> {
  options: CapsuleOption<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'pill' | 'underline' | 'flush' | 'tabcap';
  fullWidth?: boolean;
  borderless?: boolean;
}

export function SlidingCapsules<T extends string>({
  options,
  activeId,
  onChange,
  className = '',
  size = 'sm',
  variant = 'pill',
  fullWidth = false,
  borderless = true,
}: SlidingCapsulesProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [sliderStyle, setSliderStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

  const updateSlider = () => {
    const el = buttonRefs.current[activeId];
    if (el) {
      setSliderStyle({
        left: el.offsetLeft,
        width: el.offsetWidth,
        opacity: 1,
      });
    } else {
      setSliderStyle((prev) => ({
        ...prev,
        opacity: 0,
      }));
    }
  };

  useEffect(() => {
    updateSlider();
    const raf1 = requestAnimationFrame(updateSlider);
    const timer = setTimeout(updateSlider, 50);
    return () => {
      cancelAnimationFrame(raf1);
      clearTimeout(timer);
    };
  }, [activeId, options]);

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center select-none whitespace-nowrap ${
 fullWidth ? 'w-full flex' : ''
 } ${
 variant === 'pill'
 ? borderless
 ? 'p-0.5 rounded bg-element/40'
 : 'p-0.5 rounded bg-element/40 '
 : variant === 'flush'
 ? 'p-0.5 rounded bg-element/30'
 : variant === 'tabcap'
 ? 'h-full flex items-center gap-0.5'
 : 'bg-transparent'
 } ${className}`}
    >
      {variant === 'tabcap' ? (
        <div
          style={{
            left: `${sliderStyle.left}px`,
            width: `${sliderStyle.width}px`,
            opacity: sliderStyle.opacity,
          }}
          className="absolute top-1 bottom-0 rounded-t bg-element/30 border-b-2 border-[#EDEDED] transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] pointer-events-none"
        />
      ) : variant === 'underline' ? (
        <div
          style={{
            left: `${sliderStyle.left}px`,
            width: `${sliderStyle.width}px`,
            opacity: sliderStyle.opacity,
          }}
          className="absolute bottom-0 h-[2px] bg-[#EDEDED] transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] pointer-events-none rounded"
        />
      ) : (
        <div
          style={{
            left: `${sliderStyle.left}px`,
            width: `${sliderStyle.width}px`,
            opacity: sliderStyle.opacity,
          }}
          className="absolute top-0.5 bottom-0.5 rounded-[3px] bg-element transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] pointer-events-none"
        />
      )}

      {options.map((opt) => {
        const isActive = opt.id === activeId;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              buttonRefs.current[opt.id] = el;
            }}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`relative z-10 flex items-center justify-center whitespace-nowrap transition-colors duration-150 cursor-pointer focus:outline-none ${
              fullWidth ? 'flex-1' : ''
            } ${
              variant === 'tabcap'
                ? 'px-3 py-1.5 rounded-t font-medium text-xs'
                : size === 'sm'
                ? 'h-5.5 px-2 font-mono text-[10px]'
                : size === 'md'
                ? 'h-6 px-2.5 font-mono text-[10.5px]'
                : 'h-7.5 px-3 text-xs font-medium'
            } ${
              isActive
                ? 'text-text-primary font-semibold'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

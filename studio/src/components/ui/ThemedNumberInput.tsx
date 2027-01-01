import React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import ArrowUp01Icon from '@hugeicons/core-free-icons/ArrowUp01Icon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';

interface ThemedNumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export const ThemedNumberInput: React.FC<ThemedNumberInputProps> = ({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  placeholder,
  className = '',
  disabled = false,
}) => {
  const handleIncrement = () => {
    if (disabled) return;
    const next = (value || 0) + step;
    if (max !== undefined && next > max) return;
    onChange(next);
  };

  const handleDecrement = () => {
    if (disabled) return;
    const next = (value || 0) - step;
    if (min !== undefined && next < min) return;
    onChange(next);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      onChange(0);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!isNaN(parsed)) {
      if (min !== undefined && parsed < min) {
        onChange(min);
      } else if (max !== undefined && parsed > max) {
        onChange(max);
      } else {
        onChange(parsed);
      }
    }
  };

  return (
    <div
      className={`relative flex items-center bg-element/40 rounded transition overflow-hidden group ${className}`}
    >
      <input
        type="number"
        value={value}
        onChange={handleChange}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full bg-transparent px-3 py-1.5 font-mono text-xs text-text-primary focus:outline-none border-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none pr-6 select-text"
      />

      <div className="absolute right-0.5 inset-y-0.5 flex flex-col justify-center gap-0.5 border-l border-border/30 pl-0.5 pr-0.5 bg-element/30 rounded-r">
        <button
          type="button"
          onClick={handleIncrement}
          disabled={disabled || (max !== undefined && value >= max)}
          tabIndex={-1}
          className="h-3 w-4 flex items-center justify-center rounded-[2px] text-text-secondary hover:text-text-primary hover:bg-element-hover active:bg-element-hover/80 transition disabled:opacity-20 cursor-pointer"
          title="Increment"
        >
          <HugeiconsIcon icon={ArrowUp01Icon} size={9} />
        </button>
        <button
          type="button"
          onClick={handleDecrement}
          disabled={disabled || (min !== undefined && value <= min)}
          tabIndex={-1}
          className="h-3 w-4 flex items-center justify-center rounded-[2px] text-text-secondary hover:text-text-primary hover:bg-element-hover active:bg-element-hover/80 transition disabled:opacity-20 cursor-pointer"
          title="Decrement"
        >
          <HugeiconsIcon icon={ArrowDown01Icon} size={9} />
        </button>
      </div>
    </div>
  );
};

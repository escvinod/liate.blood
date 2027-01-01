import React, { useState } from 'react';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useDismiss,
  useFloating,
  useInteractions,
} from '@floating-ui/react';
import { HugeiconsIcon } from '@hugeicons/react';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';

export interface ThemeSelectOption {
  value: string;
  label: string;
}

interface ThemeSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ThemeSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  className?: string;
}

export const ThemeSelect: React.FC<ThemeSelectProps> = ({
  value,
  onChange,
  options,
  placeholder,
  searchable = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const floating = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip(),
      shift({ padding: 8 }),
      size({
        apply({ rects, elements }) {
          Object.assign(elements.floating.style, {
            minWidth: `${rects.reference.width}px`,
          });
        },
      }),
    ],
  });
  const dismiss = useDismiss(floating.context);
  const interactions = useInteractions([dismiss]);

  const selected = options.find((o) => o.value === value);
  const visible =
    searchable && query.trim()
      ? options.filter(
          (o) =>
            o.label.toLowerCase().includes(query.trim().toLowerCase()) ||
            o.value.toLowerCase().includes(query.trim().toLowerCase())
        )
      : options;

  return (
    <>
      <button
        ref={floating.refs.setReference}
        type="button"
        {...interactions.getReferenceProps({
          onClick: () => {
            setQuery('');
            setOpen((v) => !v);
          },
        })}
        className={`h-7 px-2.5 rounded-md bg-element hover:bg-element-hover text-[11px] text-text-primary flex items-center justify-between gap-2 transition cursor-pointer outline-none focus:outline-none ${className}`}
      >
        <span className={`truncate ${selected ? '' : 'text-text-secondary'}`}>
          {selected?.label ?? placeholder ?? value}
        </span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={11}
          className={`text-text-secondary shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <FloatingPortal>
          <div
            ref={floating.refs.setFloating}
            style={floating.floatingStyles}
            {...interactions.getFloatingProps()}
            className="bg-panel border border-border rounded-lg p-1 shadow-xl z-[120] flex flex-col gap-0.5 select-none max-h-72 overflow-hidden"
          >
            {searchable && (
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter..."
                className="w-full h-6.5 px-2 mb-0.5 rounded bg-element text-[11px] text-text-primary placeholder:text-text-secondary/55 focus:outline-none shrink-0"
              />
            )}
            <div className="overflow-y-auto flex flex-col gap-0.5 max-h-56">
              {visible.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full h-7 shrink-0 px-2 rounded-md flex items-center text-left text-[11px] font-mono transition cursor-pointer outline-none focus:outline-none ${
                      active
                        ? 'bg-element-hover text-text-primary font-medium'
                        : 'text-text-secondary hover:bg-element hover:text-text-primary'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
              {visible.length === 0 && (
                <div className="px-2 py-2 text-[10.5px] text-text-secondary text-center">
                  No matches
                </div>
              )}
            </div>
          </div>
        </FloatingPortal>
      )}
    </>
  );
};

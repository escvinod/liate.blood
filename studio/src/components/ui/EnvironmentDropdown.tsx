import React, { useState, useRef, useEffect } from 'react';
import { useStudioStore } from '../../store/studioStore';
import { HugeiconsIcon } from '@hugeicons/react';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import ServerIcon from '@hugeicons/core-free-icons/ServerIcon';

interface EnvironmentDropdownProps {
  dropUp?: boolean;
  size?: 'sm' | 'md';
}

export const EnvironmentDropdown: React.FC<EnvironmentDropdownProps> = ({
  dropUp = false,
  size = 'sm',
}) => {
  const { runtimeStatus } = useStudioStore();
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div className="relative inline-block text-xs" ref={ref}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`${
 size === 'sm' ? 'h-5 px-1.5 text-[10px] gap-1.5' : 'h-7 px-2.5 text-[11px] gap-2'
 } rounded bg-element/40 hover:bg-element flex items-center text-text-secondary hover:text-text-primary transition cursor-pointer`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            runtimeStatus.connected ? 'bg-status-success animate-pulse' : 'bg-status-error'
          }`}
        />
        <span className="font-mono truncate max-w-[150px]">
          {runtimeStatus.connected ? 'liate.blood :7071' : 'Runtime Offline'}
        </span>
        <HugeiconsIcon icon={ArrowDown01Icon} size={size === 'sm' ? 9 : 10} className="text-text-secondary shrink-0" />
      </button>

      {isOpen && (
        <div
          style={{ backgroundColor: '#202020' }}
          className={`absolute ${
 dropUp ? 'bottom-full mb-1 left-0' : 'top-full mt-1 right-0'
 } w-56 bg-panel rounded-md p-2 z-50 text-xs shadow-none space-y-1.5`}
        >
          <div className="flex items-center justify-between pb-1 border-b border-border/40">
            <span className="font-semibold text-text-secondary text-[10px] uppercase tracking-wider flex items-center gap-1.5">
              <HugeiconsIcon icon={ServerIcon} size={11} />
              Liate Runtime
            </span>
            <span
              className={`text-[8.5px] px-1.5 py-0.2 rounded font-mono font-bold ${
 runtimeStatus.connected
 ? 'bg-element text-status-success'
 : 'bg-element text-status-error'
 }`}
            >
              {runtimeStatus.connected ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          <div className="space-y-1 text-[10.5px]">
            <div className="flex justify-between text-text-secondary">
              <span>Protocol</span>
              <span className="font-mono text-text-primary">{runtimeStatus.protocol}</span>
            </div>
            <div className="flex justify-between text-text-secondary">
              <span>Target URL</span>
              <span className="font-mono text-text-primary">{runtimeStatus.runtimeUrl}</span>
            </div>
            {runtimeStatus.latencyMs !== undefined && (
              <div className="flex justify-between text-text-secondary">
                <span>Latency</span>
                <span className="font-mono text-status-success">{runtimeStatus.latencyMs}ms</span>
              </div>
            )}
          </div>

          {!runtimeStatus.connected && (
            <div className="pt-1.5 mt-1 border-t border-border/40 text-[10px] text-text-secondary flex items-center justify-between">
              <span>Start runtime:</span>
              <code className="px-1.5 py-0.5 rounded bg-element text-text-primary font-mono text-[9.5px]">./engine/liate.exe mcp</code>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

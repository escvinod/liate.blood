import React, { useState } from 'react';
import { useStudioStore } from '../store/studioStore';
import { HugeiconsIcon } from '@hugeicons/react';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import ServerIcon from '@hugeicons/core-free-icons/ServerIcon';
import CheckmarkCircle01Icon from '@hugeicons/core-free-icons/CheckmarkCircle01Icon';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { runtimeStatus, setRuntimeStatus } = useStudioStore();
  const [urlInput, setUrlInput] = useState(runtimeStatus.runtimeUrl);

  if (!isOpen) return null;

  const handleSave = () => {
    setRuntimeStatus({ runtimeUrl: urlInput });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs select-none">
      <div className="w-full max-w-md bg-panel rounded-lg shadow-2xl overflow-hidden text-xs">
        {/* Header */}
        <div className="h-10 px-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-text-primary">
            <HugeiconsIcon icon={ServerIcon} size={14} className="text-[#EDEDED]" />
            <span>Liate Runtime Settings</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-element transition cursor-pointer"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <div>
            <label className="text-[10px] font-semibold text-text-secondary uppercase tracking-wider block mb-1.5">
              Liate Runtime URL (liate.cpp)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="http://127.0.0.1:7071"
                className="flex-1 bg-element/50 rounded px-3 py-1.5 font-mono text-xs text-text-primary focus:outline-none"
              />
            </div>
            <p className="text-[10.5px] text-text-secondary mt-1.5 leading-relaxed">
              Default is <code className="text-text-primary">http://127.0.0.1:7071</code>. Studio connects directly to the native liate.cpp server without mocks.
            </p>
          </div>

          <div className="p-3 rounded bg-element/30 space-y-1">
            <div className="flex items-center gap-2">
              <HugeiconsIcon
                icon={CheckmarkCircle01Icon}
                size={12}
                className={runtimeStatus.connected ? 'text-status-success' : 'text-status-error'}
              />
              <span className="font-semibold text-text-primary">
                {runtimeStatus.connected ? 'liate.cpp Runtime Reachable' : 'liate.cpp Runtime Disconnected'}
              </span>
            </div>
            <p className="text-[10px] text-text-secondary">
              Protocol: <span className="font-mono text-[#EDEDED]">{runtimeStatus.protocol}</span>. Status updates live via <code className="font-mono">/api/health</code>.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="h-11 px-4 border-t border-border bg-element/20 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded hover:bg-element text-text-secondary hover:text-text-primary transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-3.5 py-1.5 rounded bg-[#EDEDED] hover:bg-white text-[#141414] font-medium transition cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};

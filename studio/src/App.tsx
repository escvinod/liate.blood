import React, { useState } from 'react';
import { Toaster } from 'sonner';
import { Studio } from './pages/Studio';
import { SettingsModal } from './pages/Settings';

export interface AppProps {
  /** Optional host-injected top header bar (e.g. liate.dev/platform CloudHeaderBar). */
  topBar?: React.ReactNode;
  /** Optional callback to override the default Settings modal button action. */
  onSettingsOpenRef?: (openFn: () => void) => void;
  /** Optional workspace identity shown in the Overview tab. */
  workspaceName?: string;
  ownerName?: string;
  ownerAvatarUrl?: string;
}

export const App: React.FC<AppProps> = ({
  topBar,
  onSettingsOpenRef,
  workspaceName,
  ownerName,
  ownerAvatarUrl,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);

  React.useEffect(() => {
    if (onSettingsOpenRef) onSettingsOpenRef(() => setSettingsOpen(true));
  }, [onSettingsOpenRef]);

  return (
    <>
      <Studio
        onOpenSettings={() => setSettingsOpen(true)}
        topBar={topBar}
        workspaceName={workspaceName}
        ownerName={ownerName}
        ownerAvatarUrl={ownerAvatarUrl}
      />
      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: '#2a2a2a',
            color: '#EDEDED',
            border: 'none',
            borderRadius: '8px',
            fontSize: '12px',
          },
        }}
      />
    </>
  );
};

export default App;

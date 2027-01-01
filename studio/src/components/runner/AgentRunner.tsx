import React from 'react';
import { AgentPage } from '../agent/AgentPage';

/**
 * Compatibility wrapper so existing callers importing AgentRunner
 * render the living Notion-like AgentPage directly.
 */
export const AgentRunner: React.FC = () => {
  return <AgentPage />;
};

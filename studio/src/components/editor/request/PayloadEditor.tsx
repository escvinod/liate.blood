import React from 'react';
import { CodeEditor } from '../../ui/CodeEditor';

interface PayloadEditorProps {
  payload: string;
  onChange: (val: string) => void;
}

export const PayloadEditor: React.FC<PayloadEditorProps> = ({ payload, onChange }) => {
  return (
    <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden">
      <CodeEditor
        value={payload}
        onChange={onChange}
        language="json"
        placeholder="Enter JSON payload or agent prompt..."
      />
    </div>
  );
};

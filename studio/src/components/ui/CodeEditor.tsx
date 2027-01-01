import React, { useMemo } from 'react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { syntaxHighlighting } from '@codemirror/language';

export type SupportedLanguage = 'json' | 'typescript' | 'javascript' | 'python' | 'curl' | 'bash';

interface CodeEditorProps {
  value: string;
  onChange?: (val: string) => void;
  language?: SupportedLanguage;
  readOnly?: boolean;
  lineNumbers?: boolean;
  height?: string;
  minHeight?: string;
  maxHeight?: string;
  className?: string;
  placeholder?: string;
}

// Unified Matte Studio Theme: No white borders, solid non-overlapping gutters, smooth scrolling
const studioTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'transparent !important',
      color: '#e5e5e5',
      fontFamily: '"Geist Mono", "JetBrains Mono", "SF Mono", Menlo, Consolas, Monaco, monospace',
      fontSize: '11.5px',
      height: '100%',
    },
    '&.cm-focused': {
      outline: 'none !important',
    },
    '.cm-content': {
      caretColor: '#ffffff',
      padding: '6px 8px',
      userSelect: 'text !important',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#ffffff',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#383838 !important',
    },
    '.cm-gutters': {
      backgroundColor: '#202020 !important',
      color: '#666666',
      borderRight: 'none',
      paddingRight: '8px',
      paddingLeft: '4px',
      userSelect: 'none',
      zIndex: 10,
    },
    '.cm-gutterElement': {
      color: '#666666 !important',
    },
    // Eliminate any active line background, borders, and white underlines
    '.cm-activeLine, &.cm-focused .cm-activeLine, .cm-scroller .cm-activeLine, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-activeLine': {
      backgroundColor: 'transparent !important',
      border: 'none !important',
      borderBottom: 'none !important',
      borderTop: 'none !important',
      outline: 'none !important',
      boxShadow: 'none !important',
    },
    '.cm-activeLineGutter, &.cm-focused .cm-activeLineGutter': {
      backgroundColor: 'transparent !important',
      border: 'none !important',
    },
    '.cm-line': {
      border: 'none !important',
      borderBottom: 'none !important',
      outline: 'none !important',
    },
    '.cm-scroller': {
      fontFamily: 'inherit',
      lineHeight: '1.6',
      height: '100% !important',
      maxHeight: '100% !important',
      overflow: 'auto !important',
      userSelect: 'text !important',
      scrollbarWidth: 'none !important',
      msOverflowStyle: 'none !important',
    },
    '.cm-scroller::-webkit-scrollbar': {
      display: 'none !important',
      width: '0px !important',
      height: '0px !important',
    },
    '.cm-foldGutter': {
      color: '#666666',
    },
    '.cm-foldGutter:hover': {
      color: '#cccccc',
    },
    '.cm-matchingBracket, .cm-nonmatchingBracket': {
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
      outline: '1px solid rgba(255, 255, 255, 0.2)',
    },
  },
  { dark: true }
);

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  onChange,
  language = 'json',
  readOnly = false,
  lineNumbers = true,
  height = '100%',
  minHeight,
  maxHeight,
  className = '',
  placeholder,
}) => {
  const extensions = useMemo(() => {
    const exts = [
      studioTheme,
      syntaxHighlighting(oneDarkHighlightStyle),
      EditorView.lineWrapping,
    ];

    if (language === 'json') {
      exts.push(json());
    } else if (language === 'typescript') {
      exts.push(javascript({ typescript: true }));
    } else if (language === 'javascript' || language === 'curl' || language === 'bash') {
      exts.push(javascript());
    } else if (language === 'python') {
      exts.push(python());
    }

    return exts;
  }, [language]);

  return (
    <div className={`w-full h-full flex flex-col min-h-0 overflow-hidden select-text ${className}`}>
      <CodeMirror
        className="w-full h-full flex-1 min-h-0 overflow-hidden"
        style={{ height: '100%', width: '100%' }}
        value={value}
        onChange={onChange}
        theme="none"
        extensions={extensions}
        readOnly={readOnly}
        basicSetup={{
          lineNumbers,
          foldGutter: true,
          highlightActiveLineGutter: false,
          highlightActiveLine: false,
          history: !readOnly,
          drawSelection: true,
          dropCursor: !readOnly,
          allowMultipleSelections: false,
          indentOnInput: !readOnly,
          bracketMatching: true,
          closeBrackets: !readOnly,
          autocompletion: !readOnly,
        }}
        height={height}
        minHeight={minHeight}
        maxHeight={maxHeight}
        placeholder={placeholder}
      />
    </div>
  );
};

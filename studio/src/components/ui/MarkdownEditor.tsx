import React, { useMemo } from 'react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

interface MarkdownEditorProps {
  value: string;
  onChange: (val: string) => void;
  className?: string;
  placeholder?: string;
}

interface MdState {
  inFrontmatter: boolean;
  frontmatterDone: boolean;
  inCodeFence: boolean;
  lineStart: boolean;
}

const markdownFrontmatterLanguage = StreamLanguage.define<MdState>({
  startState: () => ({
    inFrontmatter: false,
    frontmatterDone: false,
    inCodeFence: false,
    lineStart: true,
  }),
  token(stream, state) {
    if (stream.sol()) {
      const rest = stream.string;
      if (!state.frontmatterDone && rest.trim() === '---') {
        stream.skipToEnd();
        if (!state.inFrontmatter) {
          state.inFrontmatter = true;
        } else {
          state.inFrontmatter = false;
          state.frontmatterDone = true;
        }
        return 'meta';
      }
      if (!state.inFrontmatter) {
        state.frontmatterDone = true;
      }
      if (!state.inFrontmatter && /^```/.test(rest.trimStart())) {
        state.inCodeFence = !state.inCodeFence;
        stream.skipToEnd();
        return 'monospace';
      }
      if (state.inCodeFence) {
        stream.skipToEnd();
        return 'monospace';
      }
      if (state.inFrontmatter) {
        if (/^\s*#/.test(rest)) {
          stream.skipToEnd();
          return 'comment';
        }
        if (stream.match(/^\s*[A-Za-z0-9_.-]+(?=:)/)) {
          return 'propertyName';
        }
        if (stream.match(/^:\s*/)) {
          return 'punctuation';
        }
        stream.skipToEnd();
        return 'string';
      }
      if (/^\s*#{1,6}\s/.test(rest)) {
        stream.skipToEnd();
        return 'heading';
      }
      if (stream.match(/^\s*(?:[-*+]|\d+\.)\s+/)) {
        return 'keyword';
      }
      if (stream.match(/^\s*>\s*/)) {
        return 'quote';
      }
    }

    if (state.inFrontmatter) {
      if (stream.match(/:\s*/)) return 'punctuation';
      stream.skipToEnd();
      return 'string';
    }
    if (state.inCodeFence) {
      stream.skipToEnd();
      return 'monospace';
    }
    if (stream.match(/^`[^`]+`/)) {
      return 'monospace';
    }
    if (stream.match(/^\*\*[^*]+\*\*/)) {
      return 'strong';
    }
    if (stream.match(/^\[[^\]]+\]\([^)]+\)/)) {
      return 'link';
    }
    if (stream.match(/^https?:\/\/\S+/)) {
      return 'url';
    }

    stream.next();
    return null;
  },
});

const mdHighlightStyle = HighlightStyle.define([
  { tag: tags.meta, color: '#787774' },
  { tag: tags.propertyName, color: '#61afef' },
  { tag: tags.punctuation, color: '#999999' },
  { tag: tags.string, color: '#e5a97c' },
  { tag: tags.heading, color: '#61afef', fontWeight: '600' },
  { tag: tags.keyword, color: '#61afef', fontWeight: '600' },
  { tag: tags.monospace, color: '#98c379' },
  { tag: tags.strong, color: '#EDEDED', fontWeight: '600' },
  { tag: tags.link, color: '#ce9178', textDecoration: 'underline' },
  { tag: tags.url, color: '#ce9178', textDecoration: 'underline' },
  { tag: tags.quote, color: '#8a8a8a', fontStyle: 'italic' },
  { tag: tags.comment, color: '#6a9955', fontStyle: 'italic' },
]);

const editorTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'transparent !important',
      color: 'var(--text-primary)',
      fontFamily: '"Geist Mono", "JetBrains Mono", "SF Mono", Menlo, Consolas, Monaco, monospace',
      fontSize: '12px',
      height: '100%',
    },
    '&.cm-focused': { outline: 'none !important' },
    '.cm-scroller': {
      overflow: 'auto',
      lineHeight: '1.6',
      height: '100%',
    },
    '.cm-content': {
      padding: '12px 14px',
      caretColor: 'var(--text-primary)',
    },
    '.cm-gutters': {
      backgroundColor: 'transparent !important',
      color: 'var(--text-secondary)',
      border: 'none !important',
      opacity: '0.5',
      paddingLeft: '4px',
    },
    '.cm-activeLine': { backgroundColor: 'transparent !important' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent !important' },
    '.cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(97, 175, 239, 0.25) !important',
    },
  },
  { dark: true }
);

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  value,
  onChange,
  className = '',
  placeholder,
}) => {
  const extensions = useMemo(
    () => [
      markdownFrontmatterLanguage,
      syntaxHighlighting(mdHighlightStyle),
      editorTheme,
      EditorView.lineWrapping,
    ],
    []
  );

  return (
    <div className={`w-full h-full min-h-0 flex-1 overflow-hidden ${className}`}>
      <CodeMirror
        value={value}
        onChange={onChange}
        extensions={extensions}
        theme="none"
        placeholder={placeholder}
        basicSetup={{
          lineNumbers: true,
          foldGutter: false,
          highlightActiveLine: false,
          highlightActiveLineGutter: false,
          bracketMatching: false,
          autocompletion: false,
        }}
        height="100%"
        className="h-full"
      />
    </div>
  );
};

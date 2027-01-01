import React, { useRef, useState } from 'react';
import ReactDiffViewer from 'react-diff-viewer-continued';
import { toLiateJson, useStudioStore } from '../../store/studioStore';

export const SpecDiffViewer: React.FC = () => {
  const { agents } = useStudioStore();
  const baseSpec = useState(() =>
    JSON.stringify(agents[0] ? toLiateJson(agents[0]) : { L: 'sarvam/sarvam-105b' }, null, 2)
  )[0];
  const [oldText, setOldText] = useState(baseSpec);
  const [newText, setNewText] = useState(baseSpec);
  const [splitView, setSplitView] = useState(true);
  const [topHeightPct, setTopHeightPct] = useState(38);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleResizeStart = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const nextPct = ((ev.clientY - rect.top) / rect.height) * 100;
      setTopHeightPct(Math.min(75, Math.max(15, nextPct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-ovl overflow-hidden">
      <div className="h-9 px-3 border-b border-border flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-element text-text-primary font-mono text-[10px] font-bold">
            DIFF
          </span>
          <span className="text-[11.5px] text-text-secondary">
            Compare <code className="font-mono text-[11px] text-text-primary">liate.json</code> specs
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSplitView((v) => !v)}
          className="h-6 px-2.5 rounded bg-element hover:bg-element-hover text-[10.5px] text-text-primary focus:outline-none transition cursor-pointer"
        >
          {splitView ? 'Unified' : 'Split View'}
        </button>
      </div>

      <div ref={containerRef} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Top resizable editors */}
        <div
          style={{ height: `${topHeightPct}%` }}
          className="grid grid-cols-2 gap-2.5 p-2.5 shrink-0 min-h-[96px] overflow-hidden"
        >
          <div className="flex flex-col min-h-0 gap-1 overflow-hidden">
            <span className="text-[10px] font-medium uppercase tracking-wider text-text-secondary px-0.5 select-none">
              Original
            </span>
            <textarea
              value={oldText}
              onChange={(e) => setOldText(e.target.value)}
              spellCheck={false}
              placeholder="Original liate.json..."
              className="flex-1 min-h-0 w-full rounded-md bg-panel p-2.5 font-mono text-[11.5px] leading-relaxed text-text-primary focus:outline-none resize-none overflow-auto"
            />
          </div>
          <div className="flex flex-col min-h-0 gap-1 overflow-hidden">
            <span className="text-[10px] font-medium uppercase tracking-wider text-text-secondary px-0.5 select-none">
              Modified
            </span>
            <textarea
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              spellCheck={false}
              placeholder="Modified liate.json..."
              className="flex-1 min-h-0 w-full rounded-md bg-panel p-2.5 font-mono text-[11.5px] leading-relaxed text-text-primary focus:outline-none resize-none overflow-auto"
            />
          </div>
        </div>

        {/* Draggable horizontal resizer */}
        <div
          role="separator"
          aria-orientation="horizontal"
          title="Drag to resize editors and diff view"
          onMouseDown={handleResizeStart}
          className="group h-2 shrink-0 flex items-center justify-center cursor-row-resize select-none border-y border-border/70 bg-panel/60 hover:bg-element transition"
        >
          <span className="w-10 h-0.5 rounded-full bg-text-secondary/35 group-hover:bg-text-secondary/70 transition" />
        </div>

        {/* Bottom diff preview */}
        <div className="flex-1 min-h-0 overflow-auto text-[11.5px]">
          <ReactDiffViewer
            oldValue={oldText}
            newValue={newText}
            splitView={splitView}
            useDarkTheme
            styles={{
              variables: {
                dark: {
                  diffViewerBackground: '#1c1c1c',
                  diffViewerColor: '#e5e5e5',
                  gutterBackground: '#202020',
                  gutterColor: '#737373',
                  addedBackground: '#162d24',
                  addedColor: '#d1fae5',
                  removedBackground: '#2f1b1e',
                  removedColor: '#fee2e2',
                  wordAddedBackground: '#1d4d3a',
                  wordRemovedBackground: '#522228',
                  addedGutterBackground: '#13261f',
                  removedGutterBackground: '#261518',
                  codeFoldBackground: '#242424',
                  codeFoldGutterBackground: '#202020',
                  emptyLineBackground: '#1a1a1a',
                  gutterBorder: '#2a2a2a',
                },
              },
              diffContainer: {
                tableLayout: 'fixed',
                width: '100%',
              },
              contentText: {
                fontFamily: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: '11.5px',
                lineHeight: '1.6',
                wordBreak: 'break-word',
                whiteSpace: 'pre-wrap',
              },
              lineNumber: {
                fontFamily: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: '10.5px',
              },
              gutter: {
                minWidth: '34px',
                padding: '0 8px',
              },
            }}
          />
        </div>
      </div>
    </div>
  );
};

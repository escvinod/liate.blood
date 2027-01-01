import React, { useEffect, useRef, useState } from 'react';
import rough from 'roughjs';
import { getStroke } from 'perfect-freehand';
import { annotate } from 'rough-notation';

type RoughAnnotation = ReturnType<typeof annotate>;

export type SketchStyle = 'underline' | 'box' | 'circle' | 'highlight';

export const SKETCH_STYLES: Array<{ id: SketchStyle; label: string }> = [
  { id: 'underline', label: 'Underline' },
  { id: 'box', label: 'Box' },
  { id: 'circle', label: 'Circle' },
  { id: 'highlight', label: 'Wash' },
];

type DrawTool = 'off' | 'pen' | 'marker';

interface FreehandStroke {
  id: string;
  tool: 'pen' | 'marker';
  points: number[][];
}

interface SketchResponseFrameProps {
  active: boolean;
  style?: SketchStyle;
  contentKey: string;
  children: React.ReactNode;
}

function isLightMode(): boolean {
  return false;
}

function getSvgPathFromStroke(stroke: number[][]): string {
  if (!stroke.length) return '';
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...stroke[0], 'Q']
  );
  d.push('Z');
  return d.join(' ');
}

function sketchifyAsciiPreBlocks(root: HTMLElement, light: boolean): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const pres = Array.from(root.querySelectorAll('pre'));
  const stroke = light ? 'rgba(24, 24, 24, 0.72)' : 'rgba(237, 237, 237, 0.68)';
  const subtle = light ? 'rgba(24, 24, 24, 0.28)' : 'rgba(237, 237, 237, 0.28)';

  for (const pre of pres) {
    const text = pre.textContent || '';
    const hasBoxChars = /[┌┐└┘│─├┤┬┴┼+]/.test(text);
    const lines = text.split('\n');
    const looksLikeAsciiBox = hasBoxChars && lines.length >= 3;
    if (!looksLikeAsciiBox) continue;

    // Hide raw monospace box lines visually while preserving layout metrics & copyability
    const parent = pre.parentElement;
    if (!parent) continue;
    const prevPos = parent.style.position;
    if (!prevPos) parent.style.position = 'relative';

    const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.position = 'absolute';
    overlay.style.inset = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.pointerEvents = 'none';
    overlay.style.overflow = 'visible';

    const renderAscii = () => {
      const rect = pre.getBoundingClientRect();
      const parentRect = parent.getBoundingClientRect();
      const w = Math.max(40, Math.round(rect.width));
      const h = Math.max(40, Math.round(rect.height));
      const offsetX = Math.round(rect.left - parentRect.left);
      const offsetY = Math.round(rect.top - parentRect.top);
      overlay.style.left = `${offsetX}px`;
      overlay.style.top = `${offsetY}px`;
      overlay.style.width = `${w}px`;
      overlay.style.height = `${h}px`;
      overlay.setAttribute('width', String(w));
      overlay.setAttribute('height', String(h));
      overlay.setAttribute('viewBox', `0 0 ${w} ${h}`);
      while (overlay.firstChild) overlay.removeChild(overlay.firstChild);

      const rc = rough.svg(overlay);
      const cs = getComputedStyle(pre);
      const padL = parseFloat(cs.paddingLeft) || 12;
      const padT = parseFloat(cs.paddingTop) || 12;
      const lineH = parseFloat(cs.lineHeight) || 19;

      // Measure monospace char width accurately
      const probe = document.createElement('span');
      probe.textContent = 'MMMMMMMMMM';
      probe.style.fontFamily = cs.fontFamily;
      probe.style.fontSize = cs.fontSize;
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      document.body.appendChild(probe);
      const charW = probe.getBoundingClientRect().width / 10 || 7.2;
      document.body.removeChild(probe);

      // Draw sketchy strokes for horizontal & vertical ASCII box segments
      for (let r = 0; r < lines.length; r++) {
        const line = lines[r];
        const y = padT + r * lineH + lineH * 0.52;

        // Group contiguous horizontal runs (─, -, ━)
        let c = 0;
        while (c < line.length) {
          const ch = line[c];
          if (ch === '─' || ch === '━' || ch === '-') {
            const start = c;
            while (c < line.length && (line[c] === '─' || line[c] === '━' || line[c] === '-')) {
              c++;
            }
            if (c - start >= 2) {
              const x1 = padL + start * charW;
              const x2 = padL + c * charW;
              overlay.appendChild(
                rc.line(x1, y, x2, y, {
                  stroke,
                  strokeWidth: 1.25,
                  roughness: 1.2,
                  bowing: 0.9,
                  seed: r * 31 + start + 3,
                })
              );
            }
          } else {
            if (ch === '│' || ch === '├' || ch === '┤' || ch === '┌' || ch === '┐' || ch === '└' || ch === '┘' || ch === '┼') {
              const x = padL + (c + 0.5) * charW;
              const y1 = ch === '┌' || ch === '┐' ? y : padT + r * lineH;
              const y2 = ch === '└' || ch === '┘' ? y : padT + (r + 1) * lineH;
              overlay.appendChild(
                rc.line(x, y1, x, y2, {
                  stroke,
                  strokeWidth: 1.15,
                  roughness: 1.15,
                  bowing: 0.8,
                  seed: r * 17 + c + 5,
                })
              );
            }
            c++;
          }
        }
      }

      // Add subtle hand-drawn outer sketch frame around the diagram block
      overlay.appendChild(
        rc.rectangle(4, 4, w - 8, h - 8, {
          stroke: subtle,
          strokeWidth: 1,
          roughness: 1.5,
          bowing: 1.3,
          seed: 41,
        })
      );
    };

    // Hide only box-drawing glyphs cleanly via dimmed color class
    pre.classList.add('liate-ascii-sketch-text');
    parent.appendChild(overlay);
    renderAscii();

    const ro = new ResizeObserver(renderAscii);
    ro.observe(pre);

    cleanups.push(() => {
      ro.disconnect();
      pre.classList.remove('liate-ascii-sketch-text');
      if (overlay.parentElement) overlay.parentElement.removeChild(overlay);
      if (!prevPos) parent.style.position = '';
    });
  }

  return cleanups;
}

export const SketchResponseFrame: React.FC<SketchResponseFrameProps> = ({
  active,
  style = 'underline',
  contentKey,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const frameSvgRef = useRef<SVGSVGElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const [drawTool, setDrawTool] = useState<DrawTool>('off');
  const [strokes, setStrokes] = useState<FreehandStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<FreehandStroke | null>(null);

  // Draw monochrome roughjs hand-drawn frame (zero yellow!)
  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    const svg = frameSvgRef.current;
    if (!container || !svg) return;

    const drawFrame = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(40, Math.round(rect.width));
      const h = Math.max(40, Math.round(rect.height));
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(h));
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      while (svg.firstChild) svg.removeChild(svg.firstChild);

      const rc = rough.svg(svg);
      const light = isLightMode();
      const stroke = light ? 'rgba(24, 24, 24, 0.36)' : 'rgba(237, 237, 237, 0.28)';
      const corner = light ? 'rgba(24, 24, 24, 0.58)' : 'rgba(237, 237, 237, 0.52)';

      svg.appendChild(
        rc.rectangle(3, 3, w - 6, h - 6, {
          stroke,
          strokeWidth: 1.15,
          roughness: 1.45,
          bowing: 1.4,
          seed: 7,
        })
      );

      // Subtle monochrome corner hatch marks
      svg.appendChild(
        rc.line(w - 16, 7, w - 7, 16, {
          stroke: corner,
          strokeWidth: 1.25,
          roughness: 1.2,
          seed: 23,
        })
      );
      svg.appendChild(
        rc.line(7, h - 16, 16, h - 7, {
          stroke: corner,
          strokeWidth: 1.25,
          roughness: 1.2,
          seed: 29,
        })
      );
    };

    drawFrame();
    const ro = new ResizeObserver(drawFrame);
    ro.observe(container);
    return () => {
      ro.disconnect();
      while (svg.firstChild) svg.removeChild(svg.firstChild);
    };
  }, [active, contentKey]);

  // Monochrome rough-notation brushed annotations + ASCII box-to-sketch conversion
  useEffect(() => {
    if (!active) return;
    const root = contentRef.current;
    if (!root) return;

    const annotations: RoughAnnotation[] = [];
    let asciiCleanups: Array<() => void> = [];
    const light = isLightMode();
    const ink = light ? 'rgba(24, 24, 24, 0.65)' : 'rgba(237, 237, 237, 0.62)';
    const wash = light ? 'rgba(24, 24, 24, 0.08)' : 'rgba(237, 237, 237, 0.11)';
    const markColor = style === 'highlight' ? wash : ink;

    const timer = window.setTimeout(() => {
      // 1) Sketchify any ASCII box-drawing diagrams inside <pre> blocks
      asciiCleanups = sketchifyAsciiPreBlocks(root, light);

      // 2) Brushed ink underline on headings
      const headings = Array.from(root.querySelectorAll('h1, h2, h3')).slice(0, 6);
      for (const h of headings) {
        const ann = annotate(h as HTMLElement, {
          type: 'underline',
          color: ink,
          strokeWidth: 1.5,
          padding: 2,
          animationDuration: 380,
          multiline: true,
        });
        ann.show();
        annotations.push(ann);
      }

      // 3) Subtle monochrome brushed accent on bold terms (never blasts whole paragraphs yellow!)
      const strongs = Array.from(root.querySelectorAll('strong')).slice(0, 10);
      for (const s of strongs) {
        const ann = annotate(s as HTMLElement, {
          type: style,
          color: markColor,
          strokeWidth: style === 'highlight' ? 1 : 1.35,
          padding: style === 'circle' ? 4 : style === 'box' ? 3 : 2,
          animationDuration: 340,
          multiline: true,
        });
        ann.show();
        annotations.push(ann);
      }
    }, 60);

    return () => {
      window.clearTimeout(timer);
      for (const ann of annotations) {
        try {
          ann.remove();
        } catch {
          // ignore already detached
        }
      }
      for (const fn of asciiCleanups) fn();
    };
  }, [active, style, contentKey]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawTool === 'off') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = [e.clientX - rect.left, e.clientY - rect.top, e.pressure || 0.5];
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveStroke({
      id: `s-${Date.now()}`,
      tool: drawTool,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeStroke || drawTool === 'off') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = [e.clientX - rect.left, e.clientY - rect.top, e.pressure || 0.5];
    setActiveStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
  };

  const handlePointerUp = () => {
    if (!activeStroke) return;
    setStrokes((prev) => [...prev, activeStroke]);
    setActiveStroke(null);
  };

  if (!active) {
    return <>{children}</>;
  }

  const light = isLightMode();
  const penFill = light ? 'rgba(24, 24, 24, 0.85)' : 'rgba(237, 237, 237, 0.85)';
  const markerFill = light ? 'rgba(24, 24, 24, 0.14)' : 'rgba(237, 237, 237, 0.18)';
  const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;

  return (
    <div ref={containerRef} className="relative px-4 pt-3.5 pb-3.5 my-1 rounded-sm liate-sketch-mode">
      {/* Quiet brushed-ink drawing controls right on the top-right corner */}
      <div className="relative z-30 flex items-center justify-end gap-1 pb-2 -mt-1 text-[10px] font-mono text-text-secondary select-none">
        <button
          type="button"
          onClick={() => setDrawTool((t) => (t === 'pen' ? 'off' : 'pen'))}
          title="Freehand brushed ink pen (perfect-freehand)"
          className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
            drawTool === 'pen'
              ? 'bg-btn-primary text-btn-primary-text'
              : 'bg-element/80 hover:bg-element text-text-secondary hover:text-text-primary'
          }`}
        >
          Pen
        </button>
        <button
          type="button"
          onClick={() => setDrawTool((t) => (t === 'marker' ? 'off' : 'marker'))}
          title="Wide translucent brush marker"
          className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
            drawTool === 'marker'
              ? 'bg-btn-primary text-btn-primary-text'
              : 'bg-element/80 hover:bg-element text-text-secondary hover:text-text-primary'
          }`}
        >
          Brush
        </button>
        {strokes.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              className="px-1.5 py-0.5 rounded bg-element/80 hover:bg-element text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={() => setStrokes([])}
              className="px-1.5 py-0.5 rounded bg-element/80 hover:bg-element text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Clear
            </button>
          </>
        )}
      </div>

      {/* roughjs hand-drawn frame */}
      <svg
        ref={frameSvgRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
      />

      {/* Rendered response content */}
      <div ref={contentRef} className="relative z-10">
        {children}
      </div>

      {/* Live perfect-freehand brushed ink drawing layer */}
      <svg
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`absolute inset-0 w-full h-full z-20 ${
          drawTool === 'off' ? 'pointer-events-none' : 'cursor-crosshair touch-none'
        }`}
      >
        {allStrokes.map((s) => {
          const outline = getStroke(s.points, {
            size: s.tool === 'marker' ? 18 : 3.4,
            thinning: s.tool === 'marker' ? 0.15 : 0.62,
            smoothing: 0.65,
            streamline: 0.55,
          });
          return (
            <path
              key={s.id}
              d={getSvgPathFromStroke(outline)}
              fill={s.tool === 'marker' ? markerFill : penFill}
            />
          );
        })}
      </svg>
    </div>
  );
};

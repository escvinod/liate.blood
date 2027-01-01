import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { HugeiconsIcon } from '@hugeicons/react';
import DragDropVerticalIcon from '@hugeicons/core-free-icons/DragDropVerticalIcon';

interface HorizontalResizerProps {
  onResize: (delta: number) => void;
  onDoubleClick?: () => void;
  className?: string;
}

export const HorizontalResizer: React.FC<HorizontalResizerProps> = ({
  onResize,
  onDoubleClick,
  className = '',
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef<number>(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    startXRef.current = e.clientX;
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientX - startXRef.current;
      startXRef.current = e.clientX;
      onResize(delta);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging, onResize]);

  return (
    <div
      onMouseDown={handleMouseDown}
      onDoubleClick={onDoubleClick}
      title="Drag to resize, double-click to collapse"
      className={`relative shrink-0 w-1.5 bg-transparent flex items-center justify-center cursor-col-resize z-30 group ${className}`}
    >
      <div className="absolute inset-y-0 -left-1 -right-1 cursor-col-resize" />
      <span
        aria-hidden="true"
        className={`w-[3px] h-8 rounded-full transition-opacity duration-150 ${
          isDragging
            ? 'opacity-100 bg-[#666666]'
            : 'opacity-0 group-hover:opacity-100 bg-[#484848]'
        }`}
      />
    </div>
  );
};

interface VerticalResizerProps {
  onResize: (delta: number) => void;
  onDoubleClick?: () => void;
  className?: string;
}

export const VerticalResizer: React.FC<VerticalResizerProps> = ({
  onResize,
  onDoubleClick,
  className = '',
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const startYRef = useRef<number>(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    startYRef.current = e.clientY;
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientY - startYRef.current;
      startYRef.current = e.clientY;
      onResize(delta);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging, onResize]);

  return (
    <div
      onMouseDown={handleMouseDown}
      onDoubleClick={onDoubleClick}
      title="Drag to resize, double-click to collapse/expand"
      className={`relative h-[1px] bg-border flex items-center justify-center cursor-row-resize z-30 group ${className}`}
    >
      <div className="absolute inset-x-0 -top-1.5 -bottom-1.5 cursor-row-resize" />
      <span
        aria-hidden="true"
        className={`h-[3px] w-10 rounded-full transition-opacity duration-150 ${
          isDragging
            ? 'opacity-100 bg-[#666666]'
            : 'opacity-0 group-hover:opacity-100 bg-[#484848]'
        }`}
      />
    </div>
  );
};

export interface SortableBoxItem {
  id: string;
  className?: string;
  content: React.ReactNode;
}

interface SortableBoxWrapperProps {
  id: string;
  className?: string;
  children: React.ReactNode;
}

const SortableBoxWrapper: React.FC<SortableBoxWrapperProps> = ({
  id,
  className = '',
  children,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  const style: React.CSSProperties = {
    transform: transform
      ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`
      : undefined,
    transition,
    zIndex: isDragging ? 40 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative group/dragbox min-w-0 min-h-0 flex flex-col ${
        isDragging ? 'opacity-85 scale-[0.995]' : ''
      } ${className}`}
    >
      {/* Subtle Notion-style hover drag handle */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        title="Drag to reorder"
        aria-label="Drag to reorder"
        className="absolute top-2.5 right-2.5 z-30 w-5 h-5 rounded bg-[#2a2a2a]/90 hover:bg-[#3a3a3a] text-[#888888] hover:text-[#EDEDED] flex items-center justify-center opacity-0 group-hover/dragbox:opacity-100 transition-opacity cursor-grab active:cursor-grabbing focus:outline-none"
      >
        <HugeiconsIcon icon={DragDropVerticalIcon} size={11} />
      </button>
      {children}
    </div>
  );
};

export interface SortableBoxGridProps {
  storageKey: string;
  items: SortableBoxItem[];
  className?: string;
  strategy?: 'grid' | 'vertical';
}

export const SortableBoxGrid: React.FC<SortableBoxGridProps> = ({
  storageKey,
  items,
  className = '',
  strategy = 'grid',
}) => {
  const defaultIds = items.map((i) => i.id);

  const [order, setOrder] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return defaultIds;
      const saved = JSON.parse(raw) as unknown;
      if (!Array.isArray(saved)) return defaultIds;
      const validSaved = saved.filter(
        (id): id is string => typeof id === 'string' && defaultIds.includes(id)
      );
      const missing = defaultIds.filter((id) => !validSaved.includes(id));
      return [...validSaved, ...missing];
    } catch {
      return defaultIds;
    }
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      setOrder((prev) => {
        const oldIdx = prev.indexOf(String(active.id));
        const newIdx = prev.indexOf(String(over.id));
        if (oldIdx < 0 || newIdx < 0) return prev;
        const next = arrayMove(prev, oldIdx, newIdx);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [storageKey]
  );

  const itemMap = new Map(items.map((item) => [item.id, item]));
  const orderedIds = [
    ...order.filter((id) => itemMap.has(id)),
    ...defaultIds.filter((id) => !order.includes(id)),
  ];

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext
        items={orderedIds}
        strategy={strategy === 'vertical' ? verticalListSortingStrategy : rectSortingStrategy}
      >
        <div className={className}>
          {orderedIds.map((id) => {
            const item = itemMap.get(id);
            if (!item) return null;
            return (
              <SortableBoxWrapper key={id} id={id} className={item.className}>
                {item.content}
              </SortableBoxWrapper>
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
};

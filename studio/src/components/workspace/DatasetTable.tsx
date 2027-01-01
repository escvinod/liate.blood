import React, { useMemo, useRef, useState } from 'react';
import { flexRender } from '@tanstack/react-table';
import {
  useLegacyTable,
  getCoreRowModel,
  getFilteredRowModel,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { useVirtualizer } from '@tanstack/react-virtual';
import { toast } from 'sonner';
import { HugeiconsIcon } from '@hugeicons/react';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';

interface DatasetRow {
  id: string;
  input: string;
  expected: string;
  tag: string;
}

const INITIAL_ROWS: DatasetRow[] = [
  {
    id: 'row-1',
    input: 'Summarize liate.cpp architecture in 2 sentences.',
    expected: 'C++23 + Rust native agent runtime with SQLite WAL + sqlite-vec.',
    tag: 'architecture',
  },
  {
    id: 'row-2',
    input: 'What protocols does Liate Studio support?',
    expected: 'LAPI, MCP, A2A, UTCP, AG-UI, and direct LLM prompts.',
    tag: 'protocols',
  },
];

export const DatasetTable: React.FC = () => {
  const [rows, setRows] = useState<DatasetRow[]>(INITIAL_ROWS);
  const [globalFilter, setGlobalFilter] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const updateCell = (rowId: string, key: keyof Omit<DatasetRow, 'id'>, value: string) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, [key]: value } : r)));
  };

  const columns = useMemo<LegacyColumnDef<DatasetRow>[]>(
    () => [
      {
        accessorKey: 'input',
        header: 'Input Prompt',
        cell: ({ row }) => (
          <input
            type="text"
            value={row.original.input}
            onChange={(e) => updateCell(row.original.id, 'input', e.target.value)}
            className="w-full bg-transparent text-[11.5px] text-text-primary focus:outline-none px-1"
          />
        ),
      },
      {
        accessorKey: 'expected',
        header: 'Expected Output',
        cell: ({ row }) => (
          <input
            type="text"
            value={row.original.expected}
            onChange={(e) => updateCell(row.original.id, 'expected', e.target.value)}
            className="w-full bg-transparent text-[11.5px] text-text-primary focus:outline-none px-1"
          />
        ),
      },
      {
        accessorKey: 'tag',
        header: 'Tag',
        cell: ({ row }) => (
          <input
            type="text"
            value={row.original.tag}
            onChange={(e) => updateCell(row.original.id, 'tag', e.target.value)}
            className="w-full bg-transparent font-mono text-[10.5px] text-[#d4d4d4] focus:outline-none px-1"
          />
        ),
      },
    ],
    []
  );

  const table = useLegacyTable({
    data: rows,
    columns,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const { rows: tableRows } = table.getRowModel();

  const rowVirtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 34,
    overscan: 8,
  });

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { id: `row-${Date.now()}`, input: '', expected: '', tag: 'eval' },
    ]);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-ovl overflow-hidden select-none">
      <div className="h-9 px-3 border-b border-border flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded bg-[#2a2a2a] text-[#EDEDED] font-mono text-[10px] font-bold shrink-0">
            DATASET
          </span>
          <input
            type="text"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Filter rows..."
            className="h-6 w-48 bg-[#232323] rounded px-2 text-[11px] text-text-primary focus:outline-none select-text"
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(JSON.stringify(rows, null, 2));
              toast.success('Copied dataset JSON');
            }}
            className="h-6 px-2 rounded bg-[#282828] hover:bg-[#323232] text-[10.5px] text-text-secondary hover:text-text-primary flex items-center gap-1 cursor-pointer"
          >
            <HugeiconsIcon icon={Copy01Icon} size={11} />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={addRow}
            className="h-6 px-2.5 rounded bg-[#EDEDED] hover:bg-white text-[#141414] text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={12} />
            <span>Add Row</span>
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="grid grid-cols-[1.4fr_1.4fr_0.5fr] px-3 h-7 items-center border-b border-border text-[10.5px] font-medium text-text-secondary shrink-0">
        {table.getHeaderGroups()[0].headers.map((header) => (
          <div key={header.id} className="px-1">
            {flexRender(header.column.columnDef.header, header.getContext())}
          </div>
        ))}
      </div>

      {/* Virtualized Body */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto relative">
        <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
          {rowVirtualizer.getVirtualItems().map((vRow) => {
            const row = tableRows[vRow.index];
            return (
              <div
                key={row.id}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: `${vRow.size}px`,
                  transform: `translateY(${vRow.start}px)`,
                }}
                className="grid grid-cols-[1.4fr_1.4fr_0.5fr] px-3 items-center border-b border-border/50 hover:bg-[#232323]"
              >
                {row.getVisibleCells().map((cell) => (
                  <div key={cell.id} className="min-w-0">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

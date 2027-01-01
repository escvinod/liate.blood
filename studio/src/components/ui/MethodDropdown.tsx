import React, { useState } from 'react';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
} from '@floating-ui/react';
import { AGENT_VERBS, verbColorClass, type AgentVerb } from '../../lib/agentVerbs';
import { HugeiconsIcon } from '@hugeicons/react';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';

export type HttpMethod = AgentVerb;

interface MethodDropdownProps {
  value: AgentVerb;
  onChange: (method: AgentVerb) => void;
}

export const MethodDropdown: React.FC<MethodDropdownProps> = ({ value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);

  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: setIsOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });
  const dismiss = useDismiss(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  const agentGroup = AGENT_VERBS.filter((m) => m.group === 'agent');
  const httpGroup = AGENT_VERBS.filter((m) => m.group === 'http');

  return (
    <div className="relative inline-block select-none">
      <button
        ref={refs.setReference}
        type="button"
        {...getReferenceProps({
          onClick: () => setIsOpen((v) => !v),
        })}
        className={`h-8 min-w-[82px] flex items-center justify-between gap-1.5 px-2.5 rounded-md bg-[#232323] hover:bg-[#2a2a2a] text-[10.5px] font-mono font-bold transition cursor-pointer focus:outline-none ${verbColorClass(
          value
        )}`}
      >
        <span>{value}</span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={11}
          className={`text-text-secondary transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-text-primary' : ''
          }`}
        />
      </button>

      {isOpen && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="w-52 bg-[#2a2a2a] rounded-lg p-1 flex flex-col gap-0.5 z-[90] select-none"
          >
            {agentGroup.map((verb) => {
              const isSelected = verb.label === value;
              return (
                <button
                  key={verb.label}
                  type="button"
                  onClick={() => {
                    onChange(verb.label);
                    setIsOpen(false);
                  }}
                  className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left transition cursor-pointer focus:outline-none ${
                    isSelected ? 'bg-[#363636]' : 'hover:bg-[#303030]'
                  }`}
                >
                  <span className={`font-mono text-[10.5px] font-bold ${verb.colorClass}`}>
                    {verb.label}
                  </span>
                  <span className="text-[10px] text-text-secondary truncate">{verb.desc}</span>
                </button>
              );
            })}

            <div className="my-0.5 mx-1.5 border-t border-[#383838]" />

            {httpGroup.map((verb) => {
              const isSelected = verb.label === value;
              return (
                <button
                  key={verb.label}
                  type="button"
                  onClick={() => {
                    onChange(verb.label);
                    setIsOpen(false);
                  }}
                  className={`w-full px-2 py-1 rounded-md flex items-center justify-between gap-2 text-left transition cursor-pointer focus:outline-none ${
                    isSelected ? 'bg-[#363636]' : 'hover:bg-[#303030]'
                  }`}
                >
                  <span className={`font-mono text-[10.5px] font-bold ${verb.colorClass}`}>
                    {verb.label}
                  </span>
                  <span className="text-[10px] text-text-secondary truncate">{verb.desc}</span>
                </button>
              );
            })}
          </div>
        </FloatingPortal>
      )}
    </div>
  );
};

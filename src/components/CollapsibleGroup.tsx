import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleGroupProps {
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'emerald' | 'rose' | 'amber' | 'stone';
  icon?: React.ComponentType<{ className?: string }>;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (next: boolean) => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  compact?: boolean;
}

const BADGE_CLASSES: Record<NonNullable<CollapsibleGroupProps['badgeTone']>, string> = {
  emerald: 'bg-emerald-100 text-emerald-800',
  rose: 'bg-rose-100 text-rose-700',
  amber: 'bg-amber-100 text-amber-800',
  stone: 'bg-stone-100 text-stone-700',
};

export function CollapsibleGroup({
  title,
  subtitle,
  badge,
  badgeTone = 'stone',
  icon: Icon,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  headerAction,
  children,
  className = '',
  bodyClassName = '',
  compact = false,
}: CollapsibleGroupProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    onToggle?.(next);
  };

  return (
    <div
      className={`w-full min-w-0 overflow-hidden rounded-xl border border-stone-200 bg-white ${className}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          compact ? 'px-3 py-2.5' : 'px-4 py-3 sm:px-5'
        } ${isOpen ? 'border-b border-stone-100 bg-stone-50/70' : 'bg-white hover:bg-stone-50/60'} transition-colors`}
      >
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          {Icon && (
            <span
              className={`flex shrink-0 items-center justify-center rounded-lg ${
                compact ? 'h-7 w-7' : 'h-8 w-8'
              } bg-emerald-50 text-emerald-800`}
            >
              <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span
                className={`font-semibold text-stone-900 ${
                  compact ? 'text-xs' : 'text-sm'
                }`}
              >
                {title}
              </span>
              {badge && (
                <span
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${BADGE_CLASSES[badgeTone]}`}
                >
                  {badge}
                </span>
              )}
            </span>
            {subtitle && (
              <span className="mt-0.5 block text-[11px] leading-snug text-stone-500">
                {subtitle}
              </span>
            )}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-stone-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-stone-700' : ''
            }`}
          />
        </button>

        {headerAction && (
          <div className="flex shrink-0 items-center gap-2">{headerAction}</div>
        )}
      </div>

      {isOpen && (
        <div
          className={`min-w-0 ${compact ? 'p-3' : 'p-4 sm:p-5'} ${bodyClassName}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

import React from 'react';

interface PageLoadingFallbackProps {
  label?: string;
  compact?: boolean;
}

export const PageLoadingFallback: React.FC<PageLoadingFallbackProps> = ({
  label = 'Loading…',
  compact = false,
}) => {
  if (compact) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 bg-white/90 px-4 py-8 text-xs font-medium text-stone-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-800" />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div className="flex min-h-[55vh] w-full flex-col items-center justify-center gap-3 px-4 py-16">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-900/10">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-900" />
      </div>
      <p className="text-sm font-medium text-stone-600">{label}</p>
    </div>
  );
};

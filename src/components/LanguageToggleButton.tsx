import React from 'react';
import { Languages } from 'lucide-react';
import { StoreLang } from '../utils/i18n';

interface LanguageToggleButtonProps {
  lang: StoreLang;
  onChange: (next: StoreLang) => void;
  compact?: boolean;
  className?: string;
}

/**
 * Highlighted top-corner English / Hindi language switcher.
 */
export const LanguageToggleButton: React.FC<LanguageToggleButtonProps> = ({
  lang,
  onChange,
  compact = false,
  className = '',
}) => {
  return (
    <div
      role="group"
      aria-label="Change website language"
      title="Switch language: English / हिन्दी"
      className={`inline-flex items-center gap-1 rounded-lg border-2 border-amber-400 bg-amber-50 p-0.5 shadow-sm ring-2 ring-amber-200/70 shrink-0 ${className}`}
    >
      {!compact && (
        <span className="hidden xl:inline-flex items-center gap-1 pl-1.5 pr-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
          <Languages className="w-3.5 h-3.5 text-amber-700" />
          Lang
        </span>
      )}
      <Languages className="w-3.5 h-3.5 ml-1 text-amber-800 xl:hidden shrink-0" />
      <button
        type="button"
        onClick={() => onChange('en')}
        aria-pressed={lang === 'en'}
        className={`px-2 py-1 rounded-md text-[11px] font-bold leading-none transition-colors whitespace-nowrap ${
          lang === 'en'
            ? 'bg-emerald-900 text-white shadow-sm'
            : 'text-amber-950 hover:bg-amber-100'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => onChange('hi')}
        aria-pressed={lang === 'hi'}
        className={`px-2 py-1 rounded-md text-[11px] font-bold leading-none transition-colors whitespace-nowrap ${
          lang === 'hi'
            ? 'bg-emerald-900 text-white shadow-sm'
            : 'text-amber-950 hover:bg-amber-100'
        }`}
      >
        हिं
      </button>
    </div>
  );
};

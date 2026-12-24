import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FilePlus2,
  MessageCircle,
  PackageCheck,
  Trash2,
} from 'lucide-react';
import { BulkInquiry, BulkInquiryStatus, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface BulkInquiriesCardProps {
  inquiries: BulkInquiry[];
  settings: PublicStoreSettings;
  isAdmin: boolean;
  onUpdateStatus?: (inquiry: BulkInquiry, status: BulkInquiryStatus) => Promise<boolean>;
  onConvertToQuotation?: (inquiry: BulkInquiry) => Promise<boolean>;
  onDelete?: (id: string) => Promise<void>;
}

const STATUS_STYLE: Record<BulkInquiryStatus, string> = {
  new: 'bg-amber-50 text-amber-800 border-amber-200',
  quoted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  closed: 'bg-stone-100 text-stone-600 border-stone-200',
};

export const BulkInquiriesCard: React.FC<BulkInquiriesCardProps> = ({
  inquiries,
  settings,
  isAdmin,
  onUpdateStatus,
  onConvertToQuotation,
  onDelete,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const newCount = inquiries.filter((i) => i.status === 'new').length;

  const handleConvert = async (inq: BulkInquiry) => {
    if (!onConvertToQuotation) return;
    setConvertingId(inq.id);
    try {
      await onConvertToQuotation(inq);
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
            <PackageCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Bulk & Festival Order Inquiries ({inquiries.length})
            </h3>
            <p className="text-[11px] text-stone-500">
              {newCount > 0 ? `${newCount} new pending quote` : 'All inquiries reviewed'} · Convert to Quotation in 1 click
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="p-4 border-t border-stone-200">
          {inquiries.length === 0 ? (
            <p className="text-center text-xs text-stone-500 py-4">
              No bulk or festival order inquiries received yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {inquiries.map((inq) => {
                const waText = `Namaste ${inq.customerName}, thank you for your bulk inquiry (${inq.inquiryNumber}) for ${inq.occasion} at ${settings.storeName}. We are preparing your custom quotation for budget ~${formatINR(inq.estimatedBudget)}.`;
                return (
                  <div
                    key={inq.id}
                    className="p-3.5 rounded-lg border border-stone-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-stone-900">
                          {inq.inquiryNumber}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${STATUS_STYLE[inq.status]}`}
                        >
                          {inq.status}
                        </span>
                        <span className="text-[11px] font-semibold text-amber-800">
                          {inq.occasion}
                        </span>
                        {inq.linkedQuotationNumber && (
                          <span className="text-[10px] font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                            {inq.linkedQuotationNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-stone-800">
                        {inq.customerName}
                        {inq.companyName ? ` (${inq.companyName})` : ''} · {inq.customerPhone}
                        {inq.city ? ` · ${inq.city}` : ''}
                      </p>
                      <p className="text-xs text-stone-600">{inq.itemSummary}</p>
                      <p className="text-[11px] text-stone-500 tabular-nums">
                        Est. Budget: <strong className="text-stone-800">{formatINR(inq.estimatedBudget)}</strong> · Needed by: <strong className="text-stone-800">{inq.neededByDate}</strong>
                        {inq.note ? ` · Note: ${inq.note}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onConvertToQuotation && !inq.linkedQuotationNumber && (
                        <button
                          type="button"
                          disabled={convertingId === inq.id}
                          onClick={() => handleConvert(inq)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap disabled:opacity-50"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          {convertingId === inq.id ? 'Creating...' : 'Convert to Quotation'}
                        </button>
                      )}
                      <a
                        href={buildWhatsAppLink(inq.customerPhone, waText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[11px] font-semibold whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                      {onUpdateStatus && (
                        <select
                          value={inq.status}
                          onChange={(e) =>
                            onUpdateStatus(inq, e.target.value as BulkInquiryStatus)
                          }
                          className="text-[11px] font-semibold px-2 py-1.5 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="new">New</option>
                          <option value="quoted">Quoted</option>
                          <option value="closed">Closed</option>
                        </select>
                      )}
                      {isAdmin && onDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(inq.id)}
                          className="p-1.5 text-stone-400 hover:text-rose-700 rounded-lg"
                          title="Delete inquiry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

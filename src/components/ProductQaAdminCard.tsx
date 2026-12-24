import React, { useMemo, useState } from 'react';
import { CheckCircle2, MessageSquareText, Send, Trash2 } from 'lucide-react';
import { ProductQuestion } from '../types/commerce';

interface ProductQaAdminCardProps {
  questions: ProductQuestion[];
  onAnswerQuestion: (questionId: string, answer: string) => Promise<boolean>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
}

export function ProductQaAdminCard({
  questions,
  onAnswerQuestion,
  onDeleteQuestion,
}: ProductQaAdminCardProps) {
  const [showAnswered, setShowAnswered] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const unansweredCount = useMemo(
    () => questions.filter((q) => !(q.answer || '').trim()).length,
    [questions],
  );

  const visible = useMemo(() => {
    const filtered = showAnswered
      ? questions
      : questions.filter((q) => !(q.answer || '').trim());
    return filtered.slice(0, 12);
  }, [questions, showAnswered]);

  const handleSubmit = async (q: ProductQuestion) => {
    const text = (drafts[q.id] ?? q.answer ?? '').trim();
    if (text.length < 2) return;
    setSavingId(q.id);
    try {
      const ok = await onAnswerQuestion(q.id, text);
      if (ok) {
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[q.id];
          return next;
        });
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800">
            <MessageSquareText className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Unanswered Product Q&amp;A
            </h3>
            <p className="text-xs text-stone-500">
              {unansweredCount} pending buyer {unansweredCount === 1 ? 'question' : 'questions'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAnswered((s) => !s)}
          className="px-2.5 py-1.5 text-xs font-semibold border border-stone-200 rounded-lg text-stone-700 hover:bg-stone-50 whitespace-nowrap"
        >
          {showAnswered ? 'Unanswered Only' : `View All (${questions.length})`}
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>All customer product questions have been answered.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((q) => {
            const hasAnswer = Boolean((q.answer || '').trim());
            const draft = drafts[q.id] ?? '';
            return (
              <div
                key={q.id}
                className="border border-stone-200 rounded-xl p-3.5 space-y-2 text-xs bg-stone-50/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{q.productName}</p>
                    <p className="text-stone-700 mt-0.5">
                      <span className="font-semibold">Q:</span> {q.question}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Asked by {q.askerName || 'Buyer'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(q.id)}
                    aria-label="Delete question"
                    className="p-1.5 text-stone-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {hasAnswer && (
                  <p className="text-emerald-950 bg-emerald-50 border border-emerald-200/80 rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold">A:</span> {q.answer}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2 pt-0.5">
                  <input
                    value={draft}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder={hasAnswer ? 'Update your reply...' : 'Type your seller reply...'}
                    className="flex-1 px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-stone-900"
                  />
                  <button
                    type="button"
                    disabled={savingId === q.id || draft.trim().length < 2}
                    onClick={() => handleSubmit(q)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {savingId === q.id ? 'Saving...' : 'Post Answer'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

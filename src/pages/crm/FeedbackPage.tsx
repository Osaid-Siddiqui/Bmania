import { useMemo, useState } from 'react';
import { CheckCircle2, MessageSquare, Star } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';
import { emitDbChange } from '../../services/dataService';
import { PageHeader } from '../../components/common/UiPrimitives';

export function FeedbackPage() {
  const { data: feedbackList } = useDataQuery(
    async () => db.customerFeedback.orderBy('submissionDate').reverse().toArray(),
    []
  );

  const [ratingFilter, setRatingFilter] = useState<'all' | 'negative' | 'positive'>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    return feedbackList.filter((f) => {
      if (ratingFilter === 'negative') return f.rating <= 3;
      if (ratingFilter === 'positive') return f.rating >= 4;
      return true;
    });
  }, [feedbackList, ratingFilter]);

  const avgRating =
    feedbackList.length > 0
      ? (feedbackList.reduce((s, f) => s + f.rating, 0) / feedbackList.length).toFixed(1)
      : '5.0';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Feedback"
        subtitle={`Average Rating: ${avgRating} / 5.0 across ${feedbackList.length} verified reviews`}
        actions={
          <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
            {(
              [
                ['all', 'All Reviews'],
                ['positive', '4–5 Stars'],
                ['negative', 'Needs Attention (≤3★)'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRatingFilter(k)}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  ratingFilter === k ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        }
      />

      <div className="space-y-3">
        {filtered.map((fb) => (
          <div
            key={fb.id}
            className={`bg-white rounded-xl border p-5 space-y-3 ${
              fb.rating <= 3 && fb.status === 'Open' ? 'border-red-300' : 'border-[#E5E7EB]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <MessageSquare className="w-4 h-4 text-[#F97316]" />
                <div>
                  <span className="text-sm font-semibold text-[#111827]">{fb.customerName}</span>
                  <span className="text-xs text-[#64748B] ml-2">Order {fb.orderNumber}</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-0.5 text-[#F97316]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={`w-3.5 h-3.5 ${i < fb.rating ? 'fill-[#F97316]' : 'text-slate-200'}`} />
                  ))}
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-medium border ${
                    fb.status === 'Resolved'
                      ? 'bg-green-50 text-green-700 border-green-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {fb.status}
                </span>
              </div>
            </div>

            <p className="text-sm text-[#111827]">{fb.message}</p>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={noteDrafts[fb.id] ?? fb.internalNotes}
                  onChange={(e) => setNoteDrafts((d) => ({ ...d, [fb.id]: e.target.value }))}
                  placeholder="Add internal resolution note..."
                  className="flex-1 px-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await db.customerFeedback.update(fb.id, {
                      internalNotes: noteDrafts[fb.id] ?? fb.internalNotes,
                    });
                    emitDbChange('feedback');
                    toast.success('Internal note saved.');
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E7EB] hover:bg-slate-50 cursor-pointer"
                >
                  Save Note
                </button>
              </div>
              {fb.status === 'Open' && (
                <button
                  type="button"
                  onClick={async () => {
                    await db.customerFeedback.update(fb.id, { status: 'Resolved' });
                    emitDbChange('feedback');
                    toast.success('Feedback marked resolved.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#16A34A] text-white cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Resolved
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

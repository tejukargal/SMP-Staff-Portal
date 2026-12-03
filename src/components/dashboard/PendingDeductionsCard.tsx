import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, FileText, IndianRupee } from 'lucide-react';
import { usePendingDeductions } from '@/hooks/usePendingDeductions';
import { shortMonth, fmtIsoDate, monthRangeLabel, PENDING_MONTH_COUNT, type PendingDeduction } from '@/utils/deductionUtils';

function lastPaymentText(p: PendingDeduction): string {
  if (!p.lastPaidMonth || !p.lastPaidYear) return `No previous ${p.head} payment recorded.`;
  const forPay = `${shortMonth(p.lastPaidMonth)} ${p.lastPaidYear} pay`;
  if (!p.lastPaymentDate) return `Last ${p.head} payment was for ${forPay}${p.lastChallanNo ? ` (${p.lastChallanNo})` : ''}.`;
  return `Last ${p.head} payment done on ${fmtIsoDate(p.lastPaymentDate)} for ${forPay}.`;
}

export function PendingDeductionsCard() {
  const navigate = useNavigate();
  const { months, items, loading, error } = usePendingDeductions(true);

  if (loading || error || months.length === 0) return null;

  const range = monthRangeLabel(months);

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 text-sm text-emerald-800">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        All deduction payments for <strong>{range}</strong> pay are recorded.
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl border border-amber-200 bg-amber-50/60 overflow-hidden"
      style={{ boxShadow: '0 1px 4px rgba(245,158,11,0.08)', animation: 'content-enter 0.25s ease-out' }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-amber-200/70 bg-amber-100/50">
        <div className="w-8 h-8 rounded-lg bg-amber-200/80 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-700" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-bold text-amber-900 flex items-center gap-2">
            Pending Deduction Payments
            <span className="px-2 py-0.5 rounded-full bg-amber-600 text-white text-[11px] font-bold tabular-nums">{items.length}</span>
          </h2>
          <p className="text-[11px] text-amber-700">Last {PENDING_MONTH_COUNT} salary months: {range}</p>
        </div>
        <div className="flex gap-1.5 shrink-0">
          <button
            onClick={() => navigate('/reports', { state: { tab: 'pending-ded' } })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-white text-amber-800 hover:bg-amber-50 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" /> View Report
          </button>
          <button
            onClick={() => navigate('/salary-grants', { state: { tab: 'deductions' } })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-600 bg-amber-600 text-white hover:bg-amber-700 transition-colors"
          >
            <IndianRupee className="w-3.5 h-3.5" /> Open Salary Grants
          </button>
        </div>
      </div>

      {/* Body — grouped by month */}
      <div className="max-h-64 overflow-y-auto px-4 py-2 flex flex-col gap-2">
        {months.map(m => {
          const monthItems = items.filter(i => i.month === m.month && i.year === m.year);
          if (monthItems.length === 0) return null;
          return (
            <div key={m.key}>
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700 mb-1">
                {shortMonth(m.month)} {m.year} pay · {monthItems.length} pending
              </p>
              <ul className="flex flex-col gap-0.5">
                {monthItems.map(p => (
                  <li key={`${m.key}_${p.head}`} className="flex items-start gap-2 text-xs text-gray-700 leading-relaxed">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span>
                      You have <strong className="text-gray-900">Staff {p.head}</strong> deduction payment pending for{' '}
                      <strong className="text-gray-900">{shortMonth(p.month)} {p.year}</strong> pay
                      {p.amount ? <> (₹{p.amount.toLocaleString('en-IN')})</> : null}.{' '}
                      <span className="text-gray-500">{lastPaymentText(p)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

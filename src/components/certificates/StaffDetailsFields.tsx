import type { StaffDetailsState } from '@/hooks/useStaffDetails';
import { STAFF_DETAIL_ROWS } from '@/utils/certificates/staffDetails';
import { FIELD } from './certFormKit';

/** The 14 values of one person's form, all editable. */
export function StaffDetailsFields({ staffId, state }: { staffId: string; state: StaffDetailsState }) {
  const values = state.get(staffId);
  const slip = state.slipOf(staffId);
  const blank = STAFF_DETAIL_ROWS.filter(({ key }) => !values[key].trim()).length;

  if (state.loading) return <p className="text-xs text-[#9CA3AF]">Loading details…</p>;

  return (
    <div className="space-y-1.5">
      {STAFF_DETAIL_ROWS.map(({ key, label }, i) => (
        <label key={key} className="grid grid-cols-[18px_150px_1fr] items-center gap-1.5 text-[10px] text-[#6B7280]">
          <span className="text-right tabular-nums">{i + 1}</span>
          <span className="font-medium">{label}</span>
          <input
            className={`${FIELD} ${values[key].trim() ? '' : '!border-amber-300 !bg-amber-50'}`}
            placeholder="Blank: fill by pen"
            value={values[key]}
            onChange={(e) => state.set(staffId, { [key]: e.target.value })}
          />
        </label>
      ))}
      <p className="text-[11px] text-[#6B7280]">
        {slip?.basicPay ? `Latest salary slip: ${slip.month} ${slip.year}, basic ${slip.basicPay}. ` : 'No salary slip found, check the Basic Pay. '}
        {blank > 0 && <span className="text-amber-700">{blank} blank. </span>}
        <button type="button" onClick={() => state.reset(staffId)} className="text-sky-600 hover:underline cursor-pointer">Reset to portal values</button>
      </p>
    </div>
  );
}

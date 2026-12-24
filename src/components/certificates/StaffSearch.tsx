import { useMemo, useState } from 'react';
import type { StaffRecord } from '@/types';
import { FIELD } from './certFormKit';

/** Search box that adds in-service staff to a certificate. */
export function StaffSearch({ staff, chosenIds, onPick }: {
  staff: StaffRecord[];
  chosenIds: string[];
  onPick: (s: StaffRecord) => void;
}) {
  const [search, setSearch] = useState('');

  const matches = useMemo(() => {
    const q = search.trim().toUpperCase();
    if (!q) return [];
    return staff
      .filter((s) => s.status === 'IN SERVICE' && !chosenIds.includes(s.id ?? ''))
      .filter((s) => s.name.toUpperCase().includes(q) || s.empId.includes(q))
      .slice(0, 6);
  }, [staff, chosenIds, search]);

  return (
    <>
      <input
        className={FIELD}
        aria-label="Add staff"
        placeholder={chosenIds.length ? 'Add another staff member by name or Emp ID' : 'Search staff by name or Emp ID'}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {search.trim() && (
        <div className="mt-1 rounded-lg border border-[#E5E7EB] overflow-hidden">
          {matches.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => { onPick(s); setSearch(''); }}
              className="w-full flex items-baseline gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-sky-50 cursor-pointer"
            >
              <span className="font-medium text-[#111827]">{s.name}</span>
              <span className="text-[10px] text-[#6B7280]">{s.designation} · {s.dept}</span>
            </button>
          ))}
          {!matches.length && <p className="px-2.5 py-1.5 text-xs text-[#9CA3AF]">No more in-service staff match</p>}
        </div>
      )}
    </>
  );
}

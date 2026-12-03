import { useEffect, useState } from 'react';
import { getAllSalarySlips, getAllSalaryGrants, getAllSalaryDeductions } from '@/firebase/firestore';
import { computePendingDeductions, type PendingDeductionsResult } from '@/utils/deductionUtils';

const EMPTY: PendingDeductionsResult = { months: [], items: [] };

export function usePendingDeductions(enabled: boolean) {
  const [data, setData]       = useState<PendingDeductionsResult>(EMPTY);
  const [loading, setLoading] = useState(enabled);
  const [error, setError]     = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) { setData(EMPTY); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([getAllSalarySlips(), getAllSalaryGrants(), getAllSalaryDeductions()])
      .then(([slips, grants, deductions]) => {
        if (!cancelled) setData(computePendingDeductions(slips, grants, deductions));
      })
      .catch(() => { if (!cancelled) setError('Failed to load deduction payments'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [enabled]);

  return { ...data, loading, error };
}

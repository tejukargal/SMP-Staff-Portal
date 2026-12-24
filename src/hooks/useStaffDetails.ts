import { useEffect, useMemo, useRef, useState } from 'react';
import { getStaffDetailForms } from '@/firebase/certificates';
import { getSalarySlipsByStaff } from '@/firebase/firestore';
import { defaultStaffDetails } from '@/utils/certificates/staffDetails';
import { buildLatestSlipMap, normalizeEmpId } from '@/utils/salaryUtils';
import type { SalarySlip, StaffDetails, StaffDetailsForm, StaffRecord } from '@/types';

/**
 * Editable "Details of Staff" values for the chosen staff: the admin's edits, over the saved form
 * (when `savedId` names one), over the values the portal knows.
 */
export function useStaffDetails(staff: StaffRecord[], staffIds: string[], enabled: boolean, savedId?: string) {
  const [forms, setForms] = useState<StaffDetailsForm[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [slips, setSlips] = useState<Record<string, SalarySlip | null>>({});
  const [edits, setEdits] = useState<Record<string, Partial<StaffDetails>>>({});
  const [ignoreSaved, setIgnoreSaved] = useState(false);
  const requested = useRef(new Set<string>());

  useEffect(() => {
    getStaffDetailForms().then(setForms).catch(() => setFailed(true));
  }, []);

  const idsKey = enabled ? staffIds.join('|') : '';
  useEffect(() => {
    if (!staff.length) return;
    idsKey.split('|').filter((id) => id && !requested.current.has(id)).forEach((id) => {
      requested.current.add(id);
      const empId = staff.find((s) => s.id === id)?.empId ?? '';
      const load = empId ? getSalarySlipsByStaff(id, empId) : Promise.resolve([]);
      load
        .then((list) => buildLatestSlipMap(list).get(normalizeEmpId(empId)) ?? null)
        .catch(() => null)
        .then((slip) => setSlips((m) => ({ ...m, [id]: slip })));
    });
  }, [idsKey, staff]);

  const saved = useMemo(() => forms?.find((f) => f.id === savedId), [forms, savedId]);

  function get(staffId: string): StaffDetails {
    const last = forms
      ?.filter((f) => f.staffId === staffId && f.id !== savedId)
      .reduce<StaffDetailsForm | undefined>((a, b) => (!a || b.updatedAt > a.updatedAt ? b : a), undefined);
    const defaults = defaultStaffDetails(staff.find((s) => s.id === staffId), slips[staffId], last);
    const fromSaved = saved && !ignoreSaved && saved.staffId === staffId
      ? Object.fromEntries(Object.keys(defaults).map((k) => [k, saved[k as keyof StaffDetails] ?? '']))
      : {};
    return { ...defaults, ...fromSaved, ...edits[staffId] };
  }

  return {
    get,
    saved,
    /** Earlier forms could not be read, so saving might overwrite one unseen. */
    failed,
    loading: (!forms && !failed) || (enabled && staffIds.some((id) => !(id in slips))),
    slipOf: (staffId: string) => slips[staffId],
    set: (staffId: string, patch: Partial<StaffDetails>) =>
      setEdits((e) => ({ ...e, [staffId]: { ...e[staffId], ...patch } })),
    reset: (staffId: string) => {
      setEdits((e) => ({ ...e, [staffId]: {} }));
      if (saved?.staffId === staffId) setIgnoreSaved(true);
    },
  };
}

export type StaffDetailsState = ReturnType<typeof useStaffDetails>;

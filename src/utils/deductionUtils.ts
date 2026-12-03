import { MONTHS, DEDUCTION_HEADS } from '@/constants/enums';
import type { SalarySlip, SalaryGrant, SalaryDeduction } from '@/types';

// ── Month helpers ─────────────────────────────────────────────────────────────

export const MONTH_ORDER: Record<string, number> = Object.fromEntries(MONTHS.map((m, i) => [m, i]));

const MONTH_ALIASES: Record<string, string> = {
  'FEBURARY': 'FEBRUARY', 'FEBRAURY': 'FEBRUARY', 'FEBUARY': 'FEBRUARY',
  'JANURAY': 'JANUARY',   'JANUERY': 'JANUARY',
  'MARCHH':  'MARCH',
  'APIRL':   'APRIL',
  'SEPTEMBAR': 'SEPTEMBER', 'SEPTMBER': 'SEPTEMBER', 'SEPEMBER': 'SEPTEMBER',
  'OCTOMBER': 'OCTOBER',  'OCOBER': 'OCTOBER',
  'NOVMBER': 'NOVEMBER',  'NOVEBER': 'NOVEMBER',
  'DECMBER': 'DECEMBER',  'DECEBER': 'DECEMBER',
};

export function normalizeMonth(m: string): string {
  const upper = m.trim().toUpperCase();
  return MONTH_ALIASES[upper] ?? upper;
}

/** OCTOBER → Oct */
export function shortMonth(month: string): string {
  const m = normalizeMonth(month);
  return m.charAt(0) + m.slice(1, 3).toLowerCase();
}

/** ISO yyyy-mm-dd → "05 Nov 2026" */
export function fmtIsoDate(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ── Pending deductions ────────────────────────────────────────────────────────

export interface SalaryMonth { month: string; year: number; key: string; }

export interface PendingDeduction {
  month: string;
  year: number;
  head: string;
  amount: number;
  lastPaymentDate: string;      // ISO, '' if never paid
  lastPaidMonth: string;        // e.g. SEPTEMBER, '' if never paid
  lastPaidYear: number | null;
  lastChallanNo: string;
}

export interface PendingDeductionsResult {
  months: SalaryMonth[];        // newest first
  items: PendingDeduction[];    // newest month first, heads in DEDUCTION_HEADS order
}

/** Number of most-recent salary months checked for pending deduction payments. */
export const PENDING_MONTH_COUNT = 4;

const monthKey = (month: string, year: number | string) => `${normalizeMonth(month)}_${Number(year)}`;
const sortVal  = (m: { month: string; year: number }) => m.year * 100 + (MONTH_ORDER[m.month] ?? 0);

interface ParsedDeduction {
  key: string; month: string; year: number; head: string;
  paymentDate: string; challanNo: string; paid: boolean; sort: number;
}

/** Normalises a saved deduction record (tolerates missing month/year fields, case/spacing differences). */
function parseDeduction(d: SalaryDeduction): ParsedDeduction | null {
  let month = d.month ?? '';
  let year: number = Number(d.year);
  if ((!month || !year) && d.monthYear) {
    const [m, y] = d.monthYear.split('_');
    month = month || m || '';
    year  = year  || Number(y);
  }
  const head = (d.head ?? '').trim().toUpperCase();
  if (!month || !year || !head) return null;
  const nm          = normalizeMonth(month);
  const paymentDate = (d.paymentDate ?? '').trim();
  const challanNo   = (d.challanNo ?? '').trim();
  return {
    key: monthKey(nm, year), month: nm, year, head,
    paymentDate, challanNo,
    paid: !!(paymentDate || challanNo),
    sort: sortVal({ month: nm, year }),
  };
}

export function computePendingDeductions(
  slips: SalarySlip[],
  grants: SalaryGrant[],
  deductions: SalaryDeduction[],
  monthCount = PENDING_MONTH_COUNT,
): PendingDeductionsResult {
  // Slip aggregates per month (deduction heads only)
  const slipSums = new Map<string, Record<string, number>>();
  const monthsMap = new Map<string, SalaryMonth>();
  for (const s of slips) {
    if (!s.month || !s.year) continue;
    const key = monthKey(s.month, s.year);
    monthsMap.set(key, { month: normalizeMonth(s.month), year: Number(s.year), key });
    const sums = slipSums.get(key) ?? {};
    for (const h of DEDUCTION_HEADS) {
      sums[h.key] = (sums[h.key] ?? 0) + (Number((s as unknown as Record<string, number>)[h.key]) || 0);
    }
    slipSums.set(key, sums);
  }

  const grantMap = new Map<string, SalaryGrant>();
  for (const g of grants) {
    if (!g.month || !g.year) continue;
    const key = monthKey(g.month, g.year);
    grantMap.set(key, g);
    monthsMap.set(key, { month: normalizeMonth(g.month), year: Number(g.year), key });
  }

  const months = [...monthsMap.values()]
    .sort((a, b) => sortVal(b) - sortVal(a))
    .slice(0, monthCount);

  // Saved deductions lookup + last payment per head.
  // A head is PAID for a month when its Ded. Payment Date or Challan/Ref No. is
  // filled in; it is PENDING only when both are blank (or no record exists).
  const dedMap   = new Map<string, ParsedDeduction>();
  const lastPaid = new Map<string, ParsedDeduction>();
  for (const raw of deductions) {
    const d = parseDeduction(raw);
    if (!d) continue;
    dedMap.set(`${d.key}_${d.head}`, d);
    if (!d.paid) continue;
    const prev = lastPaid.get(d.head);
    if (!prev || d.sort > prev.sort || (d.sort === prev.sort && d.paymentDate > prev.paymentDate)) {
      lastPaid.set(d.head, d);
    }
  }

  const items: PendingDeduction[] = [];
  for (const m of months) {
    const grant = grantMap.get(m.key) as unknown as Record<string, number> | undefined;
    const sums  = slipSums.get(m.key);
    for (const h of DEDUCTION_HEADS) {
      if (dedMap.get(`${m.key}_${h.label}`)?.paid) continue;
      const last = lastPaid.get(h.label);
      items.push({
        month: m.month,
        year: m.year,
        head: h.label,
        amount: Number((grant ? grant[h.key] : sums?.[h.key]) ?? 0) || 0,
        lastPaymentDate: last?.paymentDate ?? '',
        lastPaidMonth:   last?.month ?? '',
        lastPaidYear:    last?.year ?? null,
        lastChallanNo:   last?.challanNo ?? '',
      });
    }
  }

  return { months, items };
}

/** "Sep – Nov 2026" / "Dec 2025 – Feb 2026" for a newest-first month list */
export function monthRangeLabel(months: SalaryMonth[]): string {
  if (months.length === 0) return '';
  const newest = months[0];
  const oldest = months[months.length - 1];
  if (months.length === 1) return `${shortMonth(newest.month)} ${newest.year}`;
  return oldest.year === newest.year
    ? `${shortMonth(oldest.month)} – ${shortMonth(newest.month)} ${newest.year}`
    : `${shortMonth(oldest.month)} ${oldest.year} – ${shortMonth(newest.month)} ${newest.year}`;
}

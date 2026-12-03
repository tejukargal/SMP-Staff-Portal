import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Printer, Download, Search, X, FileText, Pencil, Check } from 'lucide-react';
import { useStaff } from '@/hooks/useStaff';
import { useRole } from '@/hooks/useRole';
import { usePendingDeductions } from '@/hooks/usePendingDeductions';
import { Button } from '@/components/ui/Button';
import { DeptBadge, StatusBadge } from '@/components/ui/Badge';
import { PageSpinner } from '@/components/ui/Spinner';
import { StaffTable } from '@/components/staff/StaffTable';
import { Table, Thead, Th, Tr, Td } from '@/components/ui/Table';
import { formatDate, computeServiceYears, computeDOR } from '@/utils/dateUtils';
import { exportStaffToExcel, exportReportToExcel } from '@/utils/exportUtils';
import { exportReportPdf, exportPendingDeductionsPdf } from '@/utils/reportsPdf';
import { shortMonth, fmtIsoDate, monthRangeLabel, PENDING_MONTH_COUNT, type PendingDeduction } from '@/utils/deductionUtils';
import { buildLatestSlipMap, buildLicRow } from '@/utils/salaryUtils';
import { getAllSalarySlips, updateStaff } from '@/firebase/firestore';
import type { StaffRecord, SalarySlip } from '@/types';
import { DEPARTMENTS, STATUSES, DESIGNATIONS, DEPT_COLORS, DEDUCTION_HEADS } from '@/constants/enums';

// ── Types ──────────────────────────────────────────────────────────────────────

type ReportKey =
  | 'staff-list'
  | 'retired'
  | 'service-register'
  | 'seniority'
  | 'by-designation'
  | 'contact-dir'
  | 'dor-list'
  | 'lic-625'
  | 'pending-ded';

interface ReportDef { key: ReportKey; label: string; title: string; }

const REPORTS: ReportDef[] = [
  { key: 'staff-list',       label: 'Staff List',       title: 'Staff List — All Staff' },
  { key: 'retired',          label: 'Retired Staff',    title: 'Retired Staff List' },
  { key: 'service-register', label: 'Service Register', title: 'Service Register' },
  { key: 'seniority',        label: 'Seniority List',   title: 'Seniority List' },
  { key: 'by-designation',   label: 'By Designation',   title: 'Staff by Designation' },
  { key: 'contact-dir',      label: 'Contact Directory',title: 'Contact Directory' },
  { key: 'dor-list',         label: 'DOR List',         title: 'Date of Retirement List' },
  { key: 'lic-625',          label: 'LIC 6.25%',        title: 'LIC 6.25% Report' },
  { key: 'pending-ded',      label: 'Pending Deductions', title: `Pending Deduction Payments — Last ${PENDING_MONTH_COUNT} Salary Months` },
];

function pendingExportRow(p: PendingDeduction, i: number): Record<string, unknown> {
  return {
    SL: i + 1,
    'PAY MONTH': `${shortMonth(p.month)} ${p.year}`,
    HEAD: p.head,
    AMOUNT: p.amount,
    STATUS: 'PENDING',
    'LAST PAYMENT DATE': p.lastPaymentDate ? fmtIsoDate(p.lastPaymentDate) : '',
    'LAST PAID FOR': p.lastPaidMonth && p.lastPaidYear ? `${shortMonth(p.lastPaidMonth)} ${p.lastPaidYear}` : '',
    'LAST CHALLAN / REF': p.lastChallanNo,
  };
}

// ── Base dataset per report ────────────────────────────────────────────────────

function getBaseData(key: ReportKey, staff: StaffRecord[]): StaffRecord[] {
  switch (key) {
    case 'retired':          return staff.filter(s => s.status === 'RTRD').sort((a, b) => a.name.localeCompare(b.name));
    case 'lic-625':          return staff.filter(s => s.status === 'IN SERVICE').sort((a, b) => a.sl - b.sl);
    case 'service-register':
    case 'seniority':        return [...staff].sort((a, b) => a.doe.localeCompare(b.doe));
    case 'by-designation':   return [...staff].sort((a, b) => a.designation.localeCompare(b.designation) || a.name.localeCompare(b.name));
    case 'contact-dir':      return [...staff].sort((a, b) => a.name.localeCompare(b.name));
    case 'dor-list':         return [...staff].sort((a, b) => {
      const da = computeDOR(a.dob) || a.dor || '';
      const db = computeDOR(b.dob) || b.dor || '';
      return da.localeCompare(db);
    });
    default:                 return [...staff].sort((a, b) => a.name.localeCompare(b.name));
  }
}

function toExportRow(key: ReportKey, s: StaffRecord, slipMap: Map<string, SalarySlip> = new Map()): Record<string, unknown> {
  if (key === 'lic-625') {
    const r = buildLicRow(s, slipMap);
    return { 'EMP ID': r.empId, NAME: r.name, MONTH: r.month, YEAR: r.year, 'PAY SCALE': r.payScale, 'LIC DEDUCTION': r.lic, 'EXTRA POLICIES': r.extraPolicies, PLI: r.pli, '6.25% OF LIC': r.lic625, DIFFERENCE: r.difference, STATUS: r.status };
  }
  if (key === 'dor-list')
    return { NAME: s.name, 'EMP ID': s.empId, DESIGNATION: s.designation, DEPT: s.dept, STATUS: s.status, DOB: formatDate(s.dob), DOR: formatDate(computeDOR(s.dob) || s.dor) };
  if (key === 'contact-dir')
    return { NAME: s.name, DEPT: s.dept, TYPE: s.type, PHONE: s.phone, EMAIL: s.email };
  if (key === 'service-register')
    return { NAME: s.name, 'EMP ID': s.empId, DEPT: s.dept, DOB: formatDate(s.dob), DOE: formatDate(s.doe), DOR: formatDate(computeDOR(s.dob) || s.dor), 'SERVICE YEARS': computeServiceYears(s.doe) };
  return { NAME: s.name, 'EMP ID': s.empId, DESIGNATION: s.designation, TYPE: s.type, DEPT: s.dept, STATUS: s.status, CATEGORY: s.category ?? '', DOE: formatDate(s.doe) };
}

const SEL = 'rounded-lg border border-sky-100 px-2.5 py-1.5 text-xs bg-white/80 focus:outline-none focus:ring-1 focus:ring-sky-400 focus:border-sky-400 cursor-pointer text-gray-700 transition-colors';

// ── Main ───────────────────────────────────────────────────────────────────────

export default function Reports() {
  const { staff, loading, refetch } = useStaff();
  const { isAdmin } = useRole();
  const location = useLocation();

  const [editingLic, setEditingLic] = useState<StaffRecord | null>(null);
  const [savingLic,  setSavingLic]  = useState(false);

  const [active,       setActive]  = useState<ReportKey>(() => {
    const tab = (location.state as { tab?: string } | null)?.tab;
    return REPORTS.some(r => r.key === tab) ? tab as ReportKey : 'staff-list';
  });
  const [search,       setSearch]  = useState('');
  const [fDept,        setFDept]   = useState('');
  const [fType,        setFType]   = useState('');
  const [fStatus,      setFStat]   = useState('');
  const [fDesig,       setFDesig]  = useState('');
  const [fCategory,    setFCat]    = useState('');
  const [fHead,        setFHead]   = useState('');

  // ── Pending deduction payments (admin only) ─────────────────────────────────
  const pending = usePendingDeductions(isAdmin);
  const pendingRows = useMemo(
    () => fHead ? pending.items.filter(p => p.head === fHead) : pending.items,
    [pending.items, fHead],
  );
  const visibleReports = useMemo(() => REPORTS.filter(r => r.key !== 'pending-ded' || isAdmin), [isAdmin]);
  const isPending = active === 'pending-ded';

  // ── Salary slips (for LIC 6.25% report) ──────────────────────────────────────
  const [slips, setSlips] = useState<SalarySlip[]>([]);
  useEffect(() => { getAllSalarySlips().then(setSlips).catch(() => {}); }, []);
  const slipMap = useMemo(() => buildLatestSlipMap(slips), [slips]);

  // ── Tab scroll ──────────────────────────────────────────────────────────────
  const tabsRef  = useRef<HTMLDivElement>(null);
  const [canLeft,  setCanLeft]  = useState(false);
  const [canRight, setCanRight] = useState(false);

  const checkScroll = useCallback(() => {
    const el = tabsRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 2);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    checkScroll();
    el.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll);
    return () => { el.removeEventListener('scroll', checkScroll); window.removeEventListener('resize', checkScroll); };
  }, [checkScroll]);

  useEffect(() => { setTimeout(checkScroll, 100); }, [staff, checkScroll]);

  const scrollTabs = (dir: 'left' | 'right') => {
    tabsRef.current?.scrollBy({ left: dir === 'left' ? -240 : 240, behavior: 'smooth' });
    setTimeout(checkScroll, 320);
  };

  const switchTab = (key: ReportKey) => {
    setActive(key);
    setSearch(''); setFDept(''); setFType(''); setFStat(''); setFDesig(''); setFCat(''); setFHead('');
  };

  // ── Derived category options (from actual data) ─────────────────────────────
  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    staff.forEach(s => { if (s.category?.trim()) set.add(s.category.trim().toUpperCase()); });
    const ORDER = ['GEN', 'OBC', 'SC', 'ST'];
    return [...set].sort((a, b) => {
      const ai = ORDER.indexOf(a), bi = ORDER.indexOf(b);
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1; if (bi !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [staff]);

  // ── Filtered display data ───────────────────────────────────────────────────
  const displayData = useMemo(() => {
    const base = getBaseData(active, staff);
    const q = search.trim().toUpperCase();
    return base.filter(s => {
      if (q && !s.name.toUpperCase().includes(q) && !s.empId.toUpperCase().includes(q) && !(s.phone ?? '').includes(q)) return false;
      if (fDept     && s.dept        !== fDept)                              return false;
      if (fType     && s.type        !== fType)                              return false;
      if (fStatus   && s.status      !== fStatus)                            return false;
      if (fDesig    && s.designation !== fDesig)                             return false;
      if (fCategory && (s.category?.trim().toUpperCase() ?? '') !== fCategory) return false;
      return true;
    });
  }, [active, staff, search, fDept, fType, fStatus, fDesig, fCategory]);

  const chipStats = useMemo(() => {
    const teaching = displayData.filter(s => s.type === 'TEACHING').length;
    const deptCounts = DEPARTMENTS
      .map(d => ({ dept: d, count: displayData.filter(s => s.dept === d).length }))
      .filter(d => d.count > 0);
    return { teaching, nonTeaching: displayData.length - teaching, deptCounts };
  }, [displayData]);

  const activeDef  = REPORTS.find(r => r.key === active)!;
  const hasFilters = isPending ? !!fHead : !!(search || fDept || fType || fStatus || fDesig || fCategory);
  const clearAll   = () => { setSearch(''); setFDept(''); setFType(''); setFStat(''); setFDesig(''); setFCat(''); setFHead(''); };

  const handleExport = () => {
    if (isPending) {
      exportReportToExcel(pendingRows.map(pendingExportRow), 'Pending Deductions', 'SMP_Pending_Deductions');
    } else if (active === 'staff-list') {
      exportStaffToExcel(displayData, 'SMP_Staff_List');
    } else {
      exportReportToExcel(displayData.map(s => toExportRow(active, s, slipMap)), activeDef.title, `SMP_${active}`);
    }
  };

  const handlePdf = () => {
    if (isPending) {
      setTimeout(() => exportPendingDeductionsPdf(pendingRows, monthRangeLabel(pending.months), fHead || undefined), 0);
      return;
    }
    setTimeout(() => exportReportPdf(active, displayData, {
      search: search || undefined,
      dept: fDept || undefined,
      type: fType || undefined,
      status: fStatus || undefined,
      desig: fDesig || undefined,
      category: fCategory || undefined,
    }, slipMap), 0);
  };

  const handleSaveLicExtras = async (extraPolicies: number, pli: number) => {
    if (!editingLic?.id) return;
    setSavingLic(true);
    try {
      await updateStaff(editingLic.id, { licExtraPolicies: extraPolicies, licPli: pli });
      refetch();
      setEditingLic(null);
    } finally {
      setSavingLic(false);
    }
  };

  if (loading) return <PageSpinner />;

  return (
    <div className="h-full flex flex-col gap-3" style={{ animation: 'page-enter 0.35s ease-out' }}>

      {/* ── Tab bar ─────────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 flex items-center gap-1.5">
        {/* Left arrow — always rendered, styled active/inactive */}
        <button
          onClick={() => scrollTabs('left')}
          className={['shrink-0 w-7 h-7 flex items-center justify-center rounded-lg border border-sky-100 bg-white/80 transition-all',
            canLeft ? 'text-gray-500 hover:text-sky-600 hover:border-sky-300 cursor-pointer' : 'text-gray-200 cursor-default pointer-events-none',
          ].join(' ')}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Fixed-width strip — ~4 tabs wide, scrolls for the rest */}
        <div
          ref={tabsRef}
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          style={{ width: 380, flexShrink: 0 }}
        >
          {visibleReports.map(r => (
            <button
              key={r.key}
              onClick={() => switchTab(r.key)}
              className={[
                'shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition-all duration-150',
                active === r.key
                  ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                  : 'bg-white/80 text-gray-600 border-sky-100 hover:bg-sky-50 hover:border-sky-300 hover:text-sky-700',
              ].join(' ')}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Right arrow */}
        <button
          onClick={() => scrollTabs('right')}
          className={['shrink-0 w-7 h-7 flex items-center justify-center rounded-lg border border-sky-100 bg-white/80 transition-all',
            canRight ? 'text-gray-500 hover:text-sky-600 hover:border-sky-300 cursor-pointer' : 'text-gray-200 cursor-default pointer-events-none',
          ].join(' ')}
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Actions */}
        <div className="shrink-0 flex gap-1.5 ml-auto no-print">
          <Button variant="secondary" size="sm" onClick={handlePdf}>
            <FileText className="w-3.5 h-3.5" /> PDF
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Excel
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" /> Print
          </Button>
        </div>
      </div>

      {/* ── Filters bar ─────────────────────────────────────────────────────── */}
      <div
        className="flex-shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 rounded-2xl border border-sky-100"
        style={{ background: 'rgba(255,255,255,0.70)', backdropFilter: 'blur(8px)', boxShadow: '0 1px 4px 0 rgba(14,165,233,0.06)' }}
      >
        {isPending ? (
          <>
            <span className="text-xs text-gray-500">
              Salary months: <strong className="text-gray-700">{monthRangeLabel(pending.months) || '—'}</strong>
            </span>
            <div className="w-px h-4 bg-sky-100 shrink-0" />
            <select value={fHead} onChange={e => setFHead(e.target.value)} className={SEL}>
              <option value="">All Heads</option>
              {DEDUCTION_HEADS.map(h => <option key={h.label} value={h.label}>{h.label}</option>)}
            </select>
            {fHead && (
              <button
                onClick={clearAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}
            <span className="ml-auto text-[11px] text-gray-400 shrink-0 tabular-nums">
              {pendingRows.length} pending
              {fHead && <span className="text-sky-500"> · filtered</span>}
            </span>
          </>
        ) : (<>
        {/* Search */}
        <div className="flex items-center gap-1.5 min-w-44 flex-1">
          <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <input
            type="text"
            value={search}
            placeholder="Search name, emp ID, phone…"
            className="flex-1 bg-transparent text-xs text-gray-700 placeholder-gray-400 outline-none"
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button onClick={() => setSearch('')} className="text-gray-300 hover:text-gray-500 text-base leading-none">×</button>
          )}
        </div>

        <div className="w-px h-4 bg-sky-100 shrink-0" />

        {/* Dept — hidden on LIC 6.25% tab (implicitly scoped to IN SERVICE staff) */}
        {active !== 'lic-625' && (
          <select value={fDept} onChange={e => setFDept(e.target.value)} className={SEL}>
            <option value="">All Depts</option>
            {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        )}

        {/* Type — hidden on retired & LIC 6.25% tabs */}
        {active !== 'retired' && active !== 'lic-625' && (
          <select value={fType} onChange={e => setFType(e.target.value)} className={SEL}>
            <option value="">All Types</option>
            <option value="TEACHING">Teaching</option>
            <option value="NON-TEACHING">Non-Teaching</option>
          </select>
        )}

        {/* Status — hidden on retired & LIC 6.25% tabs */}
        {active !== 'retired' && active !== 'lic-625' && (
          <select value={fStatus} onChange={e => setFStat(e.target.value)} className={SEL}>
            <option value="">All Statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        )}

        {/* Designation — hidden on LIC 6.25% tab */}
        {active !== 'lic-625' && (
          <select value={fDesig} onChange={e => setFDesig(e.target.value)} className={SEL}>
            <option value="">All Designations</option>
            {DESIGNATIONS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        )}

        {/* Category — only shown when categories exist in data, hidden on LIC 6.25% tab */}
        {categoryOptions.length > 0 && active !== 'lic-625' && (
          <select value={fCategory} onChange={e => setFCat(e.target.value)} className={SEL}>
            <option value="">All Categories</option>
            {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        )}

        {/* Clear */}
        {hasFilters && (
          <button
            onClick={clearAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors"
          >
            <X className="w-3 h-3" /> Clear
          </button>
        )}

        <span className="ml-auto text-[11px] text-gray-400 shrink-0 tabular-nums">
          {displayData.length} record{displayData.length !== 1 ? 's' : ''}
          {hasFilters && <span className="text-sky-500"> · filtered</span>}
        </span>
        </>)}
      </div>

      {/* ── Count chips ──────────────────────────────────────────────────────── */}
      {isPending ? (
        <div className="flex-shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 bg-white/80 border border-amber-200 rounded-full px-2.5 py-0.5 shrink-0">
            <span className="text-[11px] text-amber-600 font-semibold">Pending</span>
            <span className="text-[11px] font-bold text-gray-800">{pendingRows.length}</span>
          </div>
          {pending.months.length > 0 && <span className="text-sky-200 text-xs select-none shrink-0">·</span>}
          {pending.months.map(m => (
            <div key={m.key} className="flex items-center gap-1 bg-white/80 border border-sky-100 rounded-full px-2.5 py-0.5 shrink-0">
              <span className="text-[11px] text-gray-500 font-medium">{shortMonth(m.month)} {m.year}</span>
              <span className="text-[11px] font-bold text-gray-800">
                {pendingRows.filter(p => p.month === m.month && p.year === m.year).length}
              </span>
            </div>
          ))}
        </div>
      ) : (
      <div className="flex-shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 bg-white/80 border border-sky-100 rounded-full px-2.5 py-0.5 shrink-0" style={{ boxShadow: '0 1px 3px rgba(14,165,233,0.07)' }}>
          <span className="text-[11px] text-sky-500 font-semibold">Total</span>
          <span className="text-[11px] font-bold text-gray-800" key={displayData.length} style={{ animation: 'stat-pop 0.28s ease-out' }}>{displayData.length}</span>
        </div>
        <span className="text-sky-200 text-xs select-none shrink-0">·</span>
        <div className="flex items-center gap-1 bg-white/80 border border-sky-100 rounded-full px-2.5 py-0.5 shrink-0">
          <span className="text-[11px] text-gray-500 font-medium">Teaching</span>
          <span className="text-[11px] font-bold text-gray-800" key={`t-${chipStats.teaching}`} style={{ animation: 'stat-pop 0.28s ease-out' }}>{chipStats.teaching}</span>
        </div>
        <div className="flex items-center gap-1 bg-white/80 border border-sky-100 rounded-full px-2.5 py-0.5 shrink-0">
          <span className="text-[11px] text-gray-500 font-medium">Non-Teaching</span>
          <span className="text-[11px] font-bold text-gray-800" key={`nt-${chipStats.nonTeaching}`} style={{ animation: 'stat-pop 0.28s ease-out' }}>{chipStats.nonTeaching}</span>
        </div>
        {chipStats.deptCounts.length > 0 && (
          <>
            <span className="text-sky-200 text-xs select-none shrink-0">·</span>
            {chipStats.deptCounts.map(({ dept, count }) => (
              <div key={dept} className="flex items-center gap-1 bg-white/80 border border-sky-100 rounded-full px-2.5 py-0.5 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: DEPT_COLORS[dept] }} />
                <span className="text-[11px] text-gray-600 font-medium">{dept}</span>
                <span className="text-[11px] font-bold text-gray-800" key={`${dept}-${count}`} style={{ animation: 'stat-pop 0.28s ease-out' }}>{count}</span>
              </div>
            ))}
          </>
        )}
      </div>
      )}

      {/* ── Report title ─────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0">
        <h2 className="text-sm font-bold text-gray-700">{activeDef.title}</h2>
      </div>

      {/* ── Content ──────────────────────────────────────────────────────────── */}
      {isPending ? (
        <PendingDeductionsTable
          rows={pendingRows}
          loading={pending.loading}
          error={pending.error}
          className="flex-1 min-h-0"
        />
      ) : active === 'staff-list' ? (
        <StaffTable
          staff={displayData}
          loading={false}
          isAdmin={false}
          onDelete={() => {}}
          onLeave={() => {}}
          className="flex-1 min-h-0"
        />
      ) : (
        <ReportTable
          reportKey={active}
          data={displayData}
          slipMap={slipMap}
          className="flex-1 min-h-0"
          isAdmin={isAdmin}
          onEditLic={setEditingLic}
        />
      )}

      {editingLic && (
        <LicExtrasModal
          staff={editingLic}
          saving={savingLic}
          onSave={handleSaveLicExtras}
          onClose={() => setEditingLic(null)}
        />
      )}

    </div>
  );
}

// ── Report renderers ────────────────────────────────────────────────────────────

function PendingDeductionsTable({ rows, loading, error, className }: {
  rows: PendingDeduction[]; loading: boolean; error: string | null; className?: string;
}) {
  if (loading) return <div className="py-16 text-center text-sm text-gray-400">Loading deduction payments…</div>;
  if (error)   return <div className="py-16 text-center text-sm text-red-500">{error}</div>;
  if (rows.length === 0) {
    return <div className="py-16 text-center text-sm text-emerald-600">No pending deduction payments in the last {PENDING_MONTH_COUNT} salary months</div>;
  }
  return (
    <Table className={className}>
      <Thead>
        <tr>
          <Th>Sl</Th><Th>Pay Month</Th><Th>Head</Th><Th className="text-right">Amount</Th>
          <Th className="text-center">Status</Th><Th>Last Payment Date</Th><Th>Last Paid For</Th><Th>Last Challan / Ref</Th>
        </tr>
      </Thead>
      <tbody>
        {rows.map((p, i) => (
          <Tr key={`${p.month}_${p.year}_${p.head}`}>
            <Td className="font-mono text-xs text-gray-400 w-10">{i + 1}</Td>
            <Td className="font-medium whitespace-nowrap">{shortMonth(p.month)} {p.year}</Td>
            <Td className="font-semibold">{p.head}</Td>
            <Td className="text-right tabular-nums">{p.amount ? p.amount.toLocaleString('en-IN') : '—'}</Td>
            <Td className="text-center">
              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">PENDING</span>
            </Td>
            <Td className="whitespace-nowrap">{p.lastPaymentDate ? fmtIsoDate(p.lastPaymentDate) : <span className="text-gray-300">{p.lastPaidMonth ? '—' : 'Never'}</span>}</Td>
            <Td className="whitespace-nowrap">{p.lastPaidMonth && p.lastPaidYear ? `${shortMonth(p.lastPaidMonth)} ${p.lastPaidYear}` : '—'}</Td>
            <Td className="text-xs text-gray-600">{p.lastChallanNo || '—'}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

function ReportTable({ reportKey, data, slipMap, className, isAdmin, onEditLic }: {
  reportKey: ReportKey; data: StaffRecord[]; slipMap: Map<string, SalarySlip>; className?: string;
  isAdmin?: boolean; onEditLic?: (s: StaffRecord) => void;
}) {
  if (data.length === 0) {
    return <div className="py-16 text-center text-sm text-gray-300">No records match the current filters</div>;
  }

  if (reportKey === 'lic-625') {
    return (
      <Table className={className}>
        <Thead>
          <tr>
            <Th>Sl</Th><Th>Emp ID</Th><Th>Name</Th><Th className="text-center">Month</Th>
            <Th className="text-center">Year</Th><Th className="whitespace-nowrap">Pay Scale</Th><Th className="text-right">LIC Deduction</Th>
            <Th className="text-right">Extra Policies</Th><Th className="text-right">PLI</Th>
            <Th className="text-right">6.25% of LIC</Th><Th className="text-right">Difference</Th><Th className="text-center">Status</Th>
            {isAdmin && <Th className="text-center no-print">Edit</Th>}
          </tr>
        </Thead>
        <tbody>
          {data.map((s, i) => {
            const r = buildLicRow(s, slipMap);
            const diffColor = typeof r.difference === 'number' && r.difference !== 0 ? 'text-amber-600' : 'text-gray-700';
            return (
              <Tr key={s.id}>
                <Td className="font-mono text-xs text-gray-400 w-10">{i + 1}</Td>
                <Td className="font-mono text-xs">{r.empId}</Td>
                <Td className="font-medium">{r.name}</Td>
                <Td className="text-xs text-center">{r.month || '—'}</Td>
                <Td className="text-xs text-center font-mono">{r.year || '—'}</Td>
                <Td className="font-mono text-xs whitespace-nowrap">{r.payScale || '—'}</Td>
                <Td className="text-right tabular-nums">{r.lic === '' ? '—' : r.lic}</Td>
                <Td className="text-right tabular-nums">{r.extraPolicies}</Td>
                <Td className="text-right tabular-nums">{r.pli}</Td>
                <Td className="text-right tabular-nums">{r.lic625 === '' ? '—' : r.lic625}</Td>
                <Td className={`text-right tabular-nums font-semibold ${diffColor}`}>{r.difference === '' ? '—' : r.difference}</Td>
                <Td className="text-center">
                  {r.status === 'SHORT' ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">SHORT</span>
                  ) : r.status === 'OK' ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-700">OK</span>
                  ) : '—'}
                </Td>
                {isAdmin && (
                  <Td className="text-center no-print">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onEditLic?.(s)}
                      className="px-2 py-1 gap-1"
                      title="Edit Extra Policies / PLI"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </Button>
                  </Td>
                )}
              </Tr>
            );
          })}
        </tbody>
      </Table>
    );
  }

  if (reportKey === 'dor-list') {
    return (
      <Table className={className}>
        <Thead>
          <tr>
            <Th>Sl</Th><Th>Name</Th><Th>Emp ID</Th><Th>Designation</Th>
            <Th>Dept</Th><Th>Status</Th><Th className="text-center">DOB</Th><Th className="text-center">DOR</Th>
          </tr>
        </Thead>
        <tbody>
          {data.map((s, i) => {
            const dor = computeDOR(s.dob) || s.dor;
            return (
              <Tr key={s.id}>
                <Td className="font-mono text-xs text-gray-400 w-10">{i + 1}</Td>
                <Td><span className="font-medium">{s.name}</span></Td>
                <Td className="font-mono text-xs">{s.empId}</Td>
                <Td className="text-xs">{s.designation}</Td>
                <Td><DeptBadge dept={s.dept} /></Td>
                <Td><StatusBadge status={s.status} /></Td>
                <Td className="text-xs text-gray-400 text-center font-mono">{formatDate(s.dob)}</Td>
                <Td className="text-xs text-center font-mono font-semibold text-gray-700">{formatDate(dor)}</Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
    );
  }

  if (reportKey === 'contact-dir') {
    return (
      <Table className={className}>
        <Thead><tr><Th>Sl</Th><Th>Name</Th><Th>Type</Th><Th>Dept</Th><Th>Phone</Th><Th>Email</Th></tr></Thead>
        <tbody>
          {data.map((s, i) => (
            <Tr key={s.id}>
              <Td className="font-mono text-xs text-gray-400 w-10">{i + 1}</Td>
              <Td className="font-medium">{s.name}</Td>
              <Td className="text-xs text-gray-500">{s.type}</Td>
              <Td><DeptBadge dept={s.dept} /></Td>
              <Td>{s.phone || '—'}</Td>
              <Td>{s.email || '—'}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    );
  }

  if (reportKey === 'service-register') {
    return (
      <Table className={className}>
        <Thead><tr><Th>Sl</Th><Th>Name</Th><Th>Emp ID</Th><Th>Dept</Th><Th className="text-center">DOB</Th><Th className="text-center">DOE</Th><Th className="text-center">DOR</Th><Th>Service Years</Th></tr></Thead>
        <tbody>
          {data.map((s, i) => {
            const dor = computeDOR(s.dob) || s.dor;
            return (
              <Tr key={s.id}>
                <Td className="font-mono text-xs text-gray-400 w-10">{i + 1}</Td>
                <Td className="font-medium">{s.name}</Td>
                <Td className="font-mono text-xs">{s.empId}</Td>
                <Td><DeptBadge dept={s.dept} /></Td>
                <Td className="text-xs text-gray-400 text-center font-mono">{formatDate(s.dob)}</Td>
                <Td className="text-center">{formatDate(s.doe)}</Td>
                <Td className="text-center font-mono font-semibold text-gray-700">{formatDate(dor)}</Td>
                <Td className="tabular-nums">{computeServiceYears(s.doe)} yrs</Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
    );
  }

  if (reportKey === 'seniority' || reportKey === 'by-designation') {
    const groups: Record<string, StaffRecord[]> = {};
    data.forEach(s => { if (!groups[s.designation]) groups[s.designation] = []; groups[s.designation].push(s); });
    return (
      <div className={`flex flex-col gap-5 overflow-y-auto ${className ?? ''}`}>
        {Object.entries(groups).map(([group, members]) => (
          <div key={group}>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">{group}</p>
            <StaffMiniTable data={members} scroll={false} />
          </div>
        ))}
      </div>
    );
  }

  return <StaffMiniTable data={data} className={className} />;
}

function StaffMiniTable({ data, className, scroll }: { data: StaffRecord[]; className?: string; scroll?: boolean }) {
  return (
    <Table className={className} scroll={scroll}>
      <Thead>
        <tr>
          <Th>Sl</Th><Th>Name</Th><Th>Emp ID</Th><Th>Designation</Th>
          <Th>Type</Th><Th>Dept</Th><Th>Status</Th><Th>Category</Th><Th className="text-center">DOE</Th>
        </tr>
      </Thead>
      <tbody>
        {data.map((s, i) => (
          <Tr key={s.id}>
            <Td className="font-mono text-xs text-gray-400 w-10">{i + 1}</Td>
            <Td><span className="font-medium">{s.name}</span></Td>
            <Td className="font-mono text-xs">{s.empId}</Td>
            <Td className="text-xs">{s.designation}</Td>
            <Td className="text-xs text-gray-400">{s.type}</Td>
            <Td><DeptBadge dept={s.dept} /></Td>
            <Td><StatusBadge status={s.status} /></Td>
            <Td className="text-xs text-gray-500">{s.category || '—'}</Td>
            <Td className="text-xs text-gray-400 text-center">{formatDate(s.doe)}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

// ── LIC Extra Policies / PLI edit modal ─────────────────────────────────────────

function LicExtrasModal({ staff, saving, onSave, onClose }: {
  staff: StaffRecord;
  saving: boolean;
  onSave: (extraPolicies: number, pli: number) => void;
  onClose: () => void;
}) {
  const [extraPolicies, setExtraPolicies] = useState(staff.licExtraPolicies ?? 0);
  const [pli, setPli] = useState(staff.licPli ?? 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(4px)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="relative w-full bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        style={{ maxWidth: 380, animation: 'modal-enter 0.22s cubic-bezier(0.34,1.26,0.64,1)' }}
      >
        <div className="flex items-start justify-between px-4 pt-4 pb-2.5 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-gray-900 leading-tight">Edit LIC Extras</h2>
            <p className="text-[11px] text-gray-500 mt-0.5">{staff.name} · {staff.empId}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 grid grid-cols-1 gap-3">
          <label className="block">
            <span className="block text-[11px] font-semibold text-gray-500 mb-1">Extra Policies (₹)</span>
            <input
              type="number"
              value={extraPolicies}
              onChange={e => setExtraPolicies(Number(e.target.value))}
              className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-sky-400 focus:border-sky-400"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-gray-500 mb-1">PLI (₹)</span>
            <input
              type="number"
              value={pli}
              onChange={e => setPli(Number(e.target.value))}
              className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-sky-400 focus:border-sky-400"
            />
          </label>
          <p className="text-[10px] text-gray-400 leading-snug">
            These are fixed amounts saved to the staff record and used to compute the 6.25% difference. They will not change when a new salary slip is added.
          </p>
        </div>

        <div className="shrink-0 px-4 py-3 border-t border-gray-100 flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={() => onSave(extraPolicies, pli)} loading={saving} disabled={saving}>
            <Check className="w-3.5 h-3.5" /> Save
          </Button>
        </div>
      </div>
    </div>
  );
}

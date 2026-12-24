import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, X, AlertTriangle, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { getAllStaffFromServer, updateStaffBatch } from '@/firebase/firestore';
import { exportReportToExcel } from '@/utils/exportUtils';
import {
  DETAIL_LABELS, buildDetailEntries, entryGroup, fieldTickKey, isEntryTicked, isFieldTicked,
  parseDetailSheet, resolveChanges, selectedChanges,
  type ChangeKind, type DetailEntry, type EntryGroup, type MatchKind, type Ticks,
} from '@/utils/staffDetailsImport';

interface UpdateDetailsModalProps {
  onClose: () => void;
  onUpdated: (count: number) => void;
}

const GROUPS: { id: EntryGroup; label: string }[] = [
  { id: 'ready',     label: 'Ready' },
  { id: 'review',    label: 'Needs review' },
  { id: 'unmatched', label: 'Not matched' },
  { id: 'unchanged', label: 'No change' },
];

const MATCH_LABELS: Record<MatchKind, { text: string; cls: string }> = {
  'exact':        { text: 'ID & name match',     cls: 'text-[#16A34A]' },
  'name-differs': { text: 'Name differs',        cls: 'text-[#B45309]' },
  'name-only':    { text: 'Emp ID differs',      cls: 'text-[#B45309]' },
  'portal-only':  { text: 'Not in Excel',        cls: 'text-[#6B7280]' },
  'none':         { text: 'Cannot update',       cls: 'text-[#DC2626]' },
};

const KIND_CLS: Record<ChangeKind, string> = {
  fill:     'bg-[#F0FDF4] border-[#BBF7D0]',
  conflict: 'bg-[#FFFBEB] border-[#FDE68A]',
  review:   'bg-[#FFFBEB] border-[#FDE68A]',
  blocked:  'bg-[#FEF2F2] border-[#FECACA]',
};

export function UpdateDetailsModal({ onClose, onUpdated }: UpdateDetailsModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [entries, setEntries]   = useState<DetailEntry[] | null>(null);
  const [ticks, setTicks]       = useState<Ticks>({});
  const [tab, setTab]           = useState<EntryGroup>('ready');
  const [reading, setReading]   = useState(false);
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState('');

  const processFile = async (file: File) => {
    setReading(true);
    setError('');
    setFileName(file.name);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const rows = parseDetailSheet(wb.Sheets[wb.SheetNames[0]]);
      const built = buildDetailEntries(rows, await getAllStaffFromServer());
      setTicks({});
      setEntries(built);
      setTab(GROUPS.find((g) => built.some((e) => entryGroup(e) === g.id))?.id ?? 'ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the file.');
    } finally {
      setReading(false);
    }
  };

  const grouped = useMemo(() => {
    const g: Record<EntryGroup, DetailEntry[]> = { ready: [], review: [], unmatched: [], unchanged: [] };
    entries?.forEach((e) => g[entryGroup(e)].push(e));
    return g;
  }, [entries]);

  const updates = useMemo(
    () => (entries ?? [])
      .map((entry) => ({ staff: entry.staff, changes: selectedChanges(entry, ticks) }))
      .filter((u) => u.changes.length > 0),
    [entries, ticks],
  );
  const fieldCount = updates.reduce((n, u) => n + u.changes.length, 0);

  const handleClose = () => { if (!saving) onClose(); };

  const handleUpdate = async () => {
    setSaving(true);
    setError('');
    try {
      await updateStaffBatch(updates.map(({ staff, changes }) => ({
        id: staff!.id!,
        data: Object.fromEntries(changes.map((c) => [c.field, c.newValue])),
      })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed. Please try again.');
      setSaving(false);
      return;
    }
    exportReportToExcel(
      updates.flatMap(({ staff, changes }) => changes.map((c) => ({
        'EMP ID': staff!.empId, NAME: staff!.name, FIELD: DETAIL_LABELS[c.field],
        'OLD VALUE': c.oldValue, 'NEW VALUE': c.newValue,
      }))),
      'Changes',
      `Staff_Details_Update_Log_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`,
    );
    onUpdated(updates.length);
    onClose();
  };

  const toggle = (key: string, value: boolean) => setTicks((t) => ({ ...t, [key]: value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ animation: 'backdrop-enter 0.2s ease-out' }}>
      <div className="absolute inset-0 bg-black/40" style={{ backdropFilter: 'blur(4px)' }} onClick={handleClose} />
      <div
        role="dialog"
        aria-label="Update staff details from Excel"
        className="relative bg-white rounded-2xl shadow-2xl w-full mx-4 z-10 border border-gray-100 flex flex-col"
        style={{ animation: 'modal-enter 0.25s ease-out', maxWidth: entries ? 1080 : 480, maxHeight: '90vh' }}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5EA] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] flex items-center justify-center">
              <UserCheck className="w-5 h-5 text-[#1B3A6B]" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">Update Staff Details from Excel</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">{fileName || 'Fills blank details on existing staff'}</p>
            </div>
          </div>
          <button onClick={handleClose} aria-label="Close" className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#111827] hover:bg-[#F3F4F6] transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 flex items-start gap-2 p-3 rounded-xl bg-[#FEE2E2] text-[#DC2626] text-xs shrink-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        {!entries ? (
          <div className="p-6 flex flex-col gap-4">
            <button
              type="button"
              disabled={reading}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file && !reading) void processFile(file);
              }}
              className="border-2 border-dashed rounded-2xl p-10 flex flex-col items-center gap-3 cursor-pointer transition-all duration-200 border-[#E2E5EA] hover:border-[#1B3A6B] hover:bg-[#F7F8FA]"
            >
              <Upload className="w-7 h-7 text-[#1B3A6B]" />
              <span className="text-sm font-medium text-[#111827]">
                {reading ? 'Comparing with staff records…' : 'Drop your file here or click to browse'}
              </span>
              <span className="text-xs text-[#6B7280]">Supports .xlsx, .xls, .csv</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void processFile(file);
              }}
            />
            <div className="bg-[#F7F8FA] rounded-xl p-4 text-xs text-[#6B7280] space-y-1.5">
              <p>Needs <strong>Employee ID</strong> and <strong>Name</strong> columns. Also reads Recipient ID, Aadhaar, PAN, bank account, phone, email, caste and category.</p>
              <p>Biometric ID is the last 8 digits of the Aadhaar.</p>
              <p>You can check every change before anything is saved.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 px-6 py-3 bg-[#F7F8FA] border-b border-[#E2E5EA] shrink-0 flex-wrap">
              {GROUPS.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setTab(g.id)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${tab === g.id ? 'bg-[#1B3A6B] text-white border-[#1B3A6B]' : 'bg-white text-[#374151] border-[#E2E5EA] hover:border-[#1B3A6B]'}`}
                >
                  {g.label} ({grouped[g.id].length})
                </button>
              ))}
              <div className="flex-1" />
              <Button variant="secondary" size="sm" disabled={saving} onClick={() => { setEntries(null); setFileName(''); setError(''); }}>
                Change file
              </Button>
              <Button size="sm" loading={saving} disabled={updates.length === 0} onClick={() => { void handleUpdate(); }}>
                Update {updates.length} staff ({fieldCount} fields)
              </Button>
            </div>

            <div className="flex-1 overflow-auto px-6 pb-6 pt-3">
              {grouped[tab].length === 0 ? (
                <p className="py-10 text-center text-xs text-[#9CA3AF]">Nothing here</p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-white z-10">
                    <tr className="border-b-2 border-[#E2E5EA] text-left text-[10px] font-semibold text-[#6B7280] uppercase tracking-wide">
                      <th className="px-2 py-2 w-8"></th>
                      <th className="px-2 py-2">Staff</th>
                      <th className="px-2 py-2">Match</th>
                      <th className="px-2 py-2">Details to update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grouped[tab].map((entry) => (
                      <EntryRow key={entry.key} entry={entry} ticks={ticks} disabled={saving} onToggle={toggle} />
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function EntryRow({ entry, ticks, disabled, onToggle }: {
  entry: DetailEntry;
  ticks: Ticks;
  disabled: boolean;
  onToggle: (key: string, value: boolean) => void;
}) {
  const { staff, row, match } = entry;
  const changes = resolveChanges(entry, ticks);
  const ticked = isEntryTicked(entry, ticks);
  const label = MATCH_LABELS[match];
  const name = staff?.name ?? row?.name ?? '';
  const mismatch = match === 'name-differs' || match === 'name-only';

  return (
    <tr className="border-b border-[#F3F4F6] align-top">
      <td className="px-2 py-2">
        {changes.length > 0 && (
          <input
            type="checkbox"
            aria-label={`Update ${name}`}
            checked={ticked}
            disabled={disabled}
            onChange={(e) => onToggle(entry.key, e.target.checked)}
          />
        )}
      </td>
      <td className="px-2 py-2">
        <div className="font-medium text-[#111827]">{name || '—'}</div>
        <div className="font-mono text-[#6B7280]">{staff?.empId ?? row?.empId}</div>
        {mismatch && (
          <div className="mt-1 text-[#B45309]">Excel: {row?.name} <span className="font-mono">{row?.empId}</span></div>
        )}
      </td>
      <td className="px-2 py-2">
        <span className={`font-medium whitespace-nowrap ${label.cls}`}>{label.text}</span>
        {entry.warnings.map((w) => <div key={w} className="mt-1 text-[#B45309] max-w-60">{w}</div>)}
      </td>
      <td className="px-2 py-2">
        <div className={`flex flex-wrap gap-1.5 ${ticked ? '' : 'opacity-60'}`}>
          {changes.length === 0 && <span className="text-[#9CA3AF]">—</span>}
          {changes.map((c) => (
            <label key={c.field} className={`flex items-start gap-1.5 px-2 py-1 border rounded-lg ${KIND_CLS[c.kind]}`}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={isFieldTicked(entry, c, ticks)}
                disabled={disabled || !ticked || c.kind === 'blocked'}
                onChange={(e) => onToggle(fieldTickKey(entry, c.field), e.target.checked)}
              />
              <span>
                <span className="text-[#6B7280]">{DETAIL_LABELS[c.field]}: </span>
                <span className="font-mono text-[#111827]">
                  {c.oldValue && <>{c.oldValue} → </>}{c.newValue}
                </span>
                {c.note && <span className="block text-[10px] text-[#B45309]">{c.note}</span>}
              </span>
            </label>
          ))}
        </div>
      </td>
    </tr>
  );
}

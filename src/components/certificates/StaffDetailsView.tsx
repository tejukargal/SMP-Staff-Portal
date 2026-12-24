import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SkeletonRow } from '@/components/ui/Spinner';
import { Table, Td, Th, Thead, Tr } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { deleteStaffDetailForm, getRelievingOrders, getStaffDetailForms } from '@/firebase/certificates';
import { useStaff } from '@/hooks/useStaff';
import { dmy } from '@/utils/certificates/letterhead';
import { openPrintHtml } from '@/utils/certificates/printHtml';
import { buildStaffDetailsHTML } from '@/utils/certificates/staffDetails';
import type { RelievingOrder, StaffDetailsForm } from '@/types';
import { FIELD } from './certFormKit';
import { StaffDetailsModal } from './StaffDetailsModal';

const ROW_BTN = 'p-1.5 rounded-lg text-gray-400 hover:bg-sky-50 hover:text-sky-700 transition-colors cursor-pointer';

export function StaffDetailsView() {
  const { staff } = useStaff();
  const { showToast } = useToast();
  const [forms, setForms] = useState<StaffDetailsForm[]>([]);
  const [orders, setOrders] = useState<Map<string, RelievingOrder>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<StaffDetailsForm | 'new' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffDetailsForm | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [f, o] = await Promise.all([getStaffDetailForms(), getRelievingOrders()]);
      setForms(f);
      setOrders(new Map(o.map((x) => [x.id, x])));
    } catch {
      showToast('error', 'Failed to load Details of Staff forms');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void load(); }, [load]);

  const refOf = useCallback((f: StaffDetailsForm) => (f.orderId && orders.get(f.orderId)?.refNo) || '', [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    return forms.filter((f) =>
      !q || `${f.employeeName} ${f.employeeNo} ${f.examinerCode} ${f.branch} ${refOf(f)}`.toUpperCase().includes(q));
  }, [forms, search, refOf]);

  // Only rows still visible count as selected
  const chosen = filtered.filter((f) => selected.has(f.id));
  const allChosen = filtered.length > 0 && chosen.length === filtered.length;

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteStaffDetailForm(deleteTarget.id);
      showToast('success', 'Details of Staff form deleted');
      setDeleteTarget(null);
      await load();
    } catch (e) {
      showToast('error', e instanceof Error ? e.message : 'Failed to delete the form');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex-shrink-0 flex items-center gap-2 flex-wrap">
        <input className={`${FIELD} !w-56`} aria-label="Search" placeholder="Search name, Emp ID, ref…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <span className="text-[11px] text-gray-500">{filtered.length} form{filtered.length === 1 ? '' : 's'}</span>
        <span className="flex-1" />
        {chosen.length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => openPrintHtml(buildStaffDetailsHTML(chosen))}>
            <Printer className="w-3.5 h-3.5" />
            Print {chosen.length} selected
          </Button>
        )}
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="w-3.5 h-3.5" />
          New Details of Staff
        </Button>
      </div>

      <Table className="flex-1 min-h-0">
        <Thead>
          <tr>
            <Th className="w-8">
              <input
                type="checkbox"
                aria-label="Select all"
                checked={allChosen}
                onChange={() => setSelected(allChosen ? new Set() : new Set(filtered.map((f) => f.id)))}
              />
            </Th>
            <Th>Date</Th>
            <Th>Name</Th>
            <Th>Examiner Code</Th>
            <Th>Basic Pay</Th>
            <Th>Relieving Order</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </Thead>
        <tbody>
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={7} />)
          ) : filtered.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-3 py-12 text-center text-sm text-[#6B7280]">
                {forms.length ? 'No forms match this search' : 'No Details of Staff forms issued yet'}
              </td>
            </tr>
          ) : filtered.map((f) => (
            <Tr key={f.id}>
              <Td><input type="checkbox" aria-label={`Select ${f.employeeName}`} checked={selected.has(f.id)} onChange={() => toggle(f.id)} /></Td>
              <Td className="text-xs whitespace-nowrap">{dmy(f.issueDate)}</Td>
              <Td>
                <span className="font-medium">{f.employeeName}</span>
                <span className="block text-[11px] text-gray-500">{[f.designation, f.branch].filter(Boolean).join(' · ')}</span>
              </Td>
              <Td className="text-xs">{f.examinerCode || '—'}</Td>
              <Td className="text-xs">{f.basicPay || '—'}</Td>
              <Td className="text-xs whitespace-nowrap">{refOf(f) || '—'}</Td>
              <Td className="text-right whitespace-nowrap">
                <button className={ROW_BTN} title="Print" aria-label="Print" onClick={() => openPrintHtml(buildStaffDetailsHTML([f]))}><Printer className="w-3.5 h-3.5" /></button>
                <button className={ROW_BTN} title="Edit" aria-label="Edit" onClick={() => setEditing(f)}><Pencil className="w-3.5 h-3.5" /></button>
                <button className={`${ROW_BTN} hover:!bg-red-50 hover:!text-red-600`} title="Delete" aria-label="Delete" onClick={() => setDeleteTarget(f)}><Trash2 className="w-3.5 h-3.5" /></button>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>

      {editing && (
        <StaffDetailsModal
          form={editing === 'new' ? undefined : editing}
          staff={staff}
          onClose={() => setEditing(null)}
          onSaved={(n) => {
            showToast('success', n === 1 ? 'Details of Staff saved' : `${n} Details of Staff forms saved`);
            void load();
          }}
        />
      )}

      <Modal
        open={deleteTarget !== null}
        title="Delete Details of Staff"
        message={<>Delete the form issued to <strong>{deleteTarget?.employeeName}</strong> on {dmy(deleteTarget?.issueDate ?? '')}? This cannot be undone. The relieving order is not affected.</>}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={() => { void handleDelete(); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

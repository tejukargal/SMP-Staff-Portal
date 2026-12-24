import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Download, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SkeletonRow } from '@/components/ui/Spinner';
import { Table, Td, Th, Thead, Tr } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { deleteRelievingOrder, getRelievingOrders, getStaffDetailForms } from '@/firebase/certificates';
import { useStaff } from '@/hooks/useStaff';
import { dmy } from '@/utils/certificates/letterhead';
import { openPrintHtml } from '@/utils/certificates/printHtml';
import {
  buildRelievingOrderHTML, OCCASION_ORDER, OCCASIONS, periodShort, relievingBodyText,
} from '@/utils/certificates/relievingOrder';
import { exportReportToExcel } from '@/utils/exportUtils';
import type { RelievingOccasion, RelievingOrder, StaffDetailsForm } from '@/types';
import { FIELD } from './certFormKit';
import { RelievingOrderModal } from './RelievingOrderModal';

type FormState = { mode: 'new' } | { mode: 'edit' | 'duplicate'; order: RelievingOrder } | null;

const ROW_BTN = 'p-1.5 rounded-lg text-gray-400 hover:bg-sky-50 hover:text-sky-700 transition-colors cursor-pointer';

export function RelievingOrdersView() {
  const { staff, refetch: refetchStaff } = useStaff();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<RelievingOrder[]>([]);
  const [forms, setForms] = useState<Map<string, StaffDetailsForm>>(new Map());
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState('');
  const [occasion, setOccasion] = useState<RelievingOccasion | ''>('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<FormState>(null);
  const [deleteTarget, setDeleteTarget] = useState<RelievingOrder | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, details] = await Promise.all([
        getRelievingOrders(),
        getStaffDetailForms().catch(() => {
          showToast('error', 'Details of Staff could not be loaded, so orders will print without them');
          return [];
        }),
      ]);
      setOrders(list);
      setForms(new Map(details.map((f) => [f.id, f])));
    } catch {
      showToast('error', 'Failed to load relieving orders');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void load(); }, [load]);

  const years = useMemo(() => [...new Set(orders.map((o) => o.refYear))].sort((a, b) => b - a), [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    return orders.filter((o) =>
      (!year || o.refYear === Number(year)) &&
      (!occasion || o.occasion === occasion) &&
      (!q || `${o.name} ${o.empId} ${o.refNo} ${o.workTitle} ${o.details} ${o.venue}`.toUpperCase().includes(q)));
  }, [orders, year, occasion, search]);

  // Only rows still visible count as selected
  const chosen = filtered.filter((o) => selected.has(o.id));
  const allChosen = filtered.length > 0 && chosen.length === filtered.length;

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function print(list: RelievingOrder[]) {
    const sorted = [...list].sort((a, b) => a.refYear - b.refYear || a.serial - b.serial);
    openPrintHtml(buildRelievingOrderHTML(sorted, (o) => forms.get(o.id)));
  }

  function exportExcel() {
    exportReportToExcel(filtered.map((o, i) => ({
      'SL': i + 1,
      'REF NO': o.refNo,
      'DATE': dmy(o.issueDate),
      'NAME': `${o.salutation} ${o.name}`,
      'EMP ID': o.empId,
      'DESIGNATION': o.designation,
      'DEPARTMENT': o.department,
      'OCCASION': OCCASIONS[o.occasion].label,
      'WORK': o.workTitle,
      'DETAILS': o.details,
      'HELD AT': o.venue,
      'PERIOD': periodShort(o),
      'ADDRESSED TO': o.addressee.replace(/\n/g, ' '),
      'ORDER TEXT': relievingBodyText(o),
    })), 'Relieving Orders', `SMP_Relieving_Orders${year ? `_${year}` : ''}`);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteRelievingOrder(deleteTarget);
      showToast('success', `${deleteTarget.refNo} deleted`);
      setDeleteTarget(null);
      await load();
    } catch (e) {
      showToast('error', e instanceof Error ? e.message : 'Failed to delete the relieving order');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex-shrink-0 flex items-center gap-2 flex-wrap">
        <input className={`${FIELD} !w-56`} aria-label="Search" placeholder="Search name, ref, venue…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={`${FIELD} !w-auto`} aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">All years</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select className={`${FIELD} !w-auto`} aria-label="Occasion" value={occasion} onChange={(e) => setOccasion(e.target.value as RelievingOccasion | '')}>
          <option value="">All occasions</option>
          {OCCASION_ORDER.map((o) => <option key={o} value={o}>{OCCASIONS[o].label}</option>)}
        </select>
        <span className="text-[11px] text-gray-500">{filtered.length} order{filtered.length === 1 ? '' : 's'}</span>
        <span className="flex-1" />
        {chosen.length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => print(chosen)}>
            <Printer className="w-3.5 h-3.5" />
            Print {chosen.length} selected
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={exportExcel} disabled={!filtered.length}>
          <Download className="w-3.5 h-3.5" />
          Excel
        </Button>
        <Button size="sm" onClick={() => setForm({ mode: 'new' })}>
          <Plus className="w-3.5 h-3.5" />
          New Relieving Order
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
                onChange={() => setSelected(allChosen ? new Set() : new Set(filtered.map((o) => o.id)))}
              />
            </Th>
            <Th>Ref No.</Th>
            <Th>Date</Th>
            <Th>Name</Th>
            <Th>Work</Th>
            <Th>Held at</Th>
            <Th>Period</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </Thead>
        <tbody>
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={8} />)
          ) : filtered.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-3 py-12 text-center text-sm text-[#6B7280]">
                {orders.length ? 'No orders match these filters' : 'No relieving orders issued yet'}
              </td>
            </tr>
          ) : filtered.map((o) => (
            <Tr key={o.id}>
              <Td><input type="checkbox" aria-label={`Select ${o.refNo}`} checked={selected.has(o.id)} onChange={() => toggle(o.id)} /></Td>
              <Td className="text-xs font-semibold whitespace-nowrap">
                {o.refNo}
                {forms.has(o.id) && <span className="block text-[10px] font-medium text-sky-600" title="Printed together with this order">+ Details of Staff</span>}
              </Td>
              <Td className="text-xs whitespace-nowrap">{dmy(o.issueDate)}</Td>
              <Td>
                <span className="font-medium">{o.salutation} {o.name}</span>
                <span className="block text-[11px] text-gray-500">{[o.designation, o.department].filter(Boolean).join(' · ')}</span>
              </Td>
              <Td className="text-xs">
                {o.workTitle}
                <span className="block text-[11px] text-gray-500">{o.details}</span>
              </Td>
              <Td className="text-xs">{o.venue || '—'}</Td>
              <Td className="text-xs whitespace-nowrap">{periodShort(o)}</Td>
              <Td className="text-right whitespace-nowrap">
                <button className={ROW_BTN} title="Print" aria-label="Print" onClick={() => print([o])}><Printer className="w-3.5 h-3.5" /></button>
                <button className={ROW_BTN} title="Edit" aria-label="Edit" onClick={() => setForm({ mode: 'edit', order: o })}><Pencil className="w-3.5 h-3.5" /></button>
                <button className={ROW_BTN} title="Duplicate for other staff" aria-label="Duplicate for other staff" onClick={() => setForm({ mode: 'duplicate', order: o })}><Copy className="w-3.5 h-3.5" /></button>
                <button className={`${ROW_BTN} hover:!bg-red-50 hover:!text-red-600`} title="Delete" aria-label="Delete" onClick={() => setDeleteTarget(o)}><Trash2 className="w-3.5 h-3.5" /></button>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>

      {form && (
        <RelievingOrderModal
          mode={form.mode}
          order={form.mode === 'new' ? undefined : form.order}
          staff={staff}
          onClose={() => setForm(null)}
          onSaved={(saved) => {
            showToast('success', `Relieving order saved: ${saved.map((o) => o.refNo).join(', ')}`);
            void load();
            refetchStaff();
          }}
        />
      )}

      <Modal
        open={deleteTarget !== null}
        title="Delete Relieving Order"
        message={
          <>
            Delete <strong>{deleteTarget?.refNo}</strong> issued to <strong>{deleteTarget?.name}</strong>? This cannot be undone.
            If it has the latest serial number, that number will be used again for the next order.
            {deleteTarget && forms.has(deleteTarget.id) && ' Its Details of Staff form is kept in the Details of Staff tab.'}
          </>
        }
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={() => { void handleDelete(); }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

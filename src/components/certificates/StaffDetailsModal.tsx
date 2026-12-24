import { useDeferredValue, useState } from 'react';
import { ChevronDown, ChevronRight, ClipboardList, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { createStaffDetailForms, updateStaffDetailForm } from '@/firebase/certificates';
import { useStaffDetails } from '@/hooks/useStaffDetails';
import { isIsoDate, todayIso } from '@/utils/certificates/letterhead';
import { openPrintHtml } from '@/utils/certificates/printHtml';
import { buildStaffDetailsHTML, cleanStaffDetails, defaultStaffDetails } from '@/utils/certificates/staffDetails';
import type { StaffDetailsForm, StaffRecord } from '@/types';
import { DmyDateInput, Label, ScaledPreview, Section } from './certFormKit';
import { StaffDetailsFields } from './StaffDetailsFields';
import { StaffSearch } from './StaffSearch';

interface Props {
  /** The form being edited; a new one is issued without it. */
  form?: StaffDetailsForm;
  staff: StaffRecord[];
  initialStaff?: StaffRecord;
  onClose: () => void;
  onSaved: (count: number) => void;
}

/** Issues "Details of Staff" forms on their own, without a relieving order. */
export function StaffDetailsModal({ form, staff, initialStaff, onClose, onSaved }: Props) {
  const firstId = form?.staffId ?? initialStaff?.id;
  const [ids, setIds] = useState<string[]>(firstId ? [firstId] : []);
  const [open, setOpen] = useState(firstId ?? '');
  const [issueDate, setIssueDate] = useState(form?.issueDate ?? todayIso());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const state = useStaffDetails(staff, ids, true, form?.id);

  const shownId = ids.includes(open) ? open : ids[0];
  const previewHtml = useDeferredValue(
    buildStaffDetailsHTML([shownId ? state.get(shownId) : defaultStaffDetails(undefined, null, undefined)]));

  async function save(print: boolean) {
    if (!ids.length) { setError('Add at least one staff member.'); return; }
    if (!isIsoDate(issueDate)) { setError('Enter the date of issue as dd/mm/yyyy.'); return; }
    if (state.failed) { setError('Earlier forms could not be loaded. Close this window and try again.'); return; }

    // Opened inside the click; after the await the browser would block it
    const printWindow = print ? window.open('', '_blank') : null;
    setSaving(true);
    setError('');
    try {
      const items = ids.map((staffId) => ({ staffId, details: cleanStaffDetails(state.get(staffId)) }));
      if (form) await updateStaffDetailForm(form, issueDate, items[0].details);
      else await createStaffDetailForms(issueDate, items);
      if (print) openPrintHtml(buildStaffDetailsHTML(items.map((i) => i.details)), printWindow);
      onSaved(items.length);
      onClose();
    } catch (e) {
      printWindow?.close();
      setError(e instanceof Error ? e.message : 'Could not save the form.');
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3"
      style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(4px)', animation: 'backdrop-enter 0.2s ease-out' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Details of staff"
        className="w-full max-w-[1120px] max-h-[94vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        style={{ animation: 'modal-enter 0.22s ease-out' }}
      >
        <div className="flex items-center gap-2.5 px-5 py-3 border-b border-[#F0F2F5] shrink-0">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-sky-50">
            <ClipboardList className="w-3.5 h-3.5 text-sky-600" />
          </div>
          <h2 className="flex-1 text-[14px] font-semibold text-[#111827]">{form ? 'Edit' : 'New'} Details of Staff</h2>
          <button onClick={onClose} disabled={saving} aria-label="Close" className="p-1.5 rounded-lg text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#374151] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid lg:grid-cols-2 overflow-hidden">
          <div className="overflow-y-auto px-5 py-4 space-y-5">
            <Section title="Staff">
              {ids.map((id) => (
                <div key={id} className="rounded-lg border border-[#E5E7EB] p-2.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={id === shownId}
                      onClick={() => setOpen(id)}
                      className="flex-1 min-w-0 flex items-center gap-1.5 text-left text-xs font-semibold text-[#111827] cursor-pointer"
                    >
                      {id === shownId ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      <span className="truncate">{state.get(id).employeeName || form?.employeeName}</span>
                    </button>
                    {!form && (
                      <button
                        type="button"
                        aria-label={`Remove ${state.get(id).employeeName}`}
                        onClick={() => setIds((list) => list.filter((x) => x !== id))}
                        className="p-1 rounded text-[#9CA3AF] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {id === shownId && <StaffDetailsFields staffId={id} state={state} />}
                </div>
              ))}
              {!form && (
                <StaffSearch
                  staff={staff}
                  chosenIds={ids}
                  onPick={(s) => { setIds((list) => [...list, s.id!]); setOpen(s.id!); setError(''); }}
                />
              )}
            </Section>
            <Section title="Register">
              <label className="block max-w-[200px]">
                <Label hint="not printed">Date of issue</Label>
                <DmyDateInput value={issueDate} onChange={setIssueDate} />
              </label>
            </Section>
          </div>

          <div className="hidden lg:block overflow-y-auto border-l border-[#F0F2F5] bg-[#F8FAFC] px-5 py-4 [scrollbar-gutter:stable]">
            <p className="h-6 mb-2 text-[11px] text-[#6B7280]">Preview</p>
            <ScaledPreview html={previewHtml} />
          </div>
        </div>

        <div className="shrink-0 px-5 py-3 border-t border-[#F0F2F5] flex items-center gap-2">
          <p role="alert" className="flex-1 min-w-0 text-xs text-red-600">{error}</p>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="secondary" size="sm" onClick={() => { void save(false); }} disabled={saving || state.loading}>Save</Button>
          <Button size="sm" onClick={() => { void save(true); }} loading={saving} disabled={state.loading}>
            <Printer className="w-3.5 h-3.5" />
            Save &amp; Print
          </Button>
        </div>
      </div>
    </div>
  );
}

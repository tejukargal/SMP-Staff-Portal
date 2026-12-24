import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, FileOutput, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  createRelievingOrders, estRefNo, getRelievingOrders, peekNextEstSerial, updateRelievingOrder,
  type SerialChoice, type TitleUpdates,
} from '@/firebase/certificates';
import { DEPT_FULL, DESIGNATION_FULL, SALUTATIONS } from '@/constants/enums';
import { useStaffDetails } from '@/hooks/useStaffDetails';
import { dmy, isIsoDate, todayIso } from '@/utils/certificates/letterhead';
import { openPrintHtml } from '@/utils/certificates/printHtml';
import {
  buildRelievingOrderHTML, buildRelievingTemplate, OCCASION_ORDER, OCCASIONS, occasionDefaults,
  periodShort, periodsOverlap, STAFF_MARK,
} from '@/utils/certificates/relievingOrder';
import { buildStaffDetailsHTML, cleanStaffDetails } from '@/utils/certificates/staffDetails';
import type {
  RelievingDetails, RelievingOccasion, RelievingOrder, RelievingPeriodMode, RelievingPerson, Salutation, StaffDetails, StaffRecord,
} from '@/types';
import { DmyDateInput, FIELD, Label, ScaledPreview, Section, Segmented } from './certFormKit';
import { StaffDetailsFields } from './StaffDetailsFields';
import { StaffSearch } from './StaffSearch';

interface Props {
  mode: 'new' | 'edit' | 'duplicate';
  /** The order being edited, or the one whose details are copied. */
  order?: RelievingOrder;
  staff: StaffRecord[];
  initialStaff?: StaffRecord;
  onClose: () => void;
  onSaved: (orders: RelievingOrder[]) => void;
}

const PERIOD_OPTIONS: { value: RelievingPeriodMode; label: string }[] = [
  { value: 'open', label: 'From – till the end' },
  { value: 'range', label: 'From – To' },
  { value: 'single', label: 'One day' },
];

const PREVIEW_OPTIONS: { value: 'order' | 'form'; label: string }[] = [
  { value: 'order', label: 'Relieving order' },
  { value: 'form', label: 'Details of Staff' },
];

const OCCASION_OPTIONS = OCCASION_ORDER.map((o) => ({ value: o, label: OCCASIONS[o].label }));

const SAMPLE_PERSON: RelievingPerson = {
  staffId: '', empId: '', salutation: 'Sri.', name: 'STAFF NAME', designation: 'Designation', department: 'Department',
};

function toPerson(s: StaffRecord): RelievingPerson {
  return {
    staffId: s.id ?? '',
    empId: s.empId,
    salutation: s.salutation ?? 'Sri.',
    name: s.name,
    designation: DESIGNATION_FULL[s.designation] ?? s.designation,
    department: DEPT_FULL[s.dept] ?? s.dept,
  };
}

function initialDetails({ mode, order }: Props): RelievingDetails {
  if (order) {
    return {
      issueDate: mode === 'edit' ? order.issueDate : todayIso(),
      addressee: order.addressee,
      occasion: order.occasion,
      workTitle: order.workTitle,
      details: order.details,
      venue: order.venue,
      authority: order.authority,
      letterNo: order.letterNo,
      letterDate: order.letterDate,
      periodMode: order.periodMode,
      from: order.from,
      to: order.to,
      ...(order.bodyOverride ? { bodyOverride: order.bodyOverride } : {}),
    };
  }
  return {
    issueDate: todayIso(),
    addressee: 'The Principal\n',
    occasion: 'VALUATION',
    ...occasionDefaults('VALUATION'),
    venue: '',
    letterNo: '',
    letterDate: '',
    from: todayIso(),
    to: '',
  };
}

function initialPeople({ mode, order, initialStaff }: Props): RelievingPerson[] {
  if (mode === 'edit' && order) {
    const { staffId, empId, salutation, name, designation, department } = order;
    return [{ staffId, empId, salutation, name, designation, department }];
  }
  return initialStaff ? [toPerson(initialStaff)] : [];
}

function validate(d: RelievingDetails, people: RelievingPerson[], serial: SerialChoice): string {
  if (typeof serial === 'number' && serial < 1) return 'The serial number must be 1 or more, or left blank.';
  if (!isIsoDate(d.issueDate)) return 'Enter the date of issue as dd/mm/yyyy.';
  if (!people.length) return 'Add at least one staff member.';
  if (!d.addressee.trim()) return 'Enter who the order is addressed to.';
  if (!d.workTitle.trim()) return 'Enter the work the staff member is relieved for.';
  if (d.letterDate && !isIsoDate(d.letterDate)) return 'Enter the letter date as dd/mm/yyyy, or clear it.';
  if (!isIsoDate(d.from)) return 'Enter the relieving date as dd/mm/yyyy.';
  if (d.periodMode === 'range') {
    if (!isIsoDate(d.to)) return 'Enter the To date as dd/mm/yyyy.';
    if (d.to < d.from) return 'The To date is before the From date.';
  }
  if (d.bodyOverride !== undefined && !d.bodyOverride.includes(STAFF_MARK)) {
    return `The order text must contain ${STAFF_MARK}, where the staff details are printed.`;
  }
  return '';
}

function clean(d: RelievingDetails): RelievingDetails {
  const { bodyOverride, ...rest } = d;
  const out: RelievingDetails = {
    ...rest,
    addressee: d.addressee.split('\n').map((l) => l.trim()).filter(Boolean).join('\n'),
    workTitle: d.workTitle.trim(),
    details: d.details.trim(),
    venue: d.venue.trim(),
    authority: d.authority.trim(),
    letterNo: d.letterNo.trim(),
    to: d.periodMode === 'range' ? d.to : '',
  };
  // Keep an override only if it differs from the generated wording
  const text = bodyOverride?.trim();
  return text && text !== buildRelievingTemplate(out) ? { ...out, bodyOverride: text } : out;
}

function distinct(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function RelievingOrderModal(props: Props) {
  const { mode, order, staff, onClose, onSaved } = props;
  const isEdit = mode === 'edit' && !!order;

  const [details, setDetails] = useState(() => initialDetails(props));
  const [people, setPeople] = useState(() => initialPeople(props));
  const [serialAuto, setSerialAuto] = useState(!isEdit);
  const [serialText, setSerialText] = useState(isEdit && order.serial ? String(order.serial) : '');
  const [nextSerial, setNextSerial] = useState(0);
  const [history, setHistory] = useState<RelievingOrder[]>([]);
  const [formChoice, setFormChoice] = useState<boolean | null>(null);
  const [openForm, setOpenForm] = useState('');
  const [previewDoc, setPreviewDoc] = useState<'order' | 'form'>('order');
  const [previewIndex, setPreviewIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const refYear = Number(isIsoDate(details.issueDate) ? details.issueDate.slice(0, 4) : todayIso().slice(0, 4));

  // Earlier orders supply the suggestions and the clash warning; the form works without them
  useEffect(() => {
    getRelievingOrders().then(setHistory).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setNextSerial(0);
    peekNextEstSerial(refYear).then((n) => { if (!cancelled) setNextSerial(n); }).catch(() => {});
    return () => { cancelled = true; };
  }, [refYear]);

  // Details of Staff, issued along with the order
  const staffIds = useMemo(() => people.map((p) => p.staffId), [people]);
  const usualForm = !isEdit && (details.occasion === 'VALUATION' || details.occasion === 'TRAINING');
  const [formsWanted, setFormsWanted] = useState(usualForm);
  const forms = useStaffDetails(staff, staffIds, formsWanted, isEdit ? order.id : undefined);
  const hasSavedForm = !!forms.saved;
  const withForms = hasSavedForm || (formChoice ?? usualForm);
  useEffect(() => setFormsWanted(withForms), [withForms]);

  function set(patch: Partial<RelievingDetails>) {
    setDetails((d) => ({ ...d, ...patch }));
    setError('');
  }

  function setPerson(i: number, patch: Partial<RelievingPerson>) {
    setPeople((list) => list.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  }

  function changeOccasion(occasion: RelievingOccasion) {
    // Replace only what still holds the previous occasion's defaults
    const before = occasionDefaults(details.occasion);
    const after = occasionDefaults(occasion);
    const pick = (key: 'workTitle' | 'details' | 'authority') =>
      !details[key].trim() || details[key] === before[key] ? after[key] : details[key];
    set({
      occasion,
      workTitle: pick('workTitle'),
      details: pick('details'),
      authority: pick('authority'),
      periodMode: details.periodMode === before.periodMode ? after.periodMode : details.periodMode,
    });
  }

  const clashes = useMemo(() => {
    if (!isIsoDate(details.from) || (details.periodMode === 'range' && !isIsoDate(details.to))) return [];
    return history.filter((o) =>
      !(isEdit && o.id === order.id) && people.some((p) => p.staffId === o.staffId) && periodsOverlap(details, o));
  }, [history, people, details, isEdit, order]);

  const suggestions = useMemo(() => ({
    addressee: distinct(history.map((o) => o.addressee)),
    venue: distinct(history.map((o) => o.venue)),
    authority: distinct(['BTE', 'DTE', ...history.map((o) => o.authority)]),
    details: distinct(history.map((o) => o.details)),
  }), [history]);

  const serial: SerialChoice = serialAuto ? 'auto' : serialText ? Number(serialText) : 'none';
  const firstSerial = serial === 'auto' ? nextSerial : serial === 'none' ? 0 : serial;
  const shown = Math.min(previewIndex, Math.max(0, people.length - 1));
  const showForm = previewDoc === 'form' && withForms && people.length > 0;
  const previewHtml = useDeferredValue(showForm ? buildStaffDetailsHTML([forms.get(people[shown].staffId)]) : buildRelievingOrderHTML([{
    ...details,
    ...(people[shown] ?? SAMPLE_PERSON),
    refNo: estRefNo(refYear, firstSerial ? firstSerial + shown : 0),
  }]));

  async function save(print: boolean) {
    const problem = validate(details, people, serial);
    if (problem) { setError(problem); return; }
    if (withForms && forms.failed) {
      setError('Earlier Details of Staff forms could not be loaded. Try again, or untick that section.');
      return;
    }

    // Opened inside the click; after the await the browser would block it
    const printWindow = print ? window.open('', '_blank') : null;
    setSaving(true);
    setError('');
    try {
      const titles: TitleUpdates = {};
      for (const p of people) {
        const record = staff.find((s) => s.id === p.staffId);
        if (record && record.salutation !== p.salutation) titles[p.staffId] = p.salutation;
      }
      const data = clean(details);
      const staffForms: Record<string, StaffDetails> = withForms
        ? Object.fromEntries(staffIds.map((id) => [id, cleanStaffDetails(forms.get(id))]))
        : {};
      const saved = isEdit
        ? [await updateRelievingOrder(order, data, people[0], serial, titles, staffForms[people[0].staffId])]
        : await createRelievingOrders(data, people, serial, titles, staffForms);
      if (print) openPrintHtml(buildRelievingOrderHTML(saved, (o) => staffForms[o.staffId]), printWindow);
      onSaved(saved);
      onClose();
    } catch (e) {
      printWindow?.close();
      setError(e instanceof Error ? e.message : 'Could not save the relieving order.');
      setSaving(false);
    }
  }

  const lastSerial = firstSerial + people.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3"
      style={{ background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(4px)', animation: 'backdrop-enter 0.2s ease-out' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Relieving order"
        className="w-full max-w-[1120px] max-h-[94vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        style={{ animation: 'modal-enter 0.22s ease-out' }}
      >
        {/* Header */}
        <div className="flex items-center gap-2.5 px-5 py-3 border-b border-[#F0F2F5] shrink-0">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-sky-50">
            <FileOutput className="w-3.5 h-3.5 text-sky-600" />
          </div>
          <h2 className="flex-1 text-[14px] font-semibold text-[#111827]">
            {isEdit ? `Edit Relieving Order · ${order.refNo}` : mode === 'duplicate' ? 'New Relieving Order (details copied)' : 'New Relieving Order'}
          </h2>
          <button onClick={onClose} disabled={saving} aria-label="Close" className="p-1.5 rounded-lg text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#374151] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid lg:grid-cols-2 overflow-hidden">
          {/* Form */}
          <div className="overflow-y-auto px-5 py-4 space-y-5">
            <Section title="Staff">
              {people.map((p, i) => (
                <div key={p.staffId} className="rounded-lg border border-[#E5E7EB] p-2.5 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Title"
                      className={`${FIELD} !w-[72px]`}
                      value={p.salutation}
                      onChange={(e) => setPerson(i, { salutation: e.target.value as Salutation })}
                    >
                      {SALUTATIONS.map((s) => <option key={s}>{s}</option>)}
                    </select>
                    <span className="flex-1 min-w-0 truncate text-xs font-semibold text-[#111827]">
                      {p.name} <span className="font-mono font-normal text-[#9CA3AF]">{p.empId}</span>
                    </span>
                    {!isEdit && (
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => setPeople((list) => list.filter((_, j) => j !== i))}
                        className="p-1 rounded text-[#9CA3AF] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input aria-label="Designation" placeholder="Designation" className={FIELD} value={p.designation} onChange={(e) => setPerson(i, { designation: e.target.value })} />
                    <input aria-label="Department" placeholder="Department" className={FIELD} value={p.department} onChange={(e) => setPerson(i, { department: e.target.value })} />
                  </div>
                </div>
              ))}

              {!isEdit && (
                <div>
                  <StaffSearch
                    staff={staff}
                    chosenIds={staffIds}
                    onPick={(s) => { setPeople((list) => [...list, toPerson(s)]); setError(''); }}
                  />
                  {people.length > 1 && (
                    <p className="mt-1.5 text-[11px] text-[#6B7280]">{people.length} separate orders will be issued, one for each person.</p>
                  )}
                </div>
              )}

              {clashes.length > 0 && (
                <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  <div>
                    Already relieved around these dates:
                    {clashes.map((o) => (
                      <div key={o.id}>{o.name}: {o.workTitle}, {periodShort(o)} ({o.refNo})</div>
                    ))}
                  </div>
                </div>
              )}
            </Section>

            <Section title="Reference">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <Label hint={serial === 'auto' ? 'automatic' : serial === 'none' ? 'no number' : 'typed'}>Serial number</Label>
                  <input
                    className={FIELD}
                    inputMode="numeric"
                    value={serialAuto ? nextSerial || '' : serialText}
                    onChange={(e) => { setSerialAuto(false); setSerialText(e.target.value.replace(/\D/g, '').slice(0, 5)); setError(''); }}
                  />
                </label>
                <label className="block">
                  <Label>Date of issue</Label>
                  <DmyDateInput value={details.issueDate} onChange={(issueDate) => set({ issueDate })} />
                </label>
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Ref: <span className="font-medium text-[#111827]">{estRefNo(refYear, firstSerial)}</span>
                {firstSerial > 0 && people.length > 1 && <> to <span className="font-medium text-[#111827]">{estRefNo(refYear, lastSerial)}</span></>}
                {!serialAuto && (
                  <button type="button" onClick={() => setSerialAuto(true)} className="ml-2 text-sky-600 hover:underline cursor-pointer">Use next free number</button>
                )}
              </p>
            </Section>

            <Section title="Addressed to">
              {suggestions.addressee.length > 0 && (
                <select aria-label="Use an earlier address" className={FIELD} value="" onChange={(e) => set({ addressee: e.target.value })}>
                  <option value="">Use an earlier address…</option>
                  {suggestions.addressee.map((a) => <option key={a} value={a}>{a.replace(/\n/g, ' ')}</option>)}
                </select>
              )}
              <label className="block">
                <Label hint="one line per printed line">To,</Label>
                <textarea
                  className={`${FIELD} resize-y`}
                  rows={4}
                  placeholder={"The Principal\nGovernment Residential\nWomen's Polytechnic,\nShivamogga"}
                  value={details.addressee}
                  onChange={(e) => set({ addressee: e.target.value })}
                />
              </label>
            </Section>

            <Section title="Occasion">
              <Segmented value={details.occasion} options={OCCASION_OPTIONS} onChange={changeOccasion} />
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <Label hint="printed in bold">Work</Label>
                  <input className={FIELD} value={details.workTitle} onChange={(e) => set({ workTitle: e.target.value })} />
                </label>
                <label className="block">
                  <Label hint="optional">Details</Label>
                  <input className={FIELD} list="ro-details" placeholder={OCCASIONS[details.occasion].detailsHint} value={details.details} onChange={(e) => set({ details: e.target.value })} />
                </label>
              </div>
              <label className="block">
                <Label hint="optional">Held at</Label>
                <input className={FIELD} list="ro-venue" placeholder="e.g. GRWP Shivamogga" value={details.venue} onChange={(e) => set({ venue: e.target.value })} />
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                <label className="block">
                  <Label hint="optional">Instructions from</Label>
                  <input className={FIELD} list="ro-authority" placeholder="e.g. BTE" value={details.authority} onChange={(e) => set({ authority: e.target.value })} />
                </label>
                <label className="block">
                  <Label hint="optional">Letter No.</Label>
                  <input className={FIELD} value={details.letterNo} onChange={(e) => set({ letterNo: e.target.value })} />
                </label>
                <label className="block">
                  <Label hint="optional">Letter date</Label>
                  <DmyDateInput value={details.letterDate} onChange={(letterDate) => set({ letterDate })} />
                </label>
              </div>
              <datalist id="ro-details">{suggestions.details.map((v) => <option key={v} value={v} />)}</datalist>
              <datalist id="ro-venue">{suggestions.venue.map((v) => <option key={v} value={v} />)}</datalist>
              <datalist id="ro-authority">{suggestions.authority.map((v) => <option key={v} value={v} />)}</datalist>
            </Section>

            <Section title="Period">
              <Segmented value={details.periodMode} options={PERIOD_OPTIONS} onChange={(periodMode) => set({ periodMode })} />
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <Label>{details.periodMode === 'single' ? 'Date' : 'From'}</Label>
                  <DmyDateInput value={details.from} onChange={(from) => set({ from })} />
                </label>
                {details.periodMode === 'range' && (
                  <label className="block">
                    <Label>To</Label>
                    <DmyDateInput value={details.to} onChange={(to) => set({ to })} />
                  </label>
                )}
              </div>
            </Section>

            <Section title="Order text">
              <textarea
                aria-label="Order text"
                className={`${FIELD} resize-y leading-relaxed`}
                rows={5}
                value={details.bodyOverride ?? buildRelievingTemplate(details)}
                onChange={(e) => set({ bodyOverride: e.target.value })}
              />
              <p className="text-[11px] text-[#6B7280]">
                {details.bodyOverride !== undefined ? (
                  <>
                    <span className="text-amber-700">Edited by hand: the occasion and period fields no longer change this text.</span>{' '}
                    <button type="button" onClick={() => set({ bodyOverride: undefined })} className="text-sky-600 hover:underline cursor-pointer">Reset</button>
                  </>
                ) : (
                  <>Written from the fields above; edit it if needed. {STAFF_MARK} is replaced by each person&apos;s name, designation and department.</>
                )}
              </p>
            </Section>

            <Section title="Details of Staff">
              <label className="flex items-center gap-2 text-xs text-[#374151]">
                <input
                  type="checkbox"
                  checked={withForms}
                  disabled={hasSavedForm}
                  onChange={(e) => { setFormChoice(e.target.checked); setError(''); }}
                />
                Also issue Details of Staff, printed after {people.length > 1 ? 'each' : 'the'} order
              </label>
              {hasSavedForm && <p className="text-[11px] text-[#6B7280]">Already issued with this order. It can be deleted in the Details of Staff tab.</p>}
              {withForms && !people.length && <p className="text-[11px] text-[#6B7280]">Add staff above to fill in their details.</p>}
              {withForms && people.map((p, i) => {
                const expanded = people.length === 1 || openForm === p.staffId;
                return (
                  <div key={p.staffId} className="rounded-lg border border-[#E5E7EB] p-2.5 space-y-2.5">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => { setOpenForm(expanded ? '' : p.staffId); setPreviewIndex(i); setPreviewDoc('form'); }}
                      className="w-full flex items-center gap-1.5 text-left text-xs font-semibold text-[#111827] cursor-pointer"
                    >
                      {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      {p.name}
                    </button>
                    {expanded && <StaffDetailsFields staffId={p.staffId} state={forms} />}
                  </div>
                );
              })}
            </Section>
          </div>

          {/* Preview. The scrollbar gutter is reserved so that the scrollbar can't resize the preview in a loop. */}
          <div className="hidden lg:block overflow-y-auto border-l border-[#F0F2F5] bg-[#F8FAFC] px-5 py-4 [scrollbar-gutter:stable]">
            <div className="flex items-center justify-between h-6 mb-2 text-[11px] text-[#6B7280]">
              {withForms && people.length > 0 ? (
                <Segmented value={previewDoc} options={PREVIEW_OPTIONS} onChange={setPreviewDoc} />
              ) : (
                <span>Preview{isIsoDate(details.issueDate) ? ` · ${dmy(details.issueDate)}` : ''}</span>
              )}
              {people.length > 1 && (
                <span className="flex items-center gap-1">
                  <button type="button" aria-label="Previous order" disabled={shown === 0} onClick={() => setPreviewIndex(shown - 1)} className="p-0.5 rounded hover:bg-white disabled:opacity-30 cursor-pointer">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  {shown + 1} of {people.length}
                  <button type="button" aria-label="Next order" disabled={shown === people.length - 1} onClick={() => setPreviewIndex(shown + 1)} className="p-0.5 rounded hover:bg-white disabled:opacity-30 cursor-pointer">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </span>
              )}
            </div>
            <ScaledPreview html={previewHtml} />
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 border-t border-[#F0F2F5] flex items-center gap-2">
          <p role="alert" className="flex-1 min-w-0 text-xs text-red-600">{error}</p>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="secondary" size="sm" onClick={() => { void save(false); }} disabled={saving || forms.loading}>Save</Button>
          <Button size="sm" onClick={() => { void save(true); }} loading={saving} disabled={forms.loading}>
            <Printer className="w-3.5 h-3.5" />
            Save &amp; Print
          </Button>
        </div>
      </div>
    </div>
  );
}

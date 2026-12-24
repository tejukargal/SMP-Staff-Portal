import type {
  RelievingDetails, RelievingOccasion, RelievingOrder, RelievingPerson, RelievingPeriodMode, StaffDetails,
} from '@/types';
import { buildPrintDocument, dmy, esc, letterPage } from './letterhead';
import { STAFF_DETAILS_CSS, staffDetailsPage } from './staffDetails';

/** Stands for the staff member's details in the order text. */
export const STAFF_MARK = '{staff}';

interface OccasionPreset {
  label: string;
  /** Default bold work title. */
  title: string;
  /** Word printed before the title. */
  article: string;
  /** Word printed after the title, e.g. "Digital Valuation *work* of …". */
  noun: string;
  /** Joins the title to the details. */
  join: string;
  /** "till the end of the …" */
  end: string;
  period: RelievingPeriodMode;
  authority: string;
  /** Details default to the current semester exam. */
  exam: boolean;
  detailsHint: string;
}

export const OCCASIONS: Record<RelievingOccasion, OccasionPreset> = {
  VALUATION:      { label: 'Valuation',             title: 'Digital Valuation',     article: '',    noun: 'work', join: 'of',  end: 'work',        period: 'open',   authority: 'BTE', exam: true,  detailsHint: 'e.g. NOV/DEC SEMESTER EXAM-2026' },
  TRAINING:       { label: 'Training',              title: 'Training Programme',    article: 'the', noun: '',     join: 'on',  end: 'programme',   period: 'range',  authority: '',    exam: false, detailsHint: 'e.g. Artificial Intelligence' },
  EXAM_DUTY:      { label: 'Exam Duty',             title: 'Examination Duty',      article: '',    noun: '',     join: 'of',  end: 'duty',        period: 'range',  authority: 'BTE', exam: true,  detailsHint: 'e.g. NOV/DEC SEMESTER EXAM-2026' },
  PRACTICAL_EXAM: { label: 'Practical Examination', title: 'Practical Examination', article: '',    noun: 'work', join: 'of',  end: 'examination', period: 'range',  authority: 'BTE', exam: true,  detailsHint: 'e.g. NOV/DEC SEMESTER EXAM-2026' },
  MEETING:        { label: 'Meeting / Workshop',    title: 'Workshop',              article: 'the', noun: '',     join: 'on',  end: 'programme',   period: 'single', authority: '',    exam: false, detailsHint: 'e.g. New Curriculum' },
  OTHER:          { label: 'Other',                 title: '',                      article: '',    noun: '',     join: 'for', end: 'work',        period: 'range',  authority: '',    exam: false, detailsHint: 'optional' },
};

export const OCCASION_ORDER = Object.keys(OCCASIONS) as RelievingOccasion[];

/** Oct–Jan → NOV/DEC session, otherwise APR/MAY. */
export function currentExam(): string {
  const d = new Date();
  const m = d.getMonth() + 1;
  if (m === 1) return `NOV/DEC SEMESTER EXAM-${d.getFullYear() - 1}`;
  return `${m >= 10 ? 'NOV/DEC' : 'APR/MAY'} SEMESTER EXAM-${d.getFullYear()}`;
}

/** The fields a freshly chosen occasion fills in. */
export function occasionDefaults(o: RelievingOccasion) {
  const p = OCCASIONS[o];
  return { workTitle: p.title, details: p.exam ? currentExam() : '', authority: p.authority, periodMode: p.period };
}

type Period = Pick<RelievingDetails, 'occasion' | 'periodMode' | 'from' | 'to'>;

function periodPhrase(d: Period): string {
  if (!d.from) return '';
  if (d.periodMode === 'open') return `from ${dmy(d.from)} till the end of the ${OCCASIONS[d.occasion].end}`;
  if (d.periodMode === 'range' && d.to && d.to !== d.from) return `from ${dmy(d.from)} to ${dmy(d.to)}`;
  return `on ${dmy(d.from)}`;
}

/** Short period for tables and Excel. */
export function periodShort(d: Period): string {
  if (d.periodMode === 'open') return `${dmy(d.from)} – till end`;
  if (d.periodMode === 'range' && d.to !== d.from) return `${dmy(d.from)} – ${dmy(d.to)}`;
  return dmy(d.from);
}

/** The generated wording, with {staff} in place of the person's details. */
export function buildRelievingTemplate(d: RelievingDetails): string {
  const p = OCCASIONS[d.occasion];
  const [authority, letterNo, details, venue] = [d.authority, d.letterNo, d.details, d.venue].map((s) => s.trim());

  const source = [
    authority && `from ${authority}`,
    letterNo && `vide letter No. ${letterNo}`,
    d.letterDate && `dated ${dmy(d.letterDate)}`,
  ].filter(Boolean).join(' ');

  const work = [
    p.article,
    d.workTitle.trim(),
    p.noun,
    details && `${p.join} ${details}`,
    venue && `held at ${venue}`,
    periodPhrase(d),
  ].filter(Boolean).join(' ');

  return `${source ? `As per the instructions ${source}, ` : ''}${STAFF_MARK} is relieved to attend ${work}.`;
}

export function personPhrase(p: RelievingPerson): string {
  const dept = p.department.trim();
  let place = 'our institution';
  if (/^(office|dept\b|department\b)/i.test(dept)) place = `the ${dept} of our institution`;
  else if (dept) place = `the Department of ${dept} of our institution`;
  return [`${p.salutation} ${p.name.trim()}`, p.designation.trim(), `working in ${place}`].filter(Boolean).join(', ');
}

function template(d: RelievingDetails): string {
  return d.bodyOverride?.trim() || buildRelievingTemplate(d);
}

export function relievingBodyText(o: RelievingPerson & RelievingDetails): string {
  return template(o).split(STAFF_MARK).join(personPhrase(o));
}

function bodyHTML(o: RelievingPerson & RelievingDetails): string {
  const t = template(o);
  const title = o.workTitle.trim();
  // Bold the work title where it follows the person, not a match earlier in the text.
  const at = title ? t.indexOf(title, Math.max(0, t.indexOf(STAFF_MARK))) : -1;
  const html = at < 0
    ? esc(t)
    : `${esc(t.slice(0, at))}<b>${esc(title)}</b>${esc(t.slice(at + title.length))}`;
  return html.split(STAFF_MARK).join(esc(personPhrase(o))).replace(/\r?\n/g, '<br>');
}

const CSS = `
  .to { margin-left: 3mm; }
  .body { margin-top: 10mm; line-height: 1.6; text-align: justify; text-indent: 9mm; }
  .sign { margin: 11mm 20mm 0 0; text-align: right; font-size: 0.9em; font-weight: bold; }
`;

export type RelievingContent = RelievingPerson & RelievingDetails & Pick<RelievingOrder, 'refNo'>;

/** Each order is followed by the person's Details of Staff form, where `formOf` returns one. */
export function buildRelievingOrderHTML<T extends RelievingContent>(
  orders: T[],
  formOf: (order: T) => StaffDetails | undefined = () => undefined,
): string {
  const title = orders.length === 1 ? `Relieving Order - ${orders[0].name}` : `Relieving Orders (${orders.length})`;
  return buildPrintDocument(title, CSS + STAFF_DETAILS_CSS, orders.flatMap((o) => {
    const form = formOf(o);
    const letter = letterPage({
      refNo: o.refNo,
      issueDate: o.issueDate,
      contentHTML: `
      <div class="to">To,<br>${esc(o.addressee.trim()).replace(/\r?\n/g, '<br>')}</div>
      <p class="body">${bodyHTML(o)}</p>
      <div class="sign">PRINCIPAL</div>`,
    });
    return form ? [letter, staffDetailsPage(form)] : [letter];
  }));
}

function lastDay(d: Period): string {
  if (d.periodMode === 'range') return d.to;
  if (d.periodMode === 'single') return d.from;
  // No end date is recorded, so assume a month; otherwise it would clash with every later order.
  const [y, m, day] = d.from.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day + 30)).toISOString().slice(0, 10);
}

/** Whether two orders relieve someone on the same days (open-ended ones count for a month). */
export function periodsOverlap(a: Period, b: Period): boolean {
  return a.from <= lastDay(b) && b.from <= lastDay(a);
}

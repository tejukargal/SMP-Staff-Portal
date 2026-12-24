import { DEPT_FULL, DESIGNATION_FULL } from '@/constants/enums';
import type { SalarySlip, StaffDetails, StaffRecord } from '@/types';
import { buildPrintDocument, esc } from './letterhead';

// The one-page "Details of Staff" form carried along with a relieving order.

/** Rows in printed order. `note` is the smaller second line of a label. */
export const STAFF_DETAIL_ROWS: { key: keyof StaffDetails; label: string; note?: string }[] = [
  { key: 'examinerCode',    label: 'EXAMINER CODE NO.' },
  { key: 'institutionName', label: 'INSTITUTION NAME' },
  { key: 'institutionCode', label: 'INSTITUTION CODE' },
  { key: 'employeeName',    label: 'EMPLOYEE NAME' },
  { key: 'designation',     label: 'DESIGNATION' },
  { key: 'branch',          label: 'BRANCH (Subject wise)' },
  { key: 'basicPay',        label: 'BASIC PAY' },
  { key: 'employeeNo',      label: 'KGID NO. / EMPLOYEE NO' },
  { key: 'recipientId',     label: 'Existing Recipient ID (if any)' },
  { key: 'bankAccountNo',   label: 'BANK ACCOUNT NO.', note: '(A/C No. Details in Pass Book Xerox)' },
  { key: 'ifsc',            label: 'IFSC CODE' },
  { key: 'bankName',        label: 'NAME OF THE BANK' },
  { key: 'bankBranch',      label: 'NAME OF THE BRANCH' },
  { key: 'accountType',     label: 'ACCOUNT TYPE' },
];

/** Not on the staff record, so carried over from the person's previous form. */
const REMEMBERED = ['examinerCode', 'branch', 'ifsc', 'bankName', 'bankBranch', 'accountType'] as const;

export function defaultStaffDetails(
  staff: StaffRecord | undefined,
  slip: SalarySlip | null | undefined,
  last: StaffDetails | undefined,
): StaffDetails {
  const pay = slip?.basicPay || staff?.basicPay || 0;
  const empId = staff?.empId ?? '';
  const out: StaffDetails = {
    examinerCode: '',
    institutionName: 'SANJAY MEMORIAL POLYTECHNIC, SAGAR',
    institutionCode: '308',
    employeeName: staff?.name ?? '',
    designation: staff ? DESIGNATION_FULL[staff.designation] ?? staff.designation : '',
    branch: staff ? (DEPT_FULL[staff.dept] ?? staff.dept).replace('Engg.', 'Engineering').toUpperCase() : '',
    basicPay: pay ? pay.toFixed(2) : '',
    // The portal stores Emp IDs without the leading zero that HRMS prints
    employeeNo: /^\d+$/.test(empId) ? empId.padStart(10, '0') : empId,
    recipientId: staff?.recipientId ?? '',
    bankAccountNo: staff?.bankAccountNo ?? '',
    ifsc: 'SBIN0040136',
    bankName: 'STATE BANK OF INDIA',
    bankBranch: 'SAGAR',
    accountType: 'SAVINGS BANK',
  };
  if (last) REMEMBERED.forEach((k) => { if (last[k]) out[k] = last[k]; });
  return out;
}

export function cleanStaffDetails(d: StaffDetails): StaffDetails {
  return Object.fromEntries(STAFF_DETAIL_ROWS.map(({ key }) => [key, d[key].trim()])) as unknown as StaffDetails;
}

// Heading 19mm + 14 rows of 12.4mm = 193mm, 65% of the A4 height
export const STAFF_DETAILS_CSS = `
  .sd { position: absolute; top: 22mm; left: 15mm; width: 180mm; border-collapse: collapse; table-layout: fixed; font: 11.5pt/1.2 'Bookman Old Style', Bookman, 'Palatino Linotype', 'Times New Roman', serif; }
  .sd th, .sd td { border: 0.3mm solid #000; height: 12.4mm; padding: 0.6mm 1.5mm; vertical-align: middle; text-align: left; overflow-wrap: anywhere; }
  .sd th { height: 19mm; text-align: center; font-size: 13.5pt; }
  .sd .n { text-align: center; font-weight: bold; }
  .sd small { display: block; font-size: 9.5pt; white-space: nowrap; }
`;

export function staffDetailsPage(d: StaffDetails): string {
  return `<section class="page"><table class="sd">
  <colgroup><col style="width:10%"><col style="width:41%"><col style="width:49%"></colgroup>
  <tr><th colspan="3">DETAILS OF STAFF</th></tr>
  ${STAFF_DETAIL_ROWS.map(({ key, label, note }, i) =>
    `<tr><td class="n">${i + 1}</td><td>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</td><td>${esc(d[key])}</td></tr>`,
  ).join('\n  ')}
</table></section>`;
}

export function buildStaffDetailsHTML(forms: StaffDetails[]): string {
  const title = forms.length === 1 ? `Details of Staff - ${forms[0].employeeName}` : `Details of Staff (${forms.length})`;
  return buildPrintDocument(title, STAFF_DETAILS_CSS, forms.map(staffDetailsPage));
}

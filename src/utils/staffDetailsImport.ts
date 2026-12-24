import * as XLSX from 'xlsx';
import { normalizeEmpId } from './salaryUtils';
import type { StaffRecord } from '@/types';

// Fills blank details on *existing* staff from an Excel sheet. Pure logic only:
// nothing here writes to Firestore.

export const DETAIL_FIELDS = [
  'recipientId', 'biometricId', 'aadhar', 'pan', 'bankAccountNo', 'phone', 'email', 'caste', 'category',
] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];
type SheetField = Exclude<DetailField, 'biometricId'>;

export const DETAIL_LABELS: Record<DetailField, string> = {
  recipientId: 'Recipient ID',
  biometricId: 'Biometric ID',
  aadhar: 'Aadhaar',
  pan: 'PAN',
  bankAccountNo: 'Bank A/c',
  phone: 'Phone',
  email: 'Email',
  caste: 'Caste',
  category: 'Category',
};

export interface DetailRow {
  rowNo: number;
  name: string;
  empId: string;
  values: Partial<Record<SheetField, string>>;
  warnings: string[];
}

/**
 * fill     – portal value is blank; applied by default
 * conflict – portal has a different value; applied only when ticked
 * review   – portal is blank but the sheet value is doubtful; applied only when ticked
 * blocked  – value belongs to another staff member; never applied
 */
export type ChangeKind = 'fill' | 'conflict' | 'review' | 'blocked';

export interface FieldChange {
  field: DetailField;
  oldValue: string;
  newValue: string;
  kind: ChangeKind;
  note?: string;
}

export type MatchKind =
  | 'exact'         // Emp ID and name agree
  | 'name-differs'  // Emp ID agrees, name does not
  | 'name-only'     // Emp ID not found, but one staff member has this name
  | 'portal-only'   // staff member is not in the sheet
  | 'none';         // cannot be updated

export interface DetailEntry {
  key: string;
  match: MatchKind;
  row?: DetailRow;
  staff?: StaffRecord;
  /** Every change except the Biometric ID, which depends on the Aadhaar chosen. */
  changes: FieldChange[];
  /** Biometric IDs held or claimed by other staff. */
  takenBiometricIds: Set<string>;
  warnings: string[];
}

export type Ticks = Record<string, boolean>;

// ── Parsing ───────────────────────────────────────────────────────────

const HEADERS: Record<string, SheetField | 'name' | 'empId'> = {
  'name': 'name',
  'name of the employee': 'name',
  'employee name': 'name',
  'staff name': 'name',
  'emp id': 'empId',
  'empid': 'empId',
  'employee id': 'empId',
  'recipient id': 'recipientId',
  'aadhar': 'aadhar',
  'aadhaar': 'aadhar',
  'aadhar no': 'aadhar',
  'aadhaar no': 'aadhar',
  'pan': 'pan',
  'pan no': 'pan',
  'phone': 'phone',
  'phone no': 'phone',
  'cell no': 'phone',
  'mobile': 'phone',
  'mobile no': 'phone',
  'email': 'email',
  'email id': 'email',
  'mail id': 'email',
  'cast': 'caste',
  'caste': 'caste',
  'cat': 'category',
  'category': 'category',
  'bank acct no': 'bankAccountNo',
  'bank account no': 'bankAccountNo',
};

function headerField(raw: unknown): SheetField | 'name' | 'empId' | undefined {
  const h = String(raw ?? '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\.$/, '');
  if (HEADERS[h]) return HEADERS[h];
  if (h.startsWith('employee id')) return 'empId';
  if (h.startsWith('sbi a/c')) return 'bankAccountNo';
  return undefined;
}

const digits = (v: string) => v.replace(/\D/g, '');

const CLEAN: Record<SheetField, (v: string) => string> = {
  recipientId: digits,
  aadhar: digits,
  bankAccountNo: digits,
  phone: digits,
  pan: (v) => v.replace(/\s/g, '').toUpperCase(),
  email: (v) => v.replace(/\s/g, '').toLowerCase(),
  caste: (v) => v.toUpperCase(),
  category: (v) => v.toUpperCase(),
};

const VALID: Partial<Record<SheetField, RegExp>> = {
  recipientId: /^\d{10}$/,
  aadhar: /^\d{12}$/,
  bankAccountNo: /^\d{11,17}$/,
  phone: /^\d{10}$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  email: /^[^@]+@[^@]+\.[^@]+$/,
};

export function parseDetailSheet(sheet: XLSX.WorkSheet): DetailRow[] {
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '', blankrows: true });

  const headerIdx = grid.slice(0, 15).findIndex((r) => {
    const fields = r.map(headerField);
    return fields.includes('name') && fields.includes('empId');
  });
  if (headerIdx < 0) {
    throw new Error('Could not find the "Employee ID" and "Name" columns in the first sheet.');
  }
  const columns = grid[headerIdx].map(headerField);

  const rows: DetailRow[] = [];
  grid.slice(headerIdx + 1).forEach((cells, i) => {
    const row: DetailRow = { rowNo: headerIdx + i + 2, name: '', empId: '', values: {}, warnings: [] };
    columns.forEach((field, c) => {
      if (!field) return;
      const text = String(cells[c] ?? '').trim();
      if (!text) return;
      if (field === 'name') { row.name = text.toUpperCase(); return; }
      if (field === 'empId') { row.empId = text; return; }
      const value = CLEAN[field](text);
      if (VALID[field] && !VALID[field].test(value)) {
        row.warnings.push(`${DETAIL_LABELS[field]} "${text}" in Excel is not valid, ignored`);
        return;
      }
      row.values[field] = value;
    });
    if (row.name || row.empId) rows.push(row);
  });

  // An address used for several people is an office address, not a personal one.
  const emailCount = countBy(rows.map((r) => r.values.email));
  rows.forEach((r) => {
    if (r.values.email && (emailCount.get(r.values.email) ?? 0) > 1) delete r.values.email;
  });
  return rows;
}

function countBy(values: (string | undefined)[]): Map<string, number> {
  const m = new Map<string, number>();
  values.forEach((v) => { if (v) m.set(v, (m.get(v) ?? 0) + 1); });
  return m;
}

// ── Matching ──────────────────────────────────────────────────────────

/** Same key regardless of case, punctuation, spacing and where the initials are placed. */
export function nameKey(name: string): string {
  return name.toUpperCase().replace(/[^A-Z]/g, '').split('').sort().join('');
}

const empKey = (id: string | undefined) => normalizeEmpId(String(id ?? '').trim());

/** Last 8 digits of a complete Aadhaar number, or '' when it is incomplete. */
export function biometricFromAadhaar(aadhar: string | undefined): string {
  const d = digits(String(aadhar ?? ''));
  return d.length === 12 ? d.slice(-8) : '';
}

/** Form in which two values are compared, so formatting alone is never a conflict. */
function comparable(field: DetailField, value: string): string {
  switch (field) {
    case 'recipientId':
    case 'bankAccountNo': return value.replace(/\W/g, '').replace(/^0+/, '').toUpperCase();
    case 'aadhar':        return digits(value);
    case 'phone':         return digits(value).slice(-10);
    case 'email':         return value.trim().toLowerCase();
    default:              return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  }
}

const current = (staff: StaffRecord, field: DetailField) => String(staff[field] ?? '').trim();

const UNIQUE_FIELDS: SheetField[] = ['recipientId', 'aadhar', 'pan', 'bankAccountNo'];

function group<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  items.forEach((item) => {
    const k = keyOf(item);
    if (k) m.set(k, [...(m.get(k) ?? []), item]);
  });
  return m;
}

export function buildDetailEntries(rows: DetailRow[], staff: StaffRecord[]): DetailEntry[] {
  const staffByEmp = group(staff, (s) => empKey(s.empId));
  const rowsByEmp  = group(rows, (r) => empKey(r.empId));

  const matchedIds = new Set<string>();
  rows.forEach((r) => (staffByEmp.get(empKey(r.empId)) ?? []).forEach((s) => matchedIds.add(s.id!)));
  const unmatchedRows = rows.filter((r) => !staffByEmp.has(empKey(r.empId)));
  const rowsByName  = group(unmatchedRows, (r) => nameKey(r.name));
  const staffByName = group(staff, (s) => nameKey(s.name));

  const matches = rows.map((row): { row: DetailRow; match: MatchKind; staff?: StaffRecord; reason?: string } => {
    const id = empKey(row.empId);
    if (id && rowsByEmp.get(id)!.length > 1) return { row, match: 'none', reason: 'Employee ID is repeated in the Excel' };
    const byId = staffByEmp.get(id) ?? [];
    if (byId.length > 1) return { row, match: 'none', reason: 'Employee ID is used by more than one staff record in the portal' };
    if (byId.length === 1) {
      return { row, staff: byId[0], match: nameKey(byId[0].name) === nameKey(row.name) ? 'exact' : 'name-differs' };
    }
    const byName = staffByName.get(nameKey(row.name)) ?? [];
    if (byName.length === 1 && !matchedIds.has(byName[0].id!) && rowsByName.get(nameKey(row.name))!.length === 1) {
      return { row, staff: byName[0], match: 'name-only' };
    }
    return { row, match: 'none', reason: 'Employee ID not found in the portal' };
  });

  // Who holds, or would receive, each unique value
  const owners = new Map<string, Set<string>>();
  const claim = (field: DetailField, value: string | undefined, owner: string) => {
    const v = comparable(field, value ?? '');
    if (!v) return;
    const k = `${field}:${v}`;
    if (!owners.has(k)) owners.set(k, new Set());
    owners.get(k)!.add(owner);
  };
  staff.forEach((s) => {
    UNIQUE_FIELDS.forEach((f) => claim(f, current(s, f), s.id!));
    claim('biometricId', current(s, 'biometricId'), s.id!);
    claim('biometricId', biometricFromAadhaar(s.aadhar), s.id!);
  });
  matches.forEach(({ row, staff: s }) => {
    const owner = s?.id ?? `row-${row.rowNo}`;
    UNIQUE_FIELDS.forEach((f) => claim(f, row.values[f], owner));
    claim('biometricId', biometricFromAadhaar(row.values.aadhar), owner);
  });
  const takenByOther = (field: DetailField, value: string, staffId: string) =>
    [...(owners.get(`${field}:${comparable(field, value)}`) ?? [])].some((o) => o !== staffId);
  const takenBiometrics = (s: StaffRecord, aadhars: (string | undefined)[]) =>
    new Set(aadhars.map(biometricFromAadhaar).filter((b) => b && takenByOther('biometricId', b, s.id!)));

  const entries = matches.map(({ row, match, staff: s, reason }): DetailEntry => {
    const entry: DetailEntry = {
      key: `row-${row.rowNo}`, match, row, staff: s, changes: [],
      takenBiometricIds: new Set(), warnings: [...(reason ? [reason] : []), ...row.warnings],
    };
    if (!s) return entry;

    const { caste, category } = row.values;
    const reserved = (v: string | undefined) => v === 'SC' || v === 'ST';
    const casteDoubt = !!caste && !!category && caste !== category && (reserved(caste) || reserved(category));

    DETAIL_FIELDS.forEach((field) => {
      if (field === 'biometricId') return;
      const newValue = row.values[field];
      const oldValue = current(s, field);
      if (!newValue || comparable(field, newValue) === comparable(field, oldValue)) return;
      const doubtful = casteDoubt && (field === 'caste' || field === 'category');
      const blocked = UNIQUE_FIELDS.includes(field) && takenByOther(field, newValue, s.id!);
      entry.changes.push({
        field, oldValue, newValue,
        kind: blocked ? 'blocked' : oldValue ? 'conflict' : doubtful ? 'review' : 'fill',
        note: blocked ? 'Also belongs to another staff member'
          : doubtful ? `Excel has Cast ${caste} but Cat ${category}` : undefined,
      });
    });
    entry.takenBiometricIds = takenBiometrics(s, [s.aadhar, row.values.aadhar]);
    return entry;
  });

  // Staff who are not in the sheet: the Biometric ID can still come from their saved Aadhaar
  const used = new Set(matches.map((m) => m.staff?.id));
  staff
    .filter((s) => !used.has(s.id) && !matchedIds.has(s.id!) && !current(s, 'biometricId'))
    .forEach((s) => {
      const usable = !!biometricFromAadhaar(s.aadhar);
      entries.push({
        key: `staff-${s.id}`, match: usable ? 'portal-only' : 'none', staff: s, changes: [],
        takenBiometricIds: takenBiometrics(s, [s.aadhar]),
        warnings: usable ? [] : ['Not in the Excel, and no complete Aadhaar is saved in the portal'],
      });
    });

  return entries;
}

// ── Selection ─────────────────────────────────────────────────────────

export const fieldTickKey = (entry: DetailEntry, field: DetailField) => `${entry.key}:${field}`;

export function isFieldTicked(entry: DetailEntry, change: FieldChange, ticks: Ticks): boolean {
  if (change.kind === 'blocked') return false;
  return ticks[fieldTickKey(entry, change.field)] ?? change.kind === 'fill';
}

export function isEntryTicked(entry: DetailEntry, ticks: Ticks): boolean {
  if (entry.match === 'none') return false;
  return ticks[entry.key] ?? (entry.match === 'exact' || entry.match === 'portal-only');
}

/** All changes for a row, with the Biometric ID worked out from the Aadhaar the record will end up with. */
export function resolveChanges(entry: DetailEntry, ticks: Ticks): FieldChange[] {
  const { staff, changes } = entry;
  if (!staff || entry.match === 'none') return [];

  const aadharChange = changes.find((c) => c.field === 'aadhar');
  const replaced = !!aadharChange && isFieldTicked(entry, aadharChange, ticks);
  const newValue = biometricFromAadhaar(replaced ? aadharChange.newValue : staff.aadhar);
  const oldValue = current(staff, 'biometricId');
  if (!newValue || newValue === oldValue) return changes;

  // A Biometric ID that came from the old Aadhaar moves along with the corrected Aadhaar
  const follows = replaced && !!oldValue && oldValue === biometricFromAadhaar(staff.aadhar);
  const blocked = entry.takenBiometricIds.has(newValue);
  const biometric: FieldChange = {
    field: 'biometricId', oldValue, newValue,
    kind: blocked ? 'blocked' : !oldValue || follows ? 'fill' : 'conflict',
    note: blocked ? 'Also belongs to another staff member' : follows ? 'Follows the new Aadhaar' : undefined,
  };
  const at = changes.findIndex((c) => c.field !== 'recipientId');
  return at < 0 ? [...changes, biometric] : [...changes.slice(0, at), biometric, ...changes.slice(at)];
}

export function selectedChanges(entry: DetailEntry, ticks: Ticks): FieldChange[] {
  if (!isEntryTicked(entry, ticks)) return [];
  return resolveChanges(entry, ticks).filter((c) => isFieldTicked(entry, c, ticks));
}

export type EntryGroup = 'ready' | 'review' | 'unmatched' | 'unchanged';

/** Grouping ignores ticks so that rows do not jump between tabs while being reviewed. */
export function entryGroup(entry: DetailEntry): EntryGroup {
  if (entry.match === 'none') return 'unmatched';
  if (entry.match === 'name-differs' || entry.match === 'name-only') return 'review';
  const changes = resolveChanges(entry, {});
  if (entry.warnings.length > 0 || changes.some((c) => c.kind !== 'fill')) return 'review';
  return changes.length > 0 ? 'ready' : 'unchanged';
}

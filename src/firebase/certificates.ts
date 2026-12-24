import {
  collection, deleteDoc, doc, getDoc, getDocs, runTransaction, updateDoc, writeBatch,
  type DocumentSnapshot,
} from 'firebase/firestore';
import { db } from './firestore';
import { auth } from './auth';
import type {
  RelievingDetails, RelievingOrder, RelievingPerson, Salutation, StaffDetails, StaffDetailsForm,
} from '@/types';

// ── Establishment serial numbers ───────────────────────────────────────
// counters/est__{year} → { seq, used: { [serial]: certificateId } }
// `used` makes a duplicate number impossible; `seq` is the highest one in use.
// Every certificate with an SMP/EST/{year} reference should share this series.

/** 'auto' takes the next free number, 'none' leaves the reference without one. */
export type SerialChoice = 'auto' | 'none' | number;

type Used = Record<string, string>;

function counterRef(year: number) {
  return doc(db, 'counters', `est__${year}`);
}

function readUsed(snap: DocumentSnapshot): Used {
  return { ...(snap.data()?.used as Used | undefined) };
}

function highest(used: Used): number {
  return Object.keys(used).reduce((max, k) => Math.max(max, Number(k) || 0), 0);
}

function counterData(used: Used) {
  return { seq: highest(used), used, updatedAt: new Date().toISOString() };
}

export function estRefNo(year: number, serial: number): string {
  return `SMP/EST/${year}${serial > 0 ? `/${serial}` : ''}`;
}

export async function peekNextEstSerial(year: number): Promise<number> {
  return highest(readUsed(await getDoc(counterRef(year)))) + 1;
}

/** Marks `ids.length` consecutive numbers as used and returns the first (0 for none). */
function claim(used: Used, choice: SerialChoice, ids: string[], year: number): number {
  if (choice === 'none') return 0;
  const start = choice === 'auto' ? highest(used) + 1 : choice;
  const taken = ids.map((_, i) => start + i).filter((n) => used[n]);
  if (taken.length) {
    throw new Error(`${taken.map((n) => estRefNo(year, n)).join(', ')} already in use. Choose another serial number.`);
  }
  ids.forEach((id, i) => { used[start + i] = id; });
  return start;
}

function requireOnline() {
  if (!navigator.onLine) throw new Error('You are offline. Connect to the internet and try again.');
}

// ── Details of Staff forms ─────────────────────────────────────────────
// A form issued with a relieving order has the order's ID as its own document ID.

const FORMS = 'staffDetailForms';

function newForm(staffId: string, details: StaffDetails, issueDate: string, orderId: string) {
  const now = new Date().toISOString();
  return {
    ...details, staffId, issueDate, orderId,
    createdBy: auth.currentUser?.email ?? '', createdAt: now, updatedAt: now,
  };
}

export async function getStaffDetailForms(): Promise<StaffDetailsForm[]> {
  const snap = await getDocs(collection(db, FORMS));
  return snap.docs
    .map((d) => ({ ...d.data(), id: d.id }) as StaffDetailsForm)
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.createdAt.localeCompare(a.createdAt));
}

/** Issues forms on their own, without a relieving order. */
export async function createStaffDetailForms(
  issueDate: string,
  items: { staffId: string; details: StaffDetails }[],
): Promise<void> {
  requireOnline();
  const batch = writeBatch(db);
  items.forEach(({ staffId, details }) =>
    batch.set(doc(collection(db, FORMS)), newForm(staffId, details, issueDate, '')));
  await batch.commit();
}

export async function updateStaffDetailForm(prev: StaffDetailsForm, issueDate: string, details: StaffDetails): Promise<void> {
  requireOnline();
  await updateDoc(doc(db, FORMS, prev.id), { ...details, issueDate, updatedAt: new Date().toISOString() });
}

export async function deleteStaffDetailForm(id: string): Promise<void> {
  requireOnline();
  await deleteDoc(doc(db, FORMS, id));
}

// ── Relieving orders ───────────────────────────────────────────────────

const ORDERS = 'relievingOrders';

/** Titles to remember on staff records, keyed by staff ID. */
export type TitleUpdates = Record<string, Salutation>;

export async function getRelievingOrders(): Promise<RelievingOrder[]> {
  const snap = await getDocs(collection(db, ORDERS));
  return snap.docs
    .map((d) => ({ ...d.data(), id: d.id }) as RelievingOrder)
    .sort((a, b) =>
      b.issueDate.localeCompare(a.issueDate) || b.serial - a.serial || b.createdAt.localeCompare(a.createdAt));
}

/**
 * Issues one order per person with consecutive serials: all of them are saved, or none.
 * `forms` holds the Details of Staff to issue along with them, keyed by staff ID.
 */
export async function createRelievingOrders(
  details: RelievingDetails,
  people: RelievingPerson[],
  serial: SerialChoice,
  titles: TitleUpdates,
  forms: Record<string, StaffDetails> = {},
): Promise<RelievingOrder[]> {
  requireOnline();
  const refYear = Number(details.issueDate.slice(0, 4));
  const refs = people.map(() => doc(collection(db, ORDERS)));
  const now = new Date().toISOString();
  const createdBy = auth.currentUser?.email ?? '';

  return runTransaction(db, async (tx) => {
    const cRef = counterRef(refYear);
    const used = readUsed(await tx.get(cRef));
    const start = claim(used, serial, refs.map((r) => r.id), refYear);
    if (start) tx.set(cRef, counterData(used));

    for (const [id, salutation] of Object.entries(titles)) tx.update(doc(db, 'staff', id), { salutation });

    return people.map((person, i) => {
      const n = start ? start + i : 0;
      const data = {
        ...details, ...person,
        refYear, serial: n, refNo: estRefNo(refYear, n),
        createdBy, createdAt: now, updatedAt: now,
      };
      tx.set(refs[i], data);
      const form = forms[person.staffId];
      if (form) tx.set(doc(db, FORMS, refs[i].id), newForm(person.staffId, form, details.issueDate, refs[i].id));
      return { ...data, id: refs[i].id };
    });
  });
}

/**
 * Rewrites an order, moving its serial number if the number or the year changed.
 * `form` adds or replaces its Details of Staff; without it, an existing form is left alone.
 */
export async function updateRelievingOrder(
  prev: RelievingOrder,
  details: RelievingDetails,
  person: RelievingPerson,
  serial: SerialChoice,
  titles: TitleUpdates,
  form?: StaffDetails,
): Promise<RelievingOrder> {
  requireOnline();
  const refYear = Number(details.issueDate.slice(0, 4));

  return runTransaction(db, async (tx) => {
    const oldRef = counterRef(prev.refYear);
    const newRef = counterRef(refYear);
    const sameYear = refYear === prev.refYear;
    const oldUsed = readUsed(await tx.get(oldRef));
    const newUsed = sameYear ? oldUsed : readUsed(await tx.get(newRef));
    const formRef = doc(db, FORMS, prev.id);
    const oldForm = form ? (await tx.get(formRef)).data() : undefined;

    if (oldUsed[prev.serial] === prev.id) delete oldUsed[prev.serial];
    const n = claim(newUsed, serial, [prev.id], refYear);
    if (prev.serial || n) {
      tx.set(oldRef, counterData(oldUsed));
      if (!sameYear) tx.set(newRef, counterData(newUsed));
    }

    for (const [id, salutation] of Object.entries(titles)) tx.update(doc(db, 'staff', id), { salutation });

    // Full replace, so that a cleared wording override really goes away
    const data = {
      ...details, ...person,
      refYear, serial: n, refNo: estRefNo(refYear, n),
      createdBy: prev.createdBy, createdAt: prev.createdAt, updatedAt: new Date().toISOString(),
    };
    tx.set(doc(db, ORDERS, prev.id), data);
    if (form) {
      const next = newForm(person.staffId, form, details.issueDate, prev.id);
      tx.set(formRef, oldForm ? { ...next, createdBy: oldForm.createdBy, createdAt: oldForm.createdAt } : next);
    }
    return { ...data, id: prev.id };
  });
}

/** Deletes an order and releases its serial number. Its Details of Staff form is kept. */
export async function deleteRelievingOrder(order: RelievingOrder): Promise<void> {
  requireOnline();
  await runTransaction(db, async (tx) => {
    const cRef = counterRef(order.refYear);
    const used = readUsed(await tx.get(cRef));
    if (used[order.serial] === order.id) {
      delete used[order.serial];
      tx.set(cRef, counterData(used));
    }
    tx.delete(doc(db, ORDERS, order.id));
  });
}

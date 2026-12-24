import {
  getFirestore,
  collection,
  collectionGroup,
  doc,
  getDocs,
  getDocsFromServer,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  serverTimestamp,
  writeBatch,
  Timestamp,
  enableIndexedDbPersistence,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { app } from './config';
import type { StaffRecord, UserRecord, LeaveBalance, LeaveRecord, LicPolicy, SanctionedPost, VacancyEvent, SalarySlip, SalaryGrant, SalaryDeduction } from '@/types';

export const db = getFirestore(app);

enableIndexedDbPersistence(db).catch(() => {
  // Persistence unavailable (multiple tabs or browser restriction) — silently ignore
});

function staffFromDoc(snap: QueryDocumentSnapshot<DocumentData>): StaffRecord {
  return { id: snap.id, ...snap.data() } as StaffRecord;
}

// ── Staff ──────────────────────────────────────────────────────────────

export async function getAllStaff(): Promise<StaffRecord[]> {
  const q = query(collection(db, 'staff'), orderBy('sl', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map(staffFromDoc);
}

/** Bypasses the offline cache; fails when there is no connection. */
export async function getAllStaffFromServer(): Promise<StaffRecord[]> {
  const snap = await getDocsFromServer(query(collection(db, 'staff'), orderBy('sl', 'asc')));
  return snap.docs.map(staffFromDoc);
}

export async function getStaffById(id: string): Promise<StaffRecord | null> {
  const snap = await getDoc(doc(db, 'staff', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as StaffRecord;
}

export async function addStaff(
  data: Omit<StaffRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const ref = await addDoc(collection(db, 'staff'), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateStaff(
  id: string,
  data: Partial<Omit<StaffRecord, 'id' | 'createdAt'>>
): Promise<void> {
  await updateDoc(doc(db, 'staff', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

/** Updates several existing staff records, writing only the fields given for each. */
export async function updateStaffBatch(
  updates: { id: string; data: Partial<Omit<StaffRecord, 'id' | 'createdAt' | 'updatedAt'>> }[]
): Promise<void> {
  const CHUNK = 450;
  for (let i = 0; i < updates.length; i += CHUNK) {
    const batch = writeBatch(db);
    updates.slice(i, i + CHUNK).forEach(({ id, data }) => {
      batch.update(doc(db, 'staff', id), { ...data, updatedAt: serverTimestamp() });
    });
    await batch.commit();
  }
}

export async function deleteStaff(id: string): Promise<void> {
  await deleteDoc(doc(db, 'staff', id));
}

export async function deleteAllStaff(): Promise<number> {
  const snap = await getDocs(collection(db, 'staff'));
  const CHUNK = 450;
  let deleted = 0;
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += CHUNK) {
    const batch = writeBatch(db);
    docs.slice(i, i + CHUNK).forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += Math.min(CHUNK, docs.length - i);
  }
  return deleted;
}

export async function isEmpIdUnique(empId: string, excludeId?: string): Promise<boolean> {
  const all = await getAllStaff();
  return !all.some((s) => s.empId === empId && s.id !== excludeId);
}

// ── Leave ──────────────────────────────────────────────────────────────

export async function getLeaveBalance(staffId: string): Promise<LeaveBalance> {
  const snap = await getDoc(doc(db, 'staff', staffId));
  const bal = snap.exists() ? (snap.data().leaveBalance as LeaveBalance | undefined) : undefined;
  return bal ?? { cl: 0, hpl: 0, el: 0 };
}

export async function updateLeaveBalance(staffId: string, balance: LeaveBalance): Promise<void> {
  await updateDoc(doc(db, 'staff', staffId), { leaveBalance: balance, updatedAt: serverTimestamp() });
}

function leaveFromDoc(snap: QueryDocumentSnapshot<DocumentData>): LeaveRecord {
  return { id: snap.id, ...snap.data() } as LeaveRecord;
}

export async function getLeaveRecords(staffId: string): Promise<LeaveRecord[]> {
  const snap = await getDocs(collection(db, 'staff', staffId, 'leaveRecords'));
  return snap.docs
    .map(leaveFromDoc)
    .sort((a, b) => b.fromDate.localeCompare(a.fromDate));
}

export async function getAllLeaveRecords(): Promise<LeaveRecord[]> {
  const snap = await getDocs(collectionGroup(db, 'leaveRecords'));
  return snap.docs
    .map(leaveFromDoc)
    .sort((a, b) => b.fromDate.localeCompare(a.fromDate));
}


export async function addLeaveRecord(
  staffId: string,
  data: Omit<LeaveRecord, 'id' | 'createdAt'>,
): Promise<string> {
  const ref = await addDoc(collection(db, 'staff', staffId, 'leaveRecords'), {
    ...data,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateLeaveRecord(
  staffId: string,
  recordId: string,
  data: Partial<Omit<LeaveRecord, 'id' | 'createdAt'>>,
): Promise<void> {
  await updateDoc(doc(db, 'staff', staffId, 'leaveRecords', recordId), data as DocumentData);
}

export async function deleteLeaveRecord(staffId: string, recordId: string): Promise<void> {
  await deleteDoc(doc(db, 'staff', staffId, 'leaveRecords', recordId));
}

// ── LIC Policies ──────────────────────────────────────────────────────

function licFromDoc(snap: QueryDocumentSnapshot<DocumentData>): LicPolicy {
  return { id: snap.id, ...snap.data() } as LicPolicy;
}

export async function getLicPolicies(staffId: string): Promise<LicPolicy[]> {
  const snap = await getDocs(collection(db, 'staff', staffId, 'licPolicies'));
  return snap.docs
    .map(licFromDoc)
    .sort((a, b) => a.policyNumber.localeCompare(b.policyNumber));
}

export async function addLicPolicy(
  staffId: string,
  data: Omit<LicPolicy, 'id' | 'createdAt'>,
): Promise<string> {
  const ref = await addDoc(collection(db, 'staff', staffId, 'licPolicies'), {
    ...data,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateLicPolicy(
  staffId: string,
  policyId: string,
  data: Omit<LicPolicy, 'id' | 'createdAt'>,
): Promise<void> {
  await updateDoc(doc(db, 'staff', staffId, 'licPolicies', policyId), data as DocumentData);
}

export async function deleteLicPolicy(staffId: string, policyId: string): Promise<void> {
  await deleteDoc(doc(db, 'staff', staffId, 'licPolicies', policyId));
}

// ── Users ──────────────────────────────────────────────────────────────

export async function getUserById(uid: string, email?: string): Promise<UserRecord | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (snap.exists()) return { uid, ...snap.data() } as UserRecord;

  // First login: check pendingUsers by email, then self-register under real UID
  if (!email) return null;
  const pendingSnap = await getDoc(doc(db, 'pendingUsers', email.toLowerCase()));
  if (!pendingSnap.exists()) return null;

  const data = pendingSnap.data() as Omit<UserRecord, 'uid'>;
  await setDoc(doc(db, 'users', uid), data);
  await deleteDoc(pendingSnap.ref);

  return { uid, ...data };
}

export async function getAllUsers(): Promise<UserRecord[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserRecord));
}

export async function setUser(uid: string, data: Omit<UserRecord, 'uid'>): Promise<void> {
  await updateDoc(doc(db, 'users', uid), data as DocumentData);
}

export async function createUserDoc(_uid: string, data: Omit<UserRecord, 'uid'>): Promise<void> {
  await setDoc(doc(db, 'pendingUsers', data.email.toLowerCase()), data);
}

export async function updateUserRole(uid: string, role: 'admin' | 'viewer'): Promise<void> {
  await updateDoc(doc(db, 'users', uid), { role });
}

// ── Sanctioned Posts ───────────────────────────────────────────────────

function sanctionedFromDoc(snap: QueryDocumentSnapshot<DocumentData>): SanctionedPost {
  return { id: snap.id, ...snap.data() } as SanctionedPost;
}

export async function getSanctionedPosts(): Promise<SanctionedPost[]> {
  const snap = await getDocs(collection(db, 'sanctionedPosts'));
  const all = snap.docs.map(sanctionedFromDoc);

  // Deduplicate by dept+designation — keep the entry with the highest count
  // (handles old docs created with different ID formats)
  const seen = new Map<string, SanctionedPost>();
  for (const p of all) {
    const key = `${p.dept}_${p.designation}`;
    const existing = seen.get(key);
    if (!existing || p.sanctionedCount > existing.sanctionedCount) {
      seen.set(key, p);
    }
  }
  return Array.from(seen.values());
}

export async function upsertSanctionedPost(
  dept: string,
  designation: string,
  sanctionedCount: number,
): Promise<void> {
  const id = `${dept}_${designation}`;
  await setDoc(doc(db, 'sanctionedPosts', id), {
    dept,
    designation,
    sanctionedCount,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteSanctionedPost(dept: string, designation: string): Promise<void> {
  await deleteDoc(doc(db, 'sanctionedPosts', `${dept}_${designation}`));
}

// ── Vacancy Events ─────────────────────────────────────────────────────

function vacancyFromDoc(snap: QueryDocumentSnapshot<DocumentData>): VacancyEvent {
  return { id: snap.id, ...snap.data() } as VacancyEvent;
}

export async function getVacancyEvents(dept?: string): Promise<VacancyEvent[]> {
  const col = collection(db, 'vacancyEvents');
  const snap = await getDocs(col);
  const all = snap.docs.map(vacancyFromDoc);
  return dept ? all.filter((e) => e.dept === dept) : all;
}

export async function addVacancyEvent(
  data: Omit<VacancyEvent, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const ref = await addDoc(collection(db, 'vacancyEvents'), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateVacancyEvent(
  id: string,
  data: Partial<Omit<VacancyEvent, 'id' | 'createdAt'>>,
): Promise<void> {
  await updateDoc(doc(db, 'vacancyEvents', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteVacancyEvent(id: string): Promise<void> {
  await deleteDoc(doc(db, 'vacancyEvents', id));
}

export async function confirmVacancyEvent(id: string): Promise<void> {
  await updateDoc(doc(db, 'vacancyEvents', id), {
    isPending: false,
    updatedAt: serverTimestamp(),
  });
}

export async function fillVacancyEvent(
  id: string,
  fillData: {
    filledByStaffId: string;
    filledByStaffName: string;
    dateFilledOn: string;
    appointmentType: 'DIRECT' | 'PROMOTION';
    promotedFromDesignation?: string;
    dept: string;
    designation: string;
  },
): Promise<string | null> {
  await updateDoc(doc(db, 'vacancyEvents', id), {
    status: 'FILLED',
    filledByStaffId:       fillData.filledByStaffId,
    filledByStaffName:     fillData.filledByStaffName,
    dateFilledOn:          fillData.dateFilledOn,
    appointmentType:       fillData.appointmentType,
    promotedFromDesignation: fillData.promotedFromDesignation ?? null,
    updatedAt: serverTimestamp(),
  });

  if (fillData.appointmentType === 'PROMOTION' && fillData.promotedFromDesignation) {
    const cascadeRef = await addDoc(collection(db, 'vacancyEvents'), {
      dept:           fillData.dept,
      designation:    fillData.promotedFromDesignation,
      status:         'VACANT',
      vacancyReason:  'PROMOTION_CHAIN',
      vacatedByStaffId:   fillData.filledByStaffId,
      vacatedByStaffName: fillData.filledByStaffName,
      isPending:      false,
      createdAt:      serverTimestamp(),
      updatedAt:      serverTimestamp(),
    });
    await updateDoc(doc(db, 'vacancyEvents', id), { cascadeEventId: cascadeRef.id });
    return cascadeRef.id;
  }
  return null;
}

// ── Salary Slips ────────────────────────────────────────────────────────

export async function importSalarySlips(slips: Omit<SalarySlip, 'id'>[]): Promise<void> {
  const CHUNK = 450;
  for (let i = 0; i < slips.length; i += CHUNK) {
    const batch = writeBatch(db);
    slips.slice(i, i + CHUNK).forEach((slip) => {
      const docId = `${slip.empId}_${slip.month}_${slip.year}`;
      batch.set(doc(db, 'salarySlips', docId), slip);
    });
    await batch.commit();
  }
}

export async function getAllSalarySlips(): Promise<SalarySlip[]> {
  const snap = await getDocs(collection(db, 'salarySlips'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SalarySlip));
}

export async function getSalarySlipsByMonth(month: string, year: number): Promise<SalarySlip[]> {
  const q = query(
    collection(db, 'salarySlips'),
    where('monthYear', '==', `${month}_${year}`),
  );
  const snap = await getDocs(q);
  const slips = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SalarySlip));
  return slips.sort((a, b) => a.staffName.localeCompare(b.staffName));
}

export async function getSalarySlipsByStaff(staffId: string, empId: string): Promise<SalarySlip[]> {
  // Salary slips may have been imported as unmatched (staffId='') or with a different empId format.
  // Run both a staffId query and an empId query in parallel and merge to cover all cases.
  const norm = empId.replace(/^0+/, '') || empId;
  const variants = [...new Set([empId, norm, '0' + norm])];

  const [byStaffId, byEmpId] = await Promise.all([
    getDocs(query(collection(db, 'salarySlips'), where('staffId', '==', staffId))),
    getDocs(query(collection(db, 'salarySlips'), where('empId', 'in', variants))),
  ]);

  const seen = new Set<string>();
  const results: SalarySlip[] = [];
  for (const snap of [byStaffId, byEmpId]) {
    for (const d of snap.docs) {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        results.push({ id: d.id, ...d.data() } as SalarySlip);
      }
    }
  }
  return results;
}

export async function deleteSalarySlipsForMonth(month: string, year: number): Promise<number> {
  const slips = await getSalarySlipsByMonth(month, year);
  const CHUNK = 450;
  let deleted = 0;
  for (let i = 0; i < slips.length; i += CHUNK) {
    const batch = writeBatch(db);
    slips.slice(i, i + CHUNK).forEach((s) => batch.delete(doc(db, 'salarySlips', s.id!)));
    await batch.commit();
    deleted += Math.min(CHUNK, slips.length - i);
  }
  return deleted;
}

// ── Salary Grants ────────────────────────────────────────────────────────────

export async function getAllSalaryGrants(): Promise<SalaryGrant[]> {
  const snap = await getDocs(collection(db, 'salaryGrants'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SalaryGrant));
}

export async function upsertSalaryGrant(
  data: Omit<SalaryGrant, 'id' | 'updatedAt' | 'updatedBy'>,
  updatedBy: string,
): Promise<void> {
  await setDoc(doc(db, 'salaryGrants', data.monthYear), {
    ...data,
    updatedBy,
    updatedAt: serverTimestamp(),
  });
}

// ── Salary Deductions ────────────────────────────────────────────────────────

export async function getAllSalaryDeductions(): Promise<SalaryDeduction[]> {
  const snap = await getDocs(collection(db, 'salaryDeductions'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SalaryDeduction));
}

export async function upsertSalaryDeduction(
  data: Omit<SalaryDeduction, 'id' | 'updatedAt' | 'updatedBy'>,
  updatedBy: string,
): Promise<void> {
  await setDoc(doc(db, 'salaryDeductions', `${data.monthYear}_${data.head}`), {
    ...data,
    updatedBy,
    updatedAt: serverTimestamp(),
  });
}

export { Timestamp };

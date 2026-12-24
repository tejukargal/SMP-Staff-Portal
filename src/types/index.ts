import type { Timestamp } from 'firebase/firestore';

export type LeaveType = 'CL' | 'HPL' | 'EL';
export type DayType = 'FULL' | 'HALF';

export type AppointmentType = 'DIRECT' | 'PROMOTION';

export type VacancyReason =
  | 'RETIREMENT'
  | 'RESIGNATION'
  | 'TRANSFER'
  | 'DECEASED'
  | 'NEW_POST'
  | 'PROMOTION_CHAIN';

export interface SanctionedPost {
  id?: string;
  dept: string;
  designation: string;
  sanctionedCount: number;
  updatedAt?: Timestamp;
}

export interface VacancyEvent {
  id?: string;
  dept: string;
  designation: string;
  status: 'VACANT' | 'FILLED';
  vacancyReason: VacancyReason;
  vacatedByStaffId?: string;
  vacatedByStaffName?: string;
  filledByStaffId?: string;
  filledByStaffName?: string;
  dateFilledOn?: string;
  appointmentType?: AppointmentType;
  promotedFromDesignation?: string;
  cascadeEventId?: string;
  isPending: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LeaveBalance {
  cl: number;
  hpl: number;
  el: number;
}

export interface LeaveRecord {
  id?: string;
  staffId: string;
  staffName?: string;
  empId?: string;
  dept?: string;
  type: LeaveType;
  fromDate: string;
  toDate: string;
  dayType: DayType;
  days: number;
  note?: string;
  createdAt: Timestamp;
}

export type DesignationEnum =
  | 'PRINCIPAL'
  | 'SUPDT.'
  | 'FDC'
  | 'SDC'
  | 'TYPIST'
  | 'GROUP D'
  | 'SEL GR LECT'
  | 'LECTURER'
  | 'INSTRUCTOR'
  | 'ASST. INST'
  | 'MECHANIC'
  | 'HELPER'
  | 'SYS. ANALIST'
  | 'OPERATOR'
  | 'HOD'
  | 'LIBRARIAN'
  | 'ENGLISH PART TIME'
  | 'ATTENDER'
  | 'OTHER';

export type DeptEnum = 'OFFICE' | 'ME' | 'CE' | 'EC' | 'CS' | 'SCIENCE' | 'ELECTRICAL';

export type StatusEnum = 'IN SERVICE' | 'RTRD' | 'DECEASED' | 'RESIGNED' | 'TRANSFERRED';

export type StaffType = 'TEACHING' | 'NON-TEACHING';

export type UserRole = 'admin' | 'viewer';

export type Salutation = 'Sri.' | 'Smt.' | 'Kum.' | 'Dr.' | 'Prof.';

export interface StaffRecord {
  id?: string;
  sl: number;
  /** Title printed on certificates; remembered when a relieving order is issued. */
  salutation?: Salutation;
  name: string;
  empId: string;
  designation: DesignationEnum;
  type: StaffType;
  dept: DeptEnum;
  status: StatusEnum;
  dob: string;
  phone: string;
  email: string;
  doe: string;
  dor?: string;
  bankAccountNo: string;
  pan: string;
  aadhar: string;
  payScale?: string;
  basicPay?: number;
  da?: number;
  hra?: number;
  nps?: number;
  pt?: number;
  licExtraPolicies?: number;
  licPli?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  createdBy: string;
  photoUrl?: string;
  remarks?: string;
  fatherOrHusbandName?: string;
  address?: string;
  recipientId?: string;
  biometricId?: string;
  caste?: string;
  category?: string;
  dateOfCompletion?: string;
  classObtained?: string;
  university?: string;
  approvalOrderNumber?: string;
  dateOfApproval?: string;
  arrearsTakenFrom?: string;
  leaveBalance?: LeaveBalance;
  appointmentType?: AppointmentType;
  promotedFromDesignation?: string;
  dateOfDeceased?: string;
  dateOfResignation?: string;
  dateOfTransfer?: string;
}

// ── Certificates ─────────────────────────────────────────────────────

export type RelievingOccasion =
  | 'VALUATION'
  | 'TRAINING'
  | 'EXAM_DUTY'
  | 'PRACTICAL_EXAM'
  | 'MEETING'
  | 'OTHER';

/** 'open' runs from the start date till the end of the work. */
export type RelievingPeriodMode = 'single' | 'range' | 'open';

/** The staff member as printed: a snapshot, not a live link to the staff record. */
export interface RelievingPerson {
  staffId: string;
  empId: string;
  salutation: Salutation;
  name: string;
  designation: string;
  department: string;
}

/** Everything in a relieving order that is common to all staff issued together. */
export interface RelievingDetails {
  issueDate: string; // ISO yyyy-MM-dd, as are the other dates
  addressee: string; // one line per printed line, without the leading "To,"
  occasion: RelievingOccasion;
  workTitle: string;
  details: string;
  venue: string;
  authority: string;
  letterNo: string;
  letterDate: string;
  periodMode: RelievingPeriodMode;
  from: string;
  to: string;
  /** Hand-edited wording; `{staff}` marks where the person's details are printed. */
  bodyOverride?: string;
}

export interface RelievingOrder extends RelievingPerson, RelievingDetails {
  id: string;
  refYear: number;
  /** 0 = issued without a serial number. */
  serial: number;
  refNo: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** The values printed on a "Details of Staff" form, as text so that any of them can be changed. */
export interface StaffDetails {
  examinerCode: string;
  institutionName: string;
  institutionCode: string;
  employeeName: string;
  designation: string;
  branch: string;
  basicPay: string;
  employeeNo: string;
  recipientId: string;
  bankAccountNo: string;
  ifsc: string;
  bankName: string;
  bankBranch: string;
  accountType: string;
}

export interface StaffDetailsForm extends StaffDetails {
  id: string;
  staffId: string;
  issueDate: string;
  /** The relieving order it was issued with, if any (also this document's ID). */
  orderId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LicPolicy {
  id?: string;
  policyNumber: string;
  premiumAmount: number;
  maturityDate: string; // ISO YYYY-MM-DD
  createdAt?: import('firebase/firestore').Timestamp;
}

export interface UserRecord {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  disabled?: boolean;
}

export interface SalaryRow {
  staffId: string;
  name: string;
  designation: DesignationEnum;
  dept: DeptEnum;
  basicPay: number;
  daPercent: number;
  hraPercent: number;
  daAmount: number;
  hraAmount: number;
  gross: number;
  nps: number;
  pt: number;
  otherDed: number;
  net: number;
}

export interface SalaryGrant {
  id?: string;
  month: string;
  year: number;
  monthYear: string;
  staffCount: number;
  basicPay: number;
  daAmount: number;
  hraAmount: number;
  ir: number;
  sfn: number;
  p: number;
  spayTypist: number;
  gross: number;
  itDeduction: number;
  ptDeduction: number;
  gslic: number;
  lic: number;
  fbf: number;
  totalDeductions: number;
  netSalary: number;
  grantsOrderNo: string;
  grantsReceivedGross: number;
  grantsReceivedDeductions: number;
  grantsReceivedNet: number;
  salaryCreditedDate: string;
  deductionsReceivedDate: string;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export interface SalaryDeduction {
  id?: string;
  monthYear: string;
  month: string;
  year: number;
  head: string;
  paymentDate: string;
  challanNo: string;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export interface SalarySlip {
  id?: string;
  staffId: string;
  empId: string;
  staffName: string;
  month: string;
  year: number;
  monthYear: string;
  designation: string;
  payScale: string;
  ddoCode: string;
  daysWorked: number;
  group: string;
  nextIncrementDate: string;
  basicPay: number;
  daAmount: number;
  hraAmount: number;
  ir: number;
  sfn: number;
  p: number;
  spayTypist: number;
  gross: number;
  itDeduction: number;
  ptDeduction: number;
  gslic: number;
  lic: number;
  fbf: number;
  totalDeductions: number;
  netSalary: number;
  bankAccount: string;
  importedAt: Timestamp;
  importedBy: string;
}

import type { DesignationEnum, DeptEnum, StatusEnum, Salutation } from '@/types';

export const DESIGNATIONS: DesignationEnum[] = [
  'PRINCIPAL',
  'SUPDT.',
  'FDC',
  'SDC',
  'TYPIST',
  'GROUP D',
  'SEL GR LECT',
  'LECTURER',
  'INSTRUCTOR',
  'ASST. INST',
  'MECHANIC',
  'HELPER',
  'SYS. ANALIST',
  'OPERATOR',
  'HOD',
  'LIBRARIAN',
  'ENGLISH PART TIME',
  'ATTENDER',
  'OTHER',
];

export const DEPARTMENTS: DeptEnum[] = [
  'OFFICE',
  'ME',
  'CE',
  'EC',
  'CS',
  'SCIENCE',
  'ELECTRICAL',
];

export const SALUTATIONS: Salutation[] = ['Sri.', 'Smt.', 'Kum.', 'Dr.', 'Prof.'];

/** Designations as printed on certificates. */
export const DESIGNATION_FULL: Record<DesignationEnum, string> = {
  'PRINCIPAL':         'Principal',
  'SUPDT.':            'Superintendent',
  'FDC':               'First Division Clerk',
  'SDC':               'Second Division Clerk',
  'TYPIST':            'Typist',
  'GROUP D':           'Group D',
  'SEL GR LECT':       'Sel. Grade Lecturer',
  'LECTURER':          'Lecturer',
  'INSTRUCTOR':        'Instructor',
  'ASST. INST':        'Assistant Instructor',
  'MECHANIC':          'Mechanic',
  'HELPER':            'Helper',
  'SYS. ANALIST':      'System Analyst',
  'OPERATOR':          'Operator',
  'HOD':               'Head of the Department',
  'LIBRARIAN':         'Librarian',
  'ENGLISH PART TIME': 'Part Time Lecturer in English',
  'ATTENDER':          'Attender',
  'OTHER':             '',
};

/** Departments as printed on certificates. */
export const DEPT_FULL: Record<DeptEnum, string> = {
  OFFICE:     'Office',
  ME:         'Mechanical Engg.',
  CE:         'Civil Engg.',
  EC:         'Electronics & Communication Engg.',
  CS:         'Computer Science & Engg.',
  SCIENCE:    'Science',
  ELECTRICAL: 'Electrical & Electronics Engg.',
};

export const STATUSES: StatusEnum[] = [
  'IN SERVICE',
  'RTRD',
  'DECEASED',
  'RESIGNED',
  'TRANSFERRED',
];

export const DEPT_COLORS: Record<DeptEnum, string> = {
  CE: '#3B82F6',
  ME: '#10B981',
  EC: '#8B5CF6',
  CS: '#F59E0B',
  OFFICE: '#6B7280',
  SCIENCE: '#06B6D4',
  ELECTRICAL: '#F97316',
};

export const STATUS_STYLES: Record<StatusEnum, { bg: string; text: string }> = {
  'IN SERVICE': { bg: '#DCFCE7', text: '#15803D' },
  RTRD: { bg: '#F3F4F6', text: '#4B5563' },
  DECEASED: { bg: '#1F2937', text: '#D1D5DB' },
  RESIGNED: { bg: '#FEF3C7', text: '#92400E' },
  TRANSFERRED: { bg: '#DBEAFE', text: '#1D4ED8' },
};

export const PAY_SCALES = [
  'AICTE LEVEL 9A',
  'AICTE LEVEL 10',
  'AICTE LEVEL 11',
  'AICTE LEVEL 12',
  'STATE SCALE SDC',
  'STATE SCALE FDC',
  'STATE SCALE GROUP D',
  'OTHER',
];

export const MONTHS = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

export const DESIGNATION_ORDER: string[] = [
  'PRINCIPAL',
  'SUPDT.',
  'FDC',
  'SDC',
  'TYPIST',
  'ATTENDER',
  'GROUP D',
  'HOD',
  'LECTURER',
  'SEL GR LECT',
  'SYS. ANALIST',
  'OPERATOR',
  'INSTRUCTOR',
  'ASST. INST',
  'MECHANIC',
  'HELPER',
  'LIBRARIAN',
  'ENGLISH PART TIME',
  'OTHER',
];

export const APPOINTMENT_TYPE_LABELS: Record<string, string> = {
  DIRECT:    'Direct',
  PROMOTION: 'Promotion',
};

export const DEDUCTION_HEADS = [
  { key: 'itDeduction', label: 'IT' },
  { key: 'ptDeduction', label: 'PT' },
  { key: 'gslic',       label: 'GSLIC' },
  { key: 'lic',         label: 'LIC' },
  { key: 'fbf',         label: 'FBF' },
] as const;

export const VACANCY_REASON_LABELS: Record<string, string> = {
  RETIREMENT:      'Retirement',
  RESIGNATION:     'Resignation',
  TRANSFER:        'Transfer',
  DECEASED:        'Deceased',
  NEW_POST:        'New Sanctioned Post',
  PROMOTION_CHAIN: 'Promotion (Cascade)',
};

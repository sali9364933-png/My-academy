import type { Timestamp } from 'firebase/firestore';

export type ProgramType = 'SSC' | 'HSC';

export type BatchId =
  | 'SSC_2028'
  | 'SSC_2029'
  | 'SSC_2030'
  | 'SSC_2031'
  | 'SSC_2032'
  | 'SSC_2033'
  | 'SSC_2034'
  | 'SSC_2035'
  | 'HSC_2028'
  | 'HSC_2029'
  | 'HSC_2030'
  | 'HSC_2031'
  | 'HSC_2032'
  | 'HSC_2033'
  | 'HSC_2034'
  | 'HSC_2035';

export type SubjectName = 'Physics' | 'Chemistry' | 'Biology' | 'General Science';
export type UserRole = 'admin' | 'student';
export type AdmissionStatus = 'pending' | 'approved' | 'rejected';

export interface PredefinedBatch {
  id: BatchId;
  program: ProgramType;
  year: number;
  label: string;
  description: string;
}

export interface AdminRecord {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  role: 'admin';
  createdAt?: Timestamp;
}

export interface UserAccount {
  uid: string;
  role: UserRole;
  displayName: string;
  email: string;
  studentId?: string;
  batchId?: BatchId;
  status: 'active' | 'inactive';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentProfile {
  uid: string;
  studentId: string;
  name: string;
  phone: string;
  address: string;
  batchId: BatchId;
  program: ProgramType;
  authEmail: string;
  status: 'active' | 'inactive';
  inviteId?: string;
  portalKey?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentInviteRecord {
  inviteId: string;
  studentId: string;
  activationCode: string;
  name: string;
  phone: string;
  address: string;
  batchId: BatchId;
  program: ProgramType;
  linkedEmail: string;
  status: 'pending' | 'claimed';
  claimedUid?: string;
  claimedEmail?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdmissionRecord {
  id: string;
  applicationId: string;
  studentName: string;
  phone: string;
  address: string;
  status: AdmissionStatus;
  assignedBatchId?: BatchId;
  assignedStudentId?: string;
  activationCode?: string;
  inviteId?: string;
  createdUid?: string;
  reviewedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoutineRecord {
  id: string;
  batchId: BatchId;
  subject: SubjectName;
  classDate: string;
  startTime: string;
  endTime: string;
  teacherName: string;
  instructions: string;
  published: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HomeworkRecord {
  id: string;
  title: string;
  batchId: BatchId;
  subject: SubjectName;
  instructions: string;
  publishDate: string;
  deadline: string;
  pdfUrl: string;
  pdfStoragePath: string;
  pdfFileName: string;
  pdfFileSize: number;
  published: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  content: string;
  targetType: 'all' | 'batch';
  targetBatchId?: BatchId;
  priority: 'normal' | 'important';
  published: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type DeviceCategory = 'Mobile' | 'Tablet' | 'Desktop';

export interface SiteVisitRecord {
  id: string;
  visitId: string;
  visitorKey: string;
  deviceName: string;
  deviceType: DeviceCategory;
  os: string;
  browser: string;
  path: string;
  createdAt?: Timestamp;
}

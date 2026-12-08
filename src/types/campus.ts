export type NavSection = 'home' | 'college' | 'tutor' | 'progress' | 'profile';
export type CollegeSubTab = 'subjects' | 'timetable' | 'assignments' | 'exams' | 'notes';

export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI';
export type SlotType = 'LECTURE' | 'LAB' | 'TUTORIAL';
export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type AssignmentStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
export type ExamType = 'MID_SEM' | 'END_SEM' | 'PRACTICAL' | 'QUIZ';
export type MaterialType = 'NOTE' | 'SLIDES' | 'PAPER' | 'LINK';
export type MilestoneStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type NotificationCategory = 'ATTENDANCE' | 'EXAM' | 'ASSIGNMENT' | 'SYSTEM';
export type StudentGender = 'MALE' | 'FEMALE';

export const FIELD_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  DATE_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  TIME_REGEX: /^[0-2][0-9]:[0-5][0-9]$/,
  HEX_REGEX: /^#[0-9a-fA-F]{6}$/,
  DISPLAY_NAME_MAX: 80,
  BRANCH_MAX: 80,
  ROLL_MAX: 40,
  SUBJECT_CODE_MAX: 20,
  SUBJECT_NAME_MAX: 100,
  FACULTY_MAX: 80,
  ROOM_MAX: 40,
  TITLE_MAX: 160,
  DESC_MAX: 1000,
  SYLLABUS_MAX: 1000,
  CONTENT_MAX: 8000,
  URL_MAX: 500,
  PHASE_MAX: 80,
  ROADMAP_DESC_MAX: 600,
  SKILLS_MAX_ITEMS: 10,
  SKILL_ITEM_MAX: 40,
} as const;

export const DEFAULT_CLASSES_START_DATE = '2026-12-09';

export interface StudentProfile {
  uid: string;
  displayName: string;
  email: string;
  branch: string;
  semester: number;
  rollNumber: string;
  gender?: StudentGender;
  targetAttendance: number;
  currentCgpa: number;
  notificationsEnabled: boolean;
  examAlertsEnabled: boolean;
  attendanceAlertsEnabled: boolean;
  seededDemo: boolean;
  classesStartDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  faculty: string;
  credits: number;
  attendedClasses: number;
  totalClasses: number;
  targetPercentage: number;
  colorHex: string;
  gradePoint: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimetableSlot {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  room: string;
  slotType: SlotType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AttachmentStorageMode = 'SYNCED' | 'LOCAL';

export interface Assignment {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  description: string;
  dueDate: string;
  priority: PriorityLevel;
  status: AssignmentStatus;
  attachmentId?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentSize?: number;
  attachmentStorage?: AttachmentStorageMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Exam {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  examType: ExamType;
  examDate: string;
  examTime: string;
  venue: string;
  syllabus: string;
  preparedPercent: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyMaterial {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  title: string;
  content: string;
  resourceUrl: string;
  materialType: MaterialType;
  attachmentId?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentSize?: number;
  attachmentStorage?: AttachmentStorageMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoadmapMilestone {
  id: string;
  ownerId: string;
  phase: string;
  title: string;
  description: string;
  orderIndex: number;
  status: MilestoneStatus;
  skills: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentNotification {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  isRead: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  subjectContext: string;
  content: string;
  createdAt?: unknown;
}

export type AttendanceLogStatus = 'PRESENT' | 'ABSENT' | 'CANCELLED';

export interface AttendanceLog {
  id: string;
  ownerId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  date: string;
  slotKey: string;
  status: AttendanceLogStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Holiday {
  id: string;
  ownerId: string;
  date: string;
  reason: string;
  createdAt?: unknown;
}

export const SHARED_PRESET_CONFIG = {
  PRESET_ID: 'hunnypamani46_default',
  PUBLISHER_EMAIL: 'harshuljain923@gmail.com',
  RECIPIENT_EMAIL: 'hunnypamani46@gmail.com',
} as const;

export interface SharedPresetInfo {
  id: string;
  publisherUid: string;
  publisherEmail: string;
  targetEmail: string;
  classesStartDate: string;
  branch: string;
  semester: number;
  targetAttendance: number;
  subjectCount: number;
  slotCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}


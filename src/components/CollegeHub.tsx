import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Calendar,
  CalendarOff,
  Check,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Paperclip,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { parseApiJson } from '../lib/apiClient';
import {
  daysUntilDate,
  formatTime12h,
  getBunkSummary,
  isValidHttpUrl,
  parse24hToParts,
  partsTo24h,
  simulateAttendance,
} from '../lib/bunkCalculator';
import { formatFileSize } from '../lib/localFiles';
import {
  Assignment,
  AssignmentStatus,
  AttachmentStorageMode,
  AttendanceLog,
  AttendanceLogStatus,
  CollegeSubTab,
  DayOfWeek,
  Exam,
  ExamType,
  Holiday,
  MaterialType,
  PriorityLevel,
  SlotType,
  StudyMaterial,
  Subject,
  TimetableSlot,
} from '../types/campus';

interface CollegeHubProps {
  activeSubTab: CollegeSubTab;
  onChangeSubTab: (tab: CollegeSubTab) => void;
  subjects: Subject[];
  timetable: TimetableSlot[];
  assignments: Assignment[];
  exams: Exam[];
  notes: StudyMaterial[];
  attendanceLogs: AttendanceLog[];
  holidays: Holiday[];
  classesStartDate: string;
  onAddSubject: (input: {
    code: string;
    name: string;
    faculty: string;
    credits: number;
    attendedClasses: number;
    totalClasses: number;
    targetPercentage: number;
    colorHex: string;
    gradePoint: number;
  }) => Promise<void>;
  onUpdateSubjectDetails: (
    subjectId: string,
    patch: {
      code: string;
      name: string;
      faculty: string;
      credits: number;
      attendedClasses: number;
      totalClasses: number;
      targetPercentage: number;
      colorHex: string;
      gradePoint: number;
    }
  ) => Promise<void>;
  onMarkAttendance: (subject: Subject, attendedDelta: number, totalDelta: number) => Promise<void>;
  onLogDailyAttendance: (
    subject: Subject,
    date: string,
    slotKey: string,
    status: AttendanceLogStatus
  ) => Promise<void>;
  onDeleteAttendanceLog: (log: AttendanceLog) => Promise<void>;
  onMarkHoliday: (date: string, reason?: string) => Promise<void>;
  onUpdateHolidayReason: (date: string, reason: string) => Promise<void>;
  onRemoveHoliday: (date: string) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onAddTimetableSlot: (input: {
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    room: string;
    slotType: SlotType;
  }) => Promise<void>;
  onUpdateTimetableSlot: (
    slotId: string,
    patch: {
      subjectId: string;
      subjectName: string;
      subjectCode: string;
      dayOfWeek: DayOfWeek;
      startTime: string;
      endTime: string;
      room: string;
      slotType: SlotType;
    }
  ) => Promise<void>;
  onDeleteTimetableSlot: (slotId: string) => Promise<void>;
  onAddAssignment: (input: {
    subjectId: string;
    subjectName: string;
    title: string;
    description: string;
    dueDate: string;
    priority: PriorityLevel;
    file?: File | null;
  }) => Promise<void>;
  onUpdateAssignment: (
    assignmentId: string,
    patch: {
      subjectId: string;
      subjectName: string;
      title: string;
      description: string;
      dueDate: string;
      priority: PriorityLevel;
      status: AssignmentStatus;
      file?: File | null;
      removeAttachment?: boolean;
    }
  ) => Promise<void>;
  onAttachFileToAssignment: (assignmentId: string, file: File) => Promise<void>;
  onUpdateAssignmentStatus: (id: string, status: AssignmentStatus) => Promise<void>;
  onDeleteAssignment: (id: string) => Promise<void>;
  onAddExam: (input: {
    subjectId: string;
    subjectName: string;
    title: string;
    examType: ExamType;
    examDate: string;
    examTime: string;
    venue: string;
    syllabus: string;
  }) => Promise<void>;
  onUpdateExam: (
    examId: string,
    patch: {
      subjectId: string;
      subjectName: string;
      title: string;
      examType: ExamType;
      examDate: string;
      examTime: string;
      venue: string;
      syllabus: string;
      preparedPercent: number;
    }
  ) => Promise<void>;
  onUpdateExamPrepared: (id: string, preparedPercent: number) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  onAddNote: (input: {
    subjectId: string;
    subjectName: string;
    title: string;
    content: string;
    resourceUrl: string;
    materialType: MaterialType;
    file?: File | null;
  }) => Promise<void>;
  onUpdateNote: (
    noteId: string,
    patch: {
      subjectId: string;
      subjectName: string;
      title: string;
      content: string;
      resourceUrl: string;
      materialType: MaterialType;
      file?: File | null;
      removeAttachment?: boolean;
    }
  ) => Promise<void>;
  onAttachFileToNote: (noteId: string, file: File) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onResolveAttachment: (
    attachmentId: string,
    mimeType?: string,
    storage?: AttachmentStorageMode
  ) => Promise<{ blob: Blob; name: string; mimeType: string } | null>;
  onAskTutor: (prompt: string, subjectContext: string) => void;
}

const DAYS: DayOfWeek[] = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

interface StudyPlanResult {
  focusStrategy?: string;
  blocks?: Array<{ dayRange: string; title: string; actionItem: string }>;
}

const JS_DAY_TO_CODE: Record<number, DayOfWeek | null> = {
  0: null,
  1: 'MON',
  2: 'TUE',
  3: 'WED',
  4: 'THU',
  5: 'FRI',
  6: null,
};

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_ALL = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function Time12hPicker({
  value24,
  onChange24,
}: {
  value24: string;
  onChange24: (next24: string) => void;
}) {
  const { hour12, minute, period } = parse24hToParts(value24);
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <select
        aria-label="Hour"
        value={hour12}
        onChange={(e) => onChange24(partsTo24h(Number(e.target.value), minute, period))}
        className="px-2 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <select
        aria-label="Minute"
        value={minute}
        onChange={(e) => onChange24(partsTo24h(hour12, e.target.value, period))}
        className="px-2 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
      >
        {MINUTES_ALL.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <select
        aria-label="AM or PM"
        value={period}
        onChange={(e) =>
          onChange24(partsTo24h(hour12, minute, e.target.value as 'AM' | 'PM'))
        }
        className="px-2 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

export function CollegeHub({
  activeSubTab,
  onChangeSubTab,
  subjects,
  timetable,
  assignments,
  exams,
  notes,
  attendanceLogs,
  holidays,
  classesStartDate,
  onAddSubject,
  onUpdateSubjectDetails,
  onMarkAttendance,
  onLogDailyAttendance,
  onDeleteAttendanceLog,
  onMarkHoliday,
  onUpdateHolidayReason,
  onRemoveHoliday,
  onDeleteSubject,
  onAddTimetableSlot,
  onUpdateTimetableSlot,
  onDeleteTimetableSlot,
  onAddAssignment,
  onUpdateAssignment,
  onAttachFileToAssignment,
  onUpdateAssignmentStatus,
  onDeleteAssignment,
  onAddExam,
  onUpdateExam,
  onUpdateExamPrepared,
  onDeleteExam,
  onAddNote,
  onUpdateNote,
  onAttachFileToNote,
  onDeleteNote,
  onResolveAttachment,
  onAskTutor,
}: CollegeHubProps) {
  const { getIdToken } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Subject & Bunk Simulator State (default 0/0 since total semester lectures aren't known upfront)
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subFaculty, setSubFaculty] = useState('');
  const [subCredits, setSubCredits] = useState(4);
  const [subAttended, setSubAttended] = useState(0);
  const [subTotal, setSubTotal] = useState(0);
  const [subTarget, setSubTarget] = useState(75);
  const [simSubjectId, setSimSubjectId] = useState<string | null>(null);
  const [simExtraAttend, setSimExtraAttend] = useState(0);
  const [simExtraMiss, setSimExtraMiss] = useState(2);

  // Day-by-Day Attendance Register State
  const [logDate, setLogDate] = useState(() => getTodayIso());
  const [dailyBusyKey, setDailyBusyKey] = useState<string | null>(null);
  const [holidayReason, setHolidayReason] = useState('');
  const [holidayBusy, setHolidayBusy] = useState(false);
  const [extraLecSubjectId, setExtraLecSubjectId] = useState('');

  // Timetable State
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('MON');
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [slotSubjectId, setSlotSubjectId] = useState('');
  const [slotDay, setSlotDay] = useState<DayOfWeek>('MON');
  const [slotStart, setSlotStart] = useState('09:00');
  const [slotEnd, setSlotEnd] = useState('10:00');
  const [slotRoom, setSlotRoom] = useState('LH-204');
  const [slotType, setSlotType] = useState<SlotType>('LECTURE');

  // Assignments State
  const [asgFilter, setAsgFilter] = useState<'ALL' | AssignmentStatus>('ALL');
  const [showAsgForm, setShowAsgForm] = useState(false);
  const [asgSubjectId, setAsgSubjectId] = useState('');
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDesc, setAsgDesc] = useState('');
  const [asgDate, setAsgDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [asgPriority, setAsgPriority] = useState<PriorityLevel>('HIGH');
  const [asgFile, setAsgFile] = useState<File | null>(null);

  // Exams State
  const [showExamForm, setShowExamForm] = useState(false);
  const [exSubjectId, setExSubjectId] = useState('');
  const [exTitle, setExTitle] = useState('');
  const [exType, setExType] = useState<ExamType>('MID_SEM');
  const [exDate, setExDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exTime, setExTime] = useState('10:00 AM');
  const [exVenue, setExVenue] = useState('Main Hall');
  const [exSyllabus, setExSyllabus] = useState('');
  const [planLoadingId, setPlanLoadingId] = useState<string | null>(null);
  const [studyPlans, setStudyPlans] = useState<Record<string, StudyPlanResult>>({});

  // Notes State
  const [noteSubjectFilter, setNoteSubjectFilter] = useState('ALL');
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteSubjectId, setNoteSubjectId] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteUrl, setNoteUrl] = useState('');
  const [noteType, setNoteType] = useState<MaterialType>('NOTE');
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const [fileBusyId, setFileBusyId] = useState<string | null>(null);
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{
    url: string;
    name: string;
    mimeType: string;
  } | null>(null);

  // Inline Edit States across all entities
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubDraft, setEditSubDraft] = useState<{
    code: string;
    name: string;
    faculty: string;
    credits: number;
    attendedClasses: number;
    totalClasses: number;
    targetPercentage: number;
    colorHex: string;
    gradePoint: number;
  } | null>(null);

  const [editingHolidayDate, setEditingHolidayDate] = useState<string | null>(null);
  const [editHolidayReasonDraft, setEditHolidayReasonDraft] = useState('');

  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editSlotDraft, setEditSlotDraft] = useState<{
    subjectId: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    room: string;
    slotType: SlotType;
  } | null>(null);

  const [editingAsgId, setEditingAsgId] = useState<string | null>(null);
  const [editAsgDraft, setEditAsgDraft] = useState<{
    subjectId: string;
    title: string;
    description: string;
    dueDate: string;
    priority: PriorityLevel;
    status: AssignmentStatus;
    file: File | null;
    removeAttachment: boolean;
  } | null>(null);

  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [editExamDraft, setEditExamDraft] = useState<{
    subjectId: string;
    title: string;
    examType: ExamType;
    examDate: string;
    examTime: string;
    venue: string;
    syllabus: string;
    preparedPercent: number;
  } | null>(null);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteDraft, setEditNoteDraft] = useState<{
    subjectId: string;
    materialType: MaterialType;
    title: string;
    content: string;
    resourceUrl: string;
    file: File | null;
    removeAttachment: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (previewFile?.url) {
        URL.revokeObjectURL(previewFile.url);
      }
    };
  }, [previewFile]);

  const simSubject = useMemo(
    () => subjects.find((s) => s.id === simSubjectId) ?? subjects[0] ?? null,
    [subjects, simSubjectId]
  );

  const selectedDateDayIdx = useMemo(() => {
    const parsed = new Date(`${logDate}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? new Date().getDay() : parsed.getDay();
  }, [logDate]);

  const selectedDateWeekday: DayOfWeek | null = JS_DAY_TO_CODE[selectedDateDayIdx] ?? null;
  const isSelectedWeekend = selectedDateWeekday === null;
  const isBeforeClassesStart = logDate < classesStartDate;

  const selectedDateHoliday = useMemo(
    () => holidays.find((h) => h.date === logDate) ?? null,
    [holidays, logDate]
  );

  const scheduledForLogDate = useMemo(
    () =>
      selectedDateWeekday
        ? timetable.filter((t) => t.dayOfWeek === selectedDateWeekday)
        : [],
    [timetable, selectedDateWeekday]
  );

  const extraLogsForDate = useMemo(
    () =>
      attendanceLogs.filter(
        (l) => l.date === logDate && !scheduledForLogDate.some((s) => s.id === l.slotKey)
      ),
    [attendanceLogs, logDate, scheduledForLogDate]
  );

  const daySlots = useMemo(
    () => timetable.filter((t) => t.dayOfWeek === selectedDay),
    [timetable, selectedDay]
  );

  const filteredAssignments = useMemo(() => {
    if (asgFilter === 'ALL') return assignments;
    return assignments.filter((a) => a.status === asgFilter);
  }, [assignments, asgFilter]);

  const filteredNotes = useMemo(() => {
    if (noteSubjectFilter === 'ALL') return notes;
    return notes.filter((n) => n.subjectId === noteSubjectFilter);
  }, [notes, noteSubjectFilter]);

  const handleDailyLog = async (
    subject: Subject,
    slotKey: string,
    status: AttendanceLogStatus
  ) => {
    setFormError(null);
    setDailyBusyKey(`${subject.id}_${slotKey}`);
    try {
      await onLogDailyAttendance(subject, logDate, slotKey, status);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save daily attendance.');
    } finally {
      setDailyBusyKey(null);
    }
  };

  const handleLogExtraLecture = async (status: AttendanceLogStatus) => {
    const chosen = subjects.find((s) => s.id === (extraLecSubjectId || subjects[0]?.id));
    if (!chosen) return;
    const slotKey = `lec_${Date.now().toString(36)}`;
    await handleDailyLog(chosen, slotKey, status);
  };

  const handleToggleDateHoliday = async () => {
    setFormError(null);
    setHolidayBusy(true);
    try {
      if (selectedDateHoliday) {
        await onRemoveHoliday(logDate);
      } else {
        await onMarkHoliday(logDate, holidayReason || 'College Holiday / Chutti');
        setHolidayReason('');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to update holiday.');
    } finally {
      setHolidayBusy(false);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!subCode.trim() || !subName.trim()) {
      setFormError('Please provide both subject code and subject name.');
      return;
    }
    if (subAttended > subTotal) {
      setFormError('Attended classes cannot exceed total classes.');
      return;
    }
    setSaving(true);
    try {
      await onAddSubject({
        code: subCode,
        name: subName,
        faculty: subFaculty,
        credits: subCredits,
        attendedClasses: subAttended,
        totalClasses: subTotal,
        targetPercentage: subTarget,
        colorHex: '#2563EB',
        gradePoint: 8.5,
      });
      setSubCode('');
      setSubName('');
      setSubFaculty('');
      setShowSubjectForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save subject.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const chosen = subjects.find((s) => s.id === (slotSubjectId || subjects[0]?.id));
    if (!chosen) {
      setFormError('Add at least one subject first before adding a timetable slot.');
      return;
    }
    setSaving(true);
    try {
      await onAddTimetableSlot({
        subjectId: chosen.id,
        subjectName: chosen.name,
        subjectCode: chosen.code,
        dayOfWeek: slotDay,
        startTime: slotStart,
        endTime: slotEnd,
        room: slotRoom,
        slotType,
      });
      setSelectedDay(slotDay);
      setShowSlotForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save slot.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const chosen = subjects.find((s) => s.id === (asgSubjectId || subjects[0]?.id));
    if (!chosen) {
      setFormError('Add a subject first to assign coursework.');
      return;
    }
    if (!asgTitle.trim()) {
      setFormError('Assignment title is required.');
      return;
    }
    setSaving(true);
    try {
      await onAddAssignment({
        subjectId: chosen.id,
        subjectName: chosen.name,
        title: asgTitle,
        description: asgDesc,
        dueDate: asgDate,
        priority: asgPriority,
        file: asgFile,
      });
      setAsgTitle('');
      setAsgDesc('');
      setAsgFile(null);
      setShowAsgForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const chosen = subjects.find((s) => s.id === (exSubjectId || subjects[0]?.id));
    if (!chosen) {
      setFormError('Add a subject first to schedule an exam.');
      return;
    }
    if (!exTitle.trim()) {
      setFormError('Exam title is required.');
      return;
    }
    setSaving(true);
    try {
      await onAddExam({
        subjectId: chosen.id,
        subjectName: chosen.name,
        title: exTitle,
        examType: exType,
        examDate: exDate,
        examTime: formatTime12h(exTime),
        venue: exVenue,
        syllabus: exSyllabus,
      });
      setExTitle('');
      setExSyllabus('');
      setShowExamForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save exam.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const chosen = subjects.find((s) => s.id === (noteSubjectId || subjects[0]?.id));
    if (!chosen) {
      setFormError('Add a subject first before saving study materials.');
      return;
    }
    if (!noteTitle.trim()) {
      setFormError('Material title is required.');
      return;
    }
    if (!isValidHttpUrl(noteUrl)) {
      setFormError('Resource link must start with http:// or https://');
      return;
    }
    setSaving(true);
    try {
      await onAddNote({
        subjectId: chosen.id,
        subjectName: chosen.name,
        title: noteTitle,
        content: noteContent,
        resourceUrl: noteUrl,
        materialType: noteType,
        file: noteFile,
      });
      setNoteTitle('');
      setNoteContent('');
      setNoteUrl('');
      setNoteFile(null);
      setShowNoteForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save study material.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAddNoteFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFormError(null);
    setFileNotice(null);
    const chosen =
      subjects.find((s) => s.id === (noteSubjectFilter !== 'ALL' ? noteSubjectFilter : noteSubjectId)) ??
      subjects[0];
    if (!chosen) {
      setFormError('Add a subject first before uploading notes or PDF/DOC files.');
      return;
    }
    setSaving(true);
    try {
      const files = Array.from(fileList);
      for (const f of files) {
        const cleanTitle = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || f.name;
        const lower = f.name.toLowerCase();
        const inferredType: MaterialType =
          lower.endsWith('.ppt') || lower.endsWith('.pptx')
            ? 'SLIDES'
            : lower.endsWith('.pdf')
            ? 'PAPER'
            : 'NOTE';
        await onAddNote({
          subjectId: chosen.id,
          subjectName: chosen.name,
          title: cleanTitle.slice(0, 160),
          content: `Attached document: ${f.name} (${formatFileSize(f.size)})`,
          resourceUrl: '',
          materialType: inferredType,
          file: f,
        });
      }
      setFileNotice(`Uploaded ${files.length} ${files.length === 1 ? 'file' : 'files'} to ${chosen.code} · ${chosen.name}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPickAssignmentFile = (file: File | null) => {
    if (!file) return;
    setAsgFile(file);
    if (!asgTitle.trim()) {
      const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleanTitle) setAsgTitle(cleanTitle.slice(0, 160));
    }
    setShowAsgForm(true);
  };

  const handleAttachExistingAssignment = async (assignmentId: string, file: File | null) => {
    if (!file) return;
    setFormError(null);
    setFileBusyId(assignmentId);
    try {
      await onAttachFileToAssignment(assignmentId, file);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to attach file.');
    } finally {
      setFileBusyId(null);
    }
  };

  const handleAttachExistingNote = async (noteId: string, file: File | null) => {
    if (!file) return;
    setFormError(null);
    setFileBusyId(noteId);
    try {
      await onAttachFileToNote(noteId, file);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to attach file.');
    } finally {
      setFileBusyId(null);
    }
  };

  const handleOpenOrDownloadAttachment = async (
    itemId: string,
    attachmentId: string,
    attachmentName: string,
    mimeType?: string,
    storage?: AttachmentStorageMode,
    forceDownload = false
  ) => {
    setFormError(null);
    setFileBusyId(itemId);
    try {
      const resolved = await onResolveAttachment(attachmentId, mimeType, storage);
      if (!resolved) {
        setFormError(
          `"${attachmentName}" was uploaded on another device (over 480 KB local limit). Re-attach it on this device or add a Drive link.`
        );
        return;
      }
      const url = URL.createObjectURL(resolved.blob);
      const isPreviewable =
        !forceDownload &&
        (resolved.mimeType === 'application/pdf' ||
          resolved.mimeType.startsWith('image/') ||
          resolved.mimeType.startsWith('text/'));

      if (isPreviewable) {
        setPreviewFile({ url, name: resolved.name, mimeType: resolved.mimeType });
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = resolved.name || attachmentName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to open file.');
    } finally {
      setFileBusyId(null);
    }
  };

  const handleGenerateStudyPlan = async (exam: Exam) => {
    setFormError(null);
    setPlanLoadingId(exam.id);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/ai/study-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          subjectName: exam.subjectName,
          topic: exam.syllabus || exam.title,
          daysRemaining: Math.max(1, daysUntilDate(exam.examDate)),
        }),
      });
      const data = await parseApiJson<StudyPlanResult & { error?: string }>(resp);
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate study plan.');
      }
      setStudyPlans((prev) => ({ ...prev, [exam.id]: data }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Study plan generation failed.');
    } finally {
      setPlanLoadingId(null);
    }
  };

  const subTabs: Array<{ id: CollegeSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'subjects', label: 'Subjects & Bunk', icon: <Calculator className="w-4 h-4" /> },
    { id: 'timetable', label: 'Timetable', icon: <Calendar className="w-4 h-4" /> },
    { id: 'assignments', label: 'Assignments', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'exams', label: 'Exams', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes & Links', icon: <FileText className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            College Hub
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Subjects, 75% bunk calculator, timetable, deadlines, exam prep, and study materials.
          </p>
        </div>
      </div>

      {/* Segmented Sub-Navigation */}
      <div className="flex items-center gap-1 p-1.5 bg-slate-100 rounded-xl overflow-x-auto">
        {subTabs.map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFormError(null);
                onChangeSubTab(tab.id);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {formError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-3">
          <span>{formError}</span>
          <button
            type="button"
            onClick={() => setFormError(null)}
            className="p-1 text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: SUBJECTS & BUNK CALCULATOR */}
      {activeSubTab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Enrolled Subjects ({subjects.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowSubjectForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Subject</span>
              </button>
            </div>

            {showSubjectForm && (
              <form
                onSubmit={handleCreateSubject}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <p className="text-xs text-slate-500">
                  Don&apos;t know total semester lectures yet? Leave Attended &amp; Conducted so far at <span className="font-mono font-semibold text-slate-700">0 / 0</span> and track day by day.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    <span>Subject Code</span>
                    <input
                      type="text"
                      required
                      maxLength={20}
                      placeholder="AI401"
                      value={subCode}
                      onChange={(e) => setSubCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                  <label className="sm:col-span-2 space-y-1 text-xs font-medium text-slate-700">
                    <span>Subject Name</span>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="Natural Language Processing"
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                  <label className="col-span-2 space-y-1 text-xs font-medium text-slate-700">
                    <span>Faculty</span>
                    <input
                      type="text"
                      maxLength={80}
                      placeholder="Dr. S. Rao"
                      value={subFaculty}
                      onChange={(e) => setSubFaculty(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    <span>Attended so far</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={subAttended}
                      onChange={(e) => setSubAttended(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    <span>Held so far</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={subTotal}
                      onChange={(e) => setSubTotal(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    <span>Credits</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={subCredits}
                      onChange={(e) => setSubCredits(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <span>Target %</span>
                    <input
                      type="number"
                      min={50}
                      max={100}
                      value={subTarget}
                      onChange={(e) => setSubTarget(Number(e.target.value))}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSubjectForm(false)}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      {saving ? 'Saving...' : 'Save Subject'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {subjects.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">No subjects added yet</p>
                <p className="text-xs text-slate-500">
                  Add your B.Tech AI &amp; DS courses to monitor attendance and safe bunks.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {subjects.map((sub) => {
                  const summary = getBunkSummary(
                    sub.attendedClasses,
                    sub.totalClasses,
                    sub.targetPercentage
                  );
                  const isEditingSub = editingSubjectId === sub.id && editSubDraft !== null;
                  if (isEditingSub && editSubDraft) {
                    return (
                      <form
                        key={sub.id}
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setFormError(null);
                          if (editSubDraft.attendedClasses > editSubDraft.totalClasses) {
                            setFormError('Attended classes cannot exceed held classes.');
                            return;
                          }
                          setSaving(true);
                          try {
                            await onUpdateSubjectDetails(sub.id, editSubDraft);
                            setEditingSubjectId(null);
                            setEditSubDraft(null);
                          } catch (err) {
                            setFormError(err instanceof Error ? err.message : 'Unable to update subject.');
                          } finally {
                            setSaving(false);
                          }
                        }}
                        className="bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-blue-700">
                            Editing Subject · {sub.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubjectId(null);
                              setEditSubDraft(null);
                            }}
                            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <label className="space-y-1 text-xs font-medium text-slate-700">
                            <span>Code</span>
                            <input
                              type="text"
                              required
                              maxLength={20}
                              value={editSubDraft.code}
                              onChange={(e) =>
                                setEditSubDraft({ ...editSubDraft, code: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                            />
                          </label>
                          <label className="sm:col-span-2 space-y-1 text-xs font-medium text-slate-700">
                            <span>Subject Name</span>
                            <input
                              type="text"
                              required
                              maxLength={100}
                              value={editSubDraft.name}
                              onChange={(e) =>
                                setEditSubDraft({ ...editSubDraft, name: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                          <label className="col-span-2 space-y-1 text-xs font-medium text-slate-700">
                            <span>Faculty</span>
                            <input
                              type="text"
                              maxLength={80}
                              value={editSubDraft.faculty}
                              onChange={(e) =>
                                setEditSubDraft({ ...editSubDraft, faculty: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                            />
                          </label>
                          <label className="space-y-1 text-xs font-medium text-slate-700">
                            <span>Attended</span>
                            <input
                              type="number"
                              min={0}
                              max={500}
                              value={editSubDraft.attendedClasses}
                              onChange={(e) =>
                                setEditSubDraft({
                                  ...editSubDraft,
                                  attendedClasses: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 text-xs font-medium text-slate-700">
                            <span>Held</span>
                            <input
                              type="number"
                              min={0}
                              max={500}
                              value={editSubDraft.totalClasses}
                              onChange={(e) =>
                                setEditSubDraft({
                                  ...editSubDraft,
                                  totalClasses: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 text-xs font-medium text-slate-700">
                            <span>Credits</span>
                            <input
                              type="number"
                              min={1}
                              max={6}
                              value={editSubDraft.credits}
                              onChange={(e) =>
                                setEditSubDraft({
                                  ...editSubDraft,
                                  credits: Number(e.target.value),
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 text-xs font-medium text-slate-700">
                            <span>Target %</span>
                            <input
                              type="number"
                              min={50}
                              max={100}
                              value={editSubDraft.targetPercentage}
                              onChange={(e) =>
                                setEditSubDraft({
                                  ...editSubDraft,
                                  targetPercentage: Number(e.target.value),
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                            <span>Grade Point (0–10)</span>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={0.5}
                              value={editSubDraft.gradePoint}
                              onChange={(e) =>
                                setEditSubDraft({
                                  ...editSubDraft,
                                  gradePoint: Number(e.target.value),
                                })
                              }
                              className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
                            />
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubjectId(null);
                                setEditSubDraft(null);
                              }}
                              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={saving}
                              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                            >
                              {saving ? 'Saving...' : 'Save Changes'}
                            </button>
                          </div>
                        </div>
                      </form>
                    );
                  }
                  return (
                    <div
                      key={sub.id}
                      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-slate-700">
                              {sub.code}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{sub.faculty || 'Faculty TBA'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{sub.credits} credits</span>
                          </div>
                          <h3 className="text-base font-semibold text-slate-900">{sub.name}</h3>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                              {summary.percent}%
                            </div>
                            <div
                              className={`text-xs font-semibold ${
                                summary.status === 'SAFE'
                                  ? 'text-emerald-600'
                                  : summary.status === 'BORDERLINE'
                                  ? 'text-amber-600'
                                  : 'text-red-600'
                              }`}
                            >
                              {summary.statusLabel}
                            </div>
                          </div>
                          <button
                            type="button"
                            aria-label={`Edit ${sub.name}`}
                            onClick={() => {
                              setEditingSubjectId(sub.id);
                              setEditSubDraft({
                                code: sub.code,
                                name: sub.name,
                                faculty: sub.faculty,
                                credits: sub.credits,
                                attendedClasses: sub.attendedClasses,
                                totalClasses: sub.totalClasses,
                                targetPercentage: sub.targetPercentage,
                                colorHex: sub.colorHex,
                                gradePoint: sub.gradePoint,
                              });
                            }}
                            className="p-2 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${sub.name}`}
                            onClick={() => onDeleteSubject(sub.id)}
                            className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            summary.status === 'SAFE'
                              ? 'bg-blue-600'
                              : summary.status === 'BORDERLINE'
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                          }`}
                          style={{ width: `${Math.min(100, summary.percent)}%` }}
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                        <div className="text-xs text-slate-600">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {sub.attendedClasses}/{sub.totalClasses}
                          </span>{' '}
                          classes · {summary.actionSummary}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onMarkAttendance(sub, 1, 1)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>+ Present</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkAttendance(sub, 0, 1)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>+ Absent</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSimSubjectId(sub.id);
                              setSimExtraAttend(0);
                              setSimExtraMiss(2);
                            }}
                            className="px-3 py-1.5 min-h-[38px] rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                          >
                            Simulate
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Day-by-Day Attendance Register */}
            {subjects.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 mt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Per-Lecture Attendance Register
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Mon–Fri only (Sat &amp; Sun excluded). Mark every lecture separately or set a Holiday (Chutti) so off days never count.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {logDate < classesStartDate && (
                      <button
                        type="button"
                        onClick={() => setLogDate(classesStartDate)}
                        className="px-3 py-1.5 min-h-[36px] rounded-lg bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                      >
                        Start ({classesStartDate})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLogDate(getTodayIso())}
                      className="px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Today
                    </button>
                    <input
                      type="date"
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 text-xs font-mono text-slate-800 tabular-nums"
                    />
                  </div>
                </div>

                {/* Holiday / Chutti Bar */}
                {!isBeforeClassesStart && !isSelectedWeekend && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    {selectedDateHoliday ? (
                      <>
                        <div className="flex items-center gap-2.5 text-xs">
                          <CalendarOff className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="font-semibold text-slate-900">
                            Holiday Marked ({selectedDateHoliday.reason})
                          </span>
                          <span className="text-slate-500">
                            · Excluded from attendance
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={holidayBusy}
                          onClick={handleToggleDateHoliday}
                          className="px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          {holidayBusy ? 'Updating...' : 'Remove Holiday'}
                        </button>
                      </>
                    ) : (
                      <>
                        <input
                          type="text"
                          maxLength={100}
                          placeholder="Holiday / Chutti reason (optional, e.g. Diwali, College Fest)"
                          value={holidayReason}
                          onChange={(e) => setHolidayReason(e.target.value)}
                          className="flex-1 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                        />
                        <button
                          type="button"
                          disabled={holidayBusy}
                          onClick={handleToggleDateHoliday}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-semibold disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          <CalendarOff className="w-3.5 h-3.5" />
                          <span>{holidayBusy ? 'Saving...' : 'Mark Holiday (Chutti)'}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}

                {isBeforeClassesStart ? (
                  <div className="py-8 text-center space-y-2 border border-blue-100 rounded-xl bg-blue-50/40">
                    <Calendar className="w-7 h-7 text-blue-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900">
                      Classes Start from {classesStartDate}
                    </p>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      {logDate} is before your semester start date ({classesStartDate}), so no classes are scheduled or counted yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setLogDate(classesStartDate)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                    >
                      <span>Jump to {classesStartDate}</span>
                    </button>
                  </div>
                ) : isSelectedWeekend ? (
                  <div className="py-8 text-center space-y-2 border border-slate-100 rounded-xl bg-slate-50/50">
                    <CalendarOff className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-sm font-semibold text-slate-800">
                      {selectedDateDayIdx === 6 ? 'Saturday' : 'Sunday'} — Weekend Off
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Saturdays and Sundays are automatically off and excluded from lecture counts. Pick any Monday–Friday date above to mark attendance.
                    </p>
                  </div>
                ) : selectedDateHoliday ? (
                  <div className="py-8 text-center space-y-2 border border-amber-200 rounded-xl bg-amber-50/40">
                    <CalendarOff className="w-7 h-7 text-amber-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-900">
                      {logDate} is a Holiday ({selectedDateHoliday.reason})
                    </p>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      No lectures are counted on this day. If any attendance had been logged earlier for {logDate}, it was automatically removed from totals.
                    </p>
                  </div>
                ) : (
                  <>
                    {scheduledForLogDate.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-500">
                          Scheduled Lectures on {selectedDateWeekday} ({logDate})
                        </p>
                        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl px-4">
                          {scheduledForLogDate.map((slot) => {
                            const sub = subjects.find((s) => s.id === slot.subjectId);
                            if (!sub) return null;
                            const existing = attendanceLogs.find(
                              (l) => l.date === logDate && l.subjectId === sub.id && l.slotKey === slot.id
                            );
                            const busy = dailyBusyKey === `${sub.id}_${slot.id}`;
                            return (
                              <div
                                key={slot.id}
                                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                                    {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)} · {slot.slotType}
                                  </div>
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {sub.code} · {sub.name}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {(['PRESENT', 'ABSENT', 'CANCELLED'] as const).map((st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleDailyLog(sub, slot.id, st)}
                                      className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                        existing?.status === st
                                          ? st === 'PRESENT'
                                            ? 'bg-emerald-600 text-white'
                                            : st === 'ABSENT'
                                            ? 'bg-red-600 text-white'
                                            : 'bg-slate-800 text-white'
                                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                      }`}
                                    >
                                      {st === 'PRESENT' ? 'Present' : st === 'ABSENT' ? 'Absent' : 'Cancelled'}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Per-Lecture Quick Logger (supports multiple lectures per subject per day) */}
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-slate-500">
                        Log Individual / Extra Lecture on {logDate}
                      </p>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                        <select
                          value={extraLecSubjectId || subjects[0]?.id || ''}
                          onChange={(e) => setExtraLecSubjectId(e.target.value)}
                          className="flex-1 px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name} ({s.attendedClasses}/{s.totalClasses})
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={dailyBusyKey !== null}
                            onClick={() => handleLogExtraLecture('PRESENT')}
                            className="px-3 py-2 min-h-[38px] rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold cursor-pointer"
                          >
                            + Present Lecture
                          </button>
                          <button
                            type="button"
                            disabled={dailyBusyKey !== null}
                            onClick={() => handleLogExtraLecture('ABSENT')}
                            className="px-3 py-2 min-h-[38px] rounded-lg bg-red-600 text-white hover:bg-red-700 text-xs font-semibold cursor-pointer"
                          >
                            + Absent Lecture
                          </button>
                          <button
                            type="button"
                            disabled={dailyBusyKey !== null}
                            onClick={() => handleLogExtraLecture('CANCELLED')}
                            className="px-3 py-2 min-h-[38px] rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300 text-xs font-semibold cursor-pointer"
                          >
                            + Cancelled
                          </button>
                        </div>
                      </div>

                      {extraLogsForDate.length > 0 && (
                        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl px-4">
                          {extraLogsForDate.map((log, idx) => {
                            const sub = subjects.find((s) => s.id === log.subjectId);
                            const busy = dailyBusyKey === `${log.subjectId}_${log.slotKey}`;
                            return (
                              <div
                                key={log.id}
                                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs text-blue-600 font-medium">
                                    Lecture #{idx + 1} logged on {logDate}
                                  </div>
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {log.subjectCode} · {log.subjectName}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {sub &&
                                    (['PRESENT', 'ABSENT', 'CANCELLED'] as const).map((st) => (
                                      <button
                                        key={st}
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleDailyLog(sub, log.slotKey, st)}
                                        className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                          log.status === st
                                            ? st === 'PRESENT'
                                              ? 'bg-emerald-600 text-white'
                                              : st === 'ABSENT'
                                              ? 'bg-red-600 text-white'
                                              : 'bg-slate-800 text-white'
                                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                        }`}
                                      >
                                        {st === 'PRESENT' ? 'Present' : st === 'ABSENT' ? 'Absent' : 'Cancelled'}
                                      </button>
                                    ))}
                                  <button
                                    type="button"
                                    aria-label="Remove lecture log"
                                    onClick={() => onDeleteAttendanceLog(log)}
                                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {holidays.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-500">
                      Marked Holidays / Chutti Days ({holidays.length})
                    </p>
                    <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                      {holidays.map((h) => {
                        const isEditingHoliday = editingHolidayDate === h.date;
                        return (
                          <div key={h.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                            {isEditingHoliday ? (
                              <form
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  setFormError(null);
                                  setHolidayBusy(true);
                                  try {
                                    await onUpdateHolidayReason(h.date, editHolidayReasonDraft);
                                    setEditingHolidayDate(null);
                                  } catch (err) {
                                    setFormError(
                                      err instanceof Error ? err.message : 'Unable to update holiday reason.'
                                    );
                                  } finally {
                                    setHolidayBusy(false);
                                  }
                                }}
                                className="flex-1 flex items-center gap-2"
                              >
                                <span className="font-mono text-amber-700 font-semibold tabular-nums shrink-0">
                                  {h.date}
                                </span>
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={editHolidayReasonDraft}
                                  onChange={(e) => setEditHolidayReasonDraft(e.target.value)}
                                  className="flex-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs"
                                />
                                <button
                                  type="submit"
                                  disabled={holidayBusy}
                                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingHolidayDate(null)}
                                  className="px-2 py-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </form>
                            ) : (
                              <>
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="font-mono text-amber-700 font-semibold tabular-nums shrink-0">
                                    {h.date}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-700 truncate">{h.reason}</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    aria-label={`Edit holiday ${h.date}`}
                                    onClick={() => {
                                      setEditingHolidayDate(h.date);
                                      setEditHolidayReasonDraft(h.reason);
                                    }}
                                    className="p-1 text-slate-400 hover:text-blue-600 rounded hover:bg-blue-50 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Remove holiday ${h.date}`}
                                    onClick={() => onRemoveHoliday(h.date)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {attendanceLogs.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-500">
                      Recent Lecture Log History (Tap status to edit)
                    </p>
                    <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                      {attendanceLogs.slice(0, 20).map((log) => {
                        const sub = subjects.find((s) => s.id === log.subjectId);
                        const busy = dailyBusyKey === `${log.subjectId}_${log.slotKey}`;
                        return (
                          <div
                            key={log.id}
                            className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                {log.date}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-900 truncate">
                                {log.subjectCode} · {log.subjectName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {sub ? (
                                (['PRESENT', 'ABSENT', 'CANCELLED'] as const).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                      setFormError(null);
                                      setDailyBusyKey(`${sub.id}_${log.slotKey}`);
                                      try {
                                        await onLogDailyAttendance(sub, log.date, log.slotKey, st);
                                      } catch (err) {
                                        setFormError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to update attendance entry.'
                                        );
                                      } finally {
                                        setDailyBusyKey(null);
                                      }
                                    }}
                                    className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                      log.status === st
                                        ? st === 'PRESENT'
                                          ? 'bg-emerald-600 text-white'
                                          : st === 'ABSENT'
                                          ? 'bg-red-600 text-white'
                                          : 'bg-slate-800 text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                  >
                                    {st === 'PRESENT' ? 'P' : st === 'ABSENT' ? 'A' : 'Off'}
                                  </button>
                                ))
                              ) : (
                                <span className="font-semibold text-slate-600">{log.status}</span>
                              )}
                              <button
                                type="button"
                                aria-label="Undo attendance log"
                                onClick={() => onDeleteAttendanceLog(log)}
                                className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive Bunk Simulator Panel */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-6">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">What-If Bunk Simulator</h2>
              <p className="text-xs text-slate-500">
                Preview attendance impact before skipping or attending upcoming sessions.
              </p>
            </div>

            {!simSubject ? (
              <p className="text-xs text-slate-500 py-4">
                Add a subject to run what-if attendance projections.
              </p>
            ) : (
              (() => {
                const projected = simulateAttendance(
                  simSubject.attendedClasses,
                  simSubject.totalClasses,
                  simExtraAttend,
                  simExtraMiss,
                  simSubject.targetPercentage
                );
                return (
                  <div className="space-y-4">
                    <label className="block space-y-1 text-xs font-medium text-slate-700">
                      <span>Subject</span>
                      <select
                        value={simSubject.id}
                        onChange={(e) => setSimSubjectId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} — {s.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs font-medium text-slate-700">
                        <span>Attend next</span>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={simExtraAttend}
                          onChange={(e) => setSimExtraAttend(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-medium text-slate-700">
                        <span>Bunk next</span>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={simExtraMiss}
                          onChange={(e) => setSimExtraMiss(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                        />
                      </label>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs font-medium text-slate-500">
                          Projected Attendance
                        </span>
                        <span
                          className={`text-2xl font-bold font-mono tabular-nums ${
                            projected.status === 'SAFE'
                              ? 'text-emerald-600'
                              : projected.status === 'BORDERLINE'
                              ? 'text-amber-600'
                              : 'text-red-600'
                          }`}
                        >
                          {projected.percent}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {simSubject.attendedClasses + simExtraAttend}/
                        {simSubject.totalClasses + simExtraAttend + simExtraMiss} classes ·{' '}
                        {projected.actionSummary}
                      </p>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TIMETABLE */}
      {activeSubTab === 'timetable' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {DAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`px-4 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    selectedDay === day
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setSlotDay(selectedDay);
                setShowSlotForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Class Slot</span>
            </button>
          </div>

          {showSlotForm && (
            <form
              onSubmit={handleCreateSlot}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Subject</span>
                  <select
                    value={slotSubjectId || subjects[0]?.id || ''}
                    onChange={(e) => setSlotSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Day</span>
                  <select
                    value={slotDay}
                    onChange={(e) => setSlotDay(e.target.value as DayOfWeek)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Type</span>
                  <select
                    value={slotType}
                    onChange={(e) => setSlotType(e.target.value as SlotType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="LECTURE">LECTURE</option>
                    <option value="LAB">LAB</option>
                    <option value="TUTORIAL">TUTORIAL</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Start Time (12h)</span>
                  <Time12hPicker value24={slotStart} onChange24={setSlotStart} />
                </div>
                <div className="space-y-1 text-xs font-medium text-slate-700">
                  <span>End Time (12h)</span>
                  <Time12hPicker value24={slotEnd} onChange24={setSlotEnd} />
                </div>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Room / Lab</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={slotRoom}
                    onChange={(e) => setSlotRoom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSlotForm(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Add to Timetable'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {daySlots.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No classes scheduled on {selectedDay}.
              </div>
            ) : (
              daySlots.map((slot) => {
                const isEditingSlot = editingSlotId === slot.id && editSlotDraft !== null;
                if (isEditingSlot && editSlotDraft) {
                  return (
                    <form
                      key={slot.id}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setFormError(null);
                        const chosen = subjects.find((s) => s.id === editSlotDraft.subjectId) ?? {
                          id: slot.subjectId,
                          name: slot.subjectName,
                          code: slot.subjectCode,
                        };
                        setSaving(true);
                        try {
                          await onUpdateTimetableSlot(slot.id, {
                            subjectId: chosen.id,
                            subjectName: chosen.name,
                            subjectCode: chosen.code,
                            dayOfWeek: editSlotDraft.dayOfWeek,
                            startTime: editSlotDraft.startTime,
                            endTime: editSlotDraft.endTime,
                            room: editSlotDraft.room,
                            slotType: editSlotDraft.slotType,
                          });
                          setSelectedDay(editSlotDraft.dayOfWeek);
                          setEditingSlotId(null);
                          setEditSlotDraft(null);
                        } catch (err) {
                          setFormError(err instanceof Error ? err.message : 'Unable to update slot.');
                        } finally {
                          setSaving(false);
                        }
                      }}
                      className="p-4 sm:p-5 bg-blue-50/30 space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Subject</span>
                          <select
                            value={editSlotDraft.subjectId}
                            onChange={(e) =>
                              setEditSlotDraft({ ...editSlotDraft, subjectId: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.code} — {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Day</span>
                          <select
                            value={editSlotDraft.dayOfWeek}
                            onChange={(e) =>
                              setEditSlotDraft({
                                ...editSlotDraft,
                                dayOfWeek: e.target.value as DayOfWeek,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            {DAYS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Type</span>
                          <select
                            value={editSlotDraft.slotType}
                            onChange={(e) =>
                              setEditSlotDraft({
                                ...editSlotDraft,
                                slotType: e.target.value as SlotType,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            <option value="LECTURE">LECTURE</option>
                            <option value="LAB">LAB</option>
                            <option value="TUTORIAL">TUTORIAL</option>
                          </select>
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Start Time (12h)</span>
                          <Time12hPicker
                            value24={editSlotDraft.startTime}
                            onChange24={(next) =>
                              setEditSlotDraft({ ...editSlotDraft, startTime: next })
                            }
                          />
                        </div>
                        <div className="space-y-1 text-xs font-medium text-slate-700">
                          <span>End Time (12h)</span>
                          <Time12hPicker
                            value24={editSlotDraft.endTime}
                            onChange24={(next) =>
                              setEditSlotDraft({ ...editSlotDraft, endTime: next })
                            }
                          />
                        </div>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Room / Lab</span>
                          <input
                            type="text"
                            maxLength={40}
                            value={editSlotDraft.room}
                            onChange={(e) =>
                              setEditSlotDraft({ ...editSlotDraft, room: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSlotId(null);
                            setEditSlotDraft(null);
                          }}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                        >
                          {saving ? 'Saving...' : 'Save Slot'}
                        </button>
                      </div>
                    </form>
                  );
                }
                return (
                  <div
                    key={slot.id}
                    className="p-4 sm:p-5 flex items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                        <span>
                          {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{slot.room || 'TBA'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans font-semibold text-blue-600">
                          {slot.slotType}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                        {slot.subjectCode} · {slot.subjectName}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label="Edit slot"
                        onClick={() => {
                          setEditingSlotId(slot.id);
                          setEditSlotDraft({
                            subjectId: slot.subjectId,
                            dayOfWeek: slot.dayOfWeek,
                            startTime: slot.startTime,
                            endTime: slot.endTime,
                            room: slot.room,
                            slotType: slot.slotType,
                          });
                        }}
                        className="p-2 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove slot"
                        onClick={() => onDeleteTimetableSlot(slot.id)}
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ASSIGNMENTS */}
      {activeSubTab === 'assignments' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setAsgFilter(status)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    asgFilter === status
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'IN_PROGRESS' ? 'In Progress' : status.charAt(0) + status.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4 text-blue-600" />
                <span>Add Files (PDF / DOC)</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                  className="sr-only"
                  onChange={(e) => {
                    handleQuickPickAssignmentFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setShowAsgForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Assignment</span>
              </button>
            </div>
          </div>

          {showAsgForm && (
            <form
              onSubmit={handleCreateAssignment}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Subject</span>
                  <select
                    value={asgSubjectId || subjects[0]?.id || ''}
                    onChange={(e) => setAsgSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Due Date</span>
                  <input
                    type="date"
                    required
                    value={asgDate}
                    onChange={(e) => setAsgDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Priority</span>
                  <select
                    value={asgPriority}
                    onChange={(e) => setAsgPriority(e.target.value as PriorityLevel)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Title</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  placeholder="Implement K-Means Clustering from Scratch"
                  value={asgTitle}
                  onChange={(e) => setAsgTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </label>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Notes / Requirements</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={asgDesc}
                  onChange={(e) => setAsgDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Attach Assignment File (PDF, DOC, DOCX, PPT, Image)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                    <span>{asgFile ? 'Change File' : 'Choose PDF / DOC'}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                      className="sr-only"
                      onChange={(e) => setAsgFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {asgFile && (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-medium truncate max-w-[220px]">{asgFile.name}</span>
                      <span className="text-blue-600 tabular-nums">({formatFileSize(asgFile.size)})</span>
                      <button
                        type="button"
                        aria-label="Remove selected file"
                        onClick={() => setAsgFile(null)}
                        className="text-blue-700 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAsgFile(null);
                    setShowAsgForm(false);
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Create Assignment'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
            {filteredAssignments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No assignments matching this filter.
              </div>
            ) : (
              filteredAssignments.map((asg) => {
                const daysLeft = daysUntilDate(asg.dueDate);
                const busyFile = fileBusyId === asg.id;
                const isEditingAsg = editingAsgId === asg.id && editAsgDraft !== null;
                if (isEditingAsg && editAsgDraft) {
                  return (
                    <form
                      key={asg.id}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setFormError(null);
                        const chosen = subjects.find((s) => s.id === editAsgDraft.subjectId) ?? {
                          id: asg.subjectId,
                          name: asg.subjectName,
                        };
                        setSaving(true);
                        try {
                          await onUpdateAssignment(asg.id, {
                            subjectId: chosen.id,
                            subjectName: chosen.name,
                            title: editAsgDraft.title,
                            description: editAsgDraft.description,
                            dueDate: editAsgDraft.dueDate,
                            priority: editAsgDraft.priority,
                            status: editAsgDraft.status,
                            file: editAsgDraft.file,
                            removeAttachment: editAsgDraft.removeAttachment,
                          });
                          setEditingAsgId(null);
                          setEditAsgDraft(null);
                        } catch (err) {
                          setFormError(
                            err instanceof Error ? err.message : 'Unable to update assignment.'
                          );
                        } finally {
                          setSaving(false);
                        }
                      }}
                      className="p-4 sm:p-5 bg-blue-50/30 space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Subject</span>
                          <select
                            value={editAsgDraft.subjectId}
                            onChange={(e) =>
                              setEditAsgDraft({ ...editAsgDraft, subjectId: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.code} — {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Due Date</span>
                          <input
                            type="date"
                            required
                            value={editAsgDraft.dueDate}
                            onChange={(e) =>
                              setEditAsgDraft({ ...editAsgDraft, dueDate: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Priority</span>
                          <select
                            value={editAsgDraft.priority}
                            onChange={(e) =>
                              setEditAsgDraft({
                                ...editAsgDraft,
                                priority: e.target.value as PriorityLevel,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            <option value="HIGH">HIGH</option>
                            <option value="MEDIUM">MEDIUM</option>
                            <option value="LOW">LOW</option>
                          </select>
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Status</span>
                          <select
                            value={editAsgDraft.status}
                            onChange={(e) =>
                              setEditAsgDraft({
                                ...editAsgDraft,
                                status: e.target.value as AssignmentStatus,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            <option value="PENDING">Pending</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="COMPLETED">Completed</option>
                          </select>
                        </label>
                      </div>
                      <label className="block space-y-1 text-xs font-medium text-slate-700">
                        <span>Title</span>
                        <input
                          type="text"
                          required
                          maxLength={160}
                          value={editAsgDraft.title}
                          onChange={(e) =>
                            setEditAsgDraft({ ...editAsgDraft, title: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-medium text-slate-700">
                        <span>Notes / Requirements</span>
                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={editAsgDraft.description}
                          onChange={(e) =>
                            setEditAsgDraft({ ...editAsgDraft, description: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-800 cursor-pointer">
                            <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                            <span>
                              {editAsgDraft.file
                                ? editAsgDraft.file.name
                                : asg.attachmentName && !editAsgDraft.removeAttachment
                                ? `Replace (${asg.attachmentName})`
                                : 'Attach PDF / DOC'}
                            </span>
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                              className="sr-only"
                              onChange={(e) =>
                                setEditAsgDraft({
                                  ...editAsgDraft,
                                  file: e.target.files?.[0] ?? null,
                                  removeAttachment: false,
                                })
                              }
                            />
                          </label>
                          {((asg.attachmentId && !editAsgDraft.removeAttachment) ||
                            editAsgDraft.file) && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditAsgDraft({
                                  ...editAsgDraft,
                                  file: null,
                                  removeAttachment: true,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                            >
                              Remove File
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAsgId(null);
                              setEditAsgDraft(null);
                            }}
                            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={saving}
                            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                          >
                            {saving ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </div>
                    </form>
                  );
                }
                return (
                  <div
                    key={asg.id}
                    className="p-4 sm:p-5 flex flex-col gap-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">{asg.subjectName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Due {asg.dueDate} (
                            {daysLeft < 0
                              ? `${Math.abs(daysLeft)}d overdue`
                              : daysLeft === 0
                              ? 'Today'
                              : `${daysLeft}d left`}
                            )
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              asg.priority === 'HIGH'
                                ? 'text-red-600'
                                : asg.priority === 'MEDIUM'
                                ? 'text-amber-600'
                                : 'text-slate-600'
                            }`}
                          >
                            {asg.priority}
                          </span>
                        </div>
                        <p
                          className={`text-sm sm:text-base font-semibold ${
                            asg.status === 'COMPLETED'
                              ? 'line-through text-slate-400'
                              : 'text-slate-900'
                          }`}
                        >
                          {asg.title}
                        </p>
                        {asg.description && (
                          <p className="text-xs text-slate-600 max-w-2xl">{asg.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
                          <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                          <span>{busyFile ? 'Uploading...' : asg.attachmentId ? 'Replace File' : 'Add File'}</span>
                          <input
                            type="file"
                            disabled={busyFile}
                            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                            className="sr-only"
                            onChange={(e) => {
                              handleAttachExistingAssignment(asg.id, e.target.files?.[0] ?? null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <select
                          value={asg.status}
                          onChange={(e) =>
                            onUpdateAssignmentStatus(asg.id, e.target.value as AssignmentStatus)
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-800 cursor-pointer"
                        >
                          <option value="PENDING">Pending</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                        <button
                          type="button"
                          aria-label="Edit assignment"
                          onClick={() => {
                            setEditingAsgId(asg.id);
                            setEditAsgDraft({
                              subjectId: asg.subjectId,
                              title: asg.title,
                              description: asg.description,
                              dueDate: asg.dueDate,
                              priority: asg.priority,
                              status: asg.status,
                              file: null,
                              removeAttachment: false,
                            });
                          }}
                          className="p-2 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete assignment"
                          onClick={() => onDeleteAssignment(asg.id)}
                          className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {asg.attachmentId && asg.attachmentName && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                          <span className="font-semibold text-slate-900 truncate">
                            {asg.attachmentName}
                          </span>
                          <span className="text-slate-500 tabular-nums shrink-0">
                            {formatFileSize(asg.attachmentSize)} ·{' '}
                            {asg.attachmentStorage === 'SYNCED' ? 'Cloud Synced' : 'This Device'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyFile}
                            onClick={() =>
                              handleOpenOrDownloadAttachment(
                                asg.id,
                                asg.attachmentId!,
                                asg.attachmentName!,
                                asg.attachmentMimeType,
                                asg.attachmentStorage,
                                false
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyFile}
                            onClick={() =>
                              handleOpenOrDownloadAttachment(
                                asg.id,
                                asg.attachmentId!,
                                asg.attachmentName!,
                                asg.attachmentMimeType,
                                asg.attachmentStorage,
                                true
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-semibold cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: EXAMS */}
      {activeSubTab === 'exams' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Exam Reminders &amp; Preparation
            </h2>
            <button
              type="button"
              onClick={() => setShowExamForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Exam</span>
            </button>
          </div>

          {showExamForm && (
            <form
              onSubmit={handleCreateExam}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Subject</span>
                  <select
                    value={exSubjectId || subjects[0]?.id || ''}
                    onChange={(e) => setExSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Exam Type</span>
                  <select
                    value={exType}
                    onChange={(e) => setExType(e.target.value as ExamType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="MID_SEM">MID_SEM</option>
                    <option value="END_SEM">END_SEM</option>
                    <option value="PRACTICAL">PRACTICAL</option>
                    <option value="QUIZ">QUIZ</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Exam Date</span>
                  <input
                    type="date"
                    required
                    value={exDate}
                    onChange={(e) => setExDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Title</span>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    placeholder="End-Semester Theory Exam"
                    value={exTitle}
                    onChange={(e) => setExTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Time</span>
                  <input
                    type="text"
                    maxLength={20}
                    value={exTime}
                    onChange={(e) => setExTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Venue</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={exVenue}
                    onChange={(e) => setExVenue(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Syllabus Topics</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Units 1–3: Gradient Descent, Regularization, Decision Trees..."
                  value={exSyllabus}
                  onChange={(e) => setExSyllabus(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowExamForm(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Exam'}
                </button>
              </div>
            </form>
          )}

          {exams.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No exams scheduled yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {exams.map((ex) => {
                const daysLeft = daysUntilDate(ex.examDate);
                const plan = studyPlans[ex.id];
                const isEditingExam = editingExamId === ex.id && editExamDraft !== null;
                if (isEditingExam && editExamDraft) {
                  return (
                    <form
                      key={ex.id}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setFormError(null);
                        const chosen = subjects.find((s) => s.id === editExamDraft.subjectId) ?? {
                          id: ex.subjectId,
                          name: ex.subjectName,
                        };
                        setSaving(true);
                        try {
                          await onUpdateExam(ex.id, {
                            subjectId: chosen.id,
                            subjectName: chosen.name,
                            title: editExamDraft.title,
                            examType: editExamDraft.examType,
                            examDate: editExamDraft.examDate,
                            examTime: formatTime12h(editExamDraft.examTime),
                            venue: editExamDraft.venue,
                            syllabus: editExamDraft.syllabus,
                            preparedPercent: editExamDraft.preparedPercent,
                          });
                          setEditingExamId(null);
                          setEditExamDraft(null);
                        } catch (err) {
                          setFormError(err instanceof Error ? err.message : 'Unable to update exam.');
                        } finally {
                          setSaving(false);
                        }
                      }}
                      className="bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-blue-700">Editing Exam</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExamId(null);
                            setEditExamDraft(null);
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Subject</span>
                          <select
                            value={editExamDraft.subjectId}
                            onChange={(e) =>
                              setEditExamDraft({ ...editExamDraft, subjectId: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.code} — {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Exam Type</span>
                          <select
                            value={editExamDraft.examType}
                            onChange={(e) =>
                              setEditExamDraft({
                                ...editExamDraft,
                                examType: e.target.value as ExamType,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            <option value="MID_SEM">MID_SEM</option>
                            <option value="END_SEM">END_SEM</option>
                            <option value="PRACTICAL">PRACTICAL</option>
                            <option value="QUIZ">QUIZ</option>
                          </select>
                        </label>
                      </div>
                      <label className="block space-y-1 text-xs font-medium text-slate-700">
                        <span>Title</span>
                        <input
                          type="text"
                          required
                          maxLength={160}
                          value={editExamDraft.title}
                          onChange={(e) =>
                            setEditExamDraft({ ...editExamDraft, title: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Date</span>
                          <input
                            type="date"
                            required
                            value={editExamDraft.examDate}
                            onChange={(e) =>
                              setEditExamDraft({ ...editExamDraft, examDate: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                          />
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Time</span>
                          <input
                            type="text"
                            maxLength={20}
                            value={editExamDraft.examTime}
                            onChange={(e) =>
                              setEditExamDraft({ ...editExamDraft, examTime: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                          />
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Venue</span>
                          <input
                            type="text"
                            maxLength={60}
                            value={editExamDraft.venue}
                            onChange={(e) =>
                              setEditExamDraft({ ...editExamDraft, venue: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                          />
                        </label>
                      </div>
                      <label className="block space-y-1 text-xs font-medium text-slate-700">
                        <span>Syllabus Topics</span>
                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={editExamDraft.syllabus}
                          onChange={(e) =>
                            setEditExamDraft({ ...editExamDraft, syllabus: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </label>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExamId(null);
                            setEditExamDraft(null);
                          }}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                        >
                          {saving ? 'Saving...' : 'Save Exam'}
                        </button>
                      </div>
                    </form>
                  );
                }
                return (
                  <div
                    key={ex.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs text-slate-500">
                          {ex.subjectName} · {ex.examType.replace('_', ' ')}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900">{ex.title}</h3>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {ex.examDate} · {ex.examTime ? formatTime12h(ex.examTime) : 'TBA'} · {ex.venue || 'TBA'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-bold text-blue-600 tabular-nums mr-1">
                          {daysLeft < 0
                            ? 'Past'
                            : daysLeft === 0
                            ? 'Today'
                            : `${daysLeft}d left`}
                        </span>
                        <button
                          type="button"
                          aria-label="Edit exam"
                          onClick={() => {
                            setEditingExamId(ex.id);
                            setEditExamDraft({
                              subjectId: ex.subjectId,
                              title: ex.title,
                              examType: ex.examType,
                              examDate: ex.examDate,
                              examTime: ex.examTime,
                              venue: ex.venue,
                              syllabus: ex.syllabus,
                              preparedPercent: ex.preparedPercent,
                            });
                          }}
                          className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete exam"
                          onClick={() => onDeleteExam(ex.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {ex.syllabus && (
                      <p className="text-xs text-slate-600 leading-relaxed">{ex.syllabus}</p>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">Syllabus Readiness</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {ex.preparedPercent}%
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {[0, 25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => onUpdateExamPrepared(ex.id, pct)}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                              ex.preparedPercent === pct
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={planLoadingId === ex.id}
                        onClick={() => handleGenerateStudyPlan(ex)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {planLoadingId === ex.id ? 'Planning...' : 'AI Study Plan'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAskTutor(
                            `Quiz me with 4 exam-level questions on ${ex.subjectName}: ${ex.syllabus || ex.title}`,
                            ex.subjectName
                          )
                        }
                        className="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                      >
                        Practice Quiz
                      </button>
                    </div>

                    {plan && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                        {plan.focusStrategy && (
                          <p className="text-xs font-medium text-slate-800">{plan.focusStrategy}</p>
                        )}
                        <div className="space-y-2">
                          {plan.blocks?.map((b, idx) => (
                            <div key={idx} className="text-xs text-slate-600">
                              <span className="font-semibold text-slate-900">
                                {b.dayRange} · {b.title}:
                              </span>{' '}
                              {b.actionItem}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: NOTES & STUDY MATERIALS */}
      {activeSubTab === 'notes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <select
              value={noteSubjectFilter}
              onChange={(e) => setNoteSubjectFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4 text-blue-600" />
                <span>{saving ? 'Uploading...' : 'Add Files (PDF / DOC)'}</span>
                <input
                  type="file"
                  multiple
                  disabled={saving}
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                  className="sr-only"
                  onChange={(e) => {
                    handleQuickAddNoteFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setShowNoteForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Note / Material</span>
              </button>
            </div>
          </div>

          {fileNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3">
              <span>{fileNotice}</span>
              <button
                type="button"
                onClick={() => setFileNotice(null)}
                className="p-1 text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showNoteForm && (
            <form
              onSubmit={handleCreateNote}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Subject</span>
                  <select
                    value={noteSubjectId || subjects[0]?.id || ''}
                    onChange={(e) => setNoteSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Material Type</span>
                  <select
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value as MaterialType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="NOTE">NOTE</option>
                    <option value="SLIDES">SLIDES</option>
                    <option value="PAPER">PAPER</option>
                    <option value="LINK">LINK</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Title</span>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    placeholder="Gradient Descent Variants Cheatsheet"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-medium text-slate-700">
                <span>Key Notes</span>
                <textarea
                  rows={3}
                  maxLength={8000}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write concise equations, code notes, or summary points..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs font-medium text-slate-700">
                  <span>Reference Link (optional, https://)</span>
                  <input
                    type="url"
                    maxLength={500}
                    placeholder="https://arxiv.org/abs/..."
                    value={noteUrl}
                    onChange={(e) => setNoteUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </label>

                <div className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700">
                    Attach PDF / DOC / Slides (optional)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                      <span>{noteFile ? 'Change File' : 'Choose File'}</span>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                        className="sr-only"
                        onChange={(e) => setNoteFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    {noteFile && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                        <span className="truncate max-w-[160px] font-medium">{noteFile.name}</span>
                        <span className="text-blue-600 tabular-nums">({formatFileSize(noteFile.size)})</span>
                        <button
                          type="button"
                          onClick={() => setNoteFile(null)}
                          className="text-blue-700 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNoteFile(null);
                    setShowNoteForm(false);
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Material'}
                </button>
              </div>
            </form>
          )}

          {filteredNotes.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No study notes or materials saved yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredNotes.map((item) => {
                const busyFile = fileBusyId === item.id;
                const isEditingNote = editingNoteId === item.id && editNoteDraft !== null;
                if (isEditingNote && editNoteDraft) {
                  return (
                    <form
                      key={item.id}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setFormError(null);
                        if (!isValidHttpUrl(editNoteDraft.resourceUrl)) {
                          setFormError('Resource link must start with http:// or https://');
                          return;
                        }
                        const chosen = subjects.find((s) => s.id === editNoteDraft.subjectId) ?? {
                          id: item.subjectId,
                          name: item.subjectName,
                        };
                        setSaving(true);
                        try {
                          await onUpdateNote(item.id, {
                            subjectId: chosen.id,
                            subjectName: chosen.name,
                            title: editNoteDraft.title,
                            content: editNoteDraft.content,
                            resourceUrl: editNoteDraft.resourceUrl,
                            materialType: editNoteDraft.materialType,
                            file: editNoteDraft.file,
                            removeAttachment: editNoteDraft.removeAttachment,
                          });
                          setEditingNoteId(null);
                          setEditNoteDraft(null);
                        } catch (err) {
                          setFormError(
                            err instanceof Error ? err.message : 'Unable to update note.'
                          );
                        } finally {
                          setSaving(false);
                        }
                      }}
                      className="bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-blue-700">Editing Note</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(null);
                            setEditNoteDraft(null);
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Subject</span>
                          <select
                            value={editNoteDraft.subjectId}
                            onChange={(e) =>
                              setEditNoteDraft({ ...editNoteDraft, subjectId: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.code} — {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 text-xs font-medium text-slate-700">
                          <span>Material Type</span>
                          <select
                            value={editNoteDraft.materialType}
                            onChange={(e) =>
                              setEditNoteDraft({
                                ...editNoteDraft,
                                materialType: e.target.value as MaterialType,
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            <option value="NOTE">NOTE</option>
                            <option value="SLIDES">SLIDES</option>
                            <option value="PAPER">PAPER</option>
                            <option value="LINK">LINK</option>
                          </select>
                        </label>
                      </div>
                      <label className="block space-y-1 text-xs font-medium text-slate-700">
                        <span>Title</span>
                        <input
                          type="text"
                          required
                          maxLength={160}
                          value={editNoteDraft.title}
                          onChange={(e) =>
                            setEditNoteDraft({ ...editNoteDraft, title: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-medium text-slate-700">
                        <span>Key Notes</span>
                        <textarea
                          rows={3}
                          maxLength={8000}
                          value={editNoteDraft.content}
                          onChange={(e) =>
                            setEditNoteDraft({ ...editNoteDraft, content: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </label>
                      <label className="block space-y-1 text-xs font-medium text-slate-700">
                        <span>Reference Link (optional)</span>
                        <input
                          type="url"
                          maxLength={500}
                          value={editNoteDraft.resourceUrl}
                          onChange={(e) =>
                            setEditNoteDraft({ ...editNoteDraft, resourceUrl: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-800 cursor-pointer">
                            <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                            <span>
                              {editNoteDraft.file
                                ? editNoteDraft.file.name
                                : item.attachmentName && !editNoteDraft.removeAttachment
                                ? `Replace (${item.attachmentName})`
                                : 'Attach PDF / DOC'}
                            </span>
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                              className="sr-only"
                              onChange={(e) =>
                                setEditNoteDraft({
                                  ...editNoteDraft,
                                  file: e.target.files?.[0] ?? null,
                                  removeAttachment: false,
                                })
                              }
                            />
                          </label>
                          {((item.attachmentId && !editNoteDraft.removeAttachment) ||
                            editNoteDraft.file) && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditNoteDraft({
                                  ...editNoteDraft,
                                  file: null,
                                  removeAttachment: true,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                            >
                              Remove File
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(null);
                              setEditNoteDraft(null);
                            }}
                            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={saving}
                            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                          >
                            {saving ? 'Saving...' : 'Save Material'}
                          </button>
                        </div>
                      </div>
                    </form>
                  );
                }
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs text-slate-500">
                          {item.subjectName} · {item.materialType}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Edit note"
                            onClick={() => {
                              setEditingNoteId(item.id);
                              setEditNoteDraft({
                                subjectId: item.subjectId,
                                materialType: item.materialType,
                                title: item.title,
                                content: item.content,
                                resourceUrl: item.resourceUrl,
                                file: null,
                                removeAttachment: false,
                              });
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete note"
                            onClick={() => onDeleteNote(item.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                      {item.content && (
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                          {item.content}
                        </p>
                      )}

                      {item.attachmentId && item.attachmentName && (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                            <span className="font-semibold text-slate-900 truncate">
                              {item.attachmentName}
                            </span>
                            <span className="text-slate-500 tabular-nums shrink-0">
                              {formatFileSize(item.attachmentSize)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyFile}
                              onClick={() =>
                                handleOpenOrDownloadAttachment(
                                  item.id,
                                  item.attachmentId!,
                                  item.attachmentName!,
                                  item.attachmentMimeType,
                                  item.attachmentStorage,
                                  false
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 font-semibold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Open</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyFile}
                              onClick={() =>
                                handleOpenOrDownloadAttachment(
                                  item.id,
                                  item.attachmentId!,
                                  item.attachmentName!,
                                  item.attachmentMimeType,
                                  item.attachmentStorage,
                                  true
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onAskTutor(
                            `Explain and expand on these study notes titled "${item.title}":\n${item.content}`,
                            item.subjectName
                          )
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Ask AI Tutor</span>
                      </button>

                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-blue-600 cursor-pointer">
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>{busyFile ? 'Uploading...' : item.attachmentId ? 'Replace File' : 'Add File'}</span>
                          <input
                            type="file"
                            disabled={busyFile}
                            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp"
                            className="sr-only"
                            onChange={(e) => {
                              handleAttachExistingNote(item.id, e.target.files?.[0] ?? null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {item.resourceUrl && isValidHttpUrl(item.resourceUrl) && (
                          <a
                            href={item.resourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900"
                          >
                            <span>Open Resource</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* In-App File Preview Modal (PDF / Image / Text) */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewFile.name}`}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {previewFile.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewFile.url}
                  download={previewFile.name}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 flex-1 overflow-auto flex items-center justify-center">
              {previewFile.mimeType.startsWith('image/') ? (
                <img
                  src={previewFile.url}
                  alt={previewFile.name}
                  className="max-h-[74vh] max-w-full rounded-xl object-contain"
                />
              ) : (
                <iframe
                  title={previewFile.name}
                  src={previewFile.url}
                  className="w-full h-[74vh] rounded-xl border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

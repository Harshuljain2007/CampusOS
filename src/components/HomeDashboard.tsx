import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  daysUntilDate,
  formatTime12h,
  getAttendancePercent,
  getBunkSummary,
  parse24hToParts,
  partsTo24h,
} from '../lib/bunkCalculator';
import {
  Assignment,
  AttendanceLog,
  AttendanceLogStatus,
  CollegeSubTab,
  DayOfWeek,
  DEFAULT_CLASSES_START_DATE,
  Exam,
  Holiday,
  NavSection,
  SHARED_PRESET_CONFIG,
  SharedPresetInfo,
  SlotType,
  StudentNotification,
  StudentProfile,
  Subject,
  TimetableSlot,
} from '../types/campus';

interface HomeDashboardProps {
  profile: StudentProfile | null;
  subjects: Subject[];
  timetable: TimetableSlot[];
  assignments: Assignment[];
  exams: Exam[];
  notifications: StudentNotification[];
  attendanceLogs: AttendanceLog[];
  holidays: Holiday[];
  seeding: boolean;
  isPresetRecipient: boolean;
  sharedPresetInfo: SharedPresetInfo | null;
  presetBusy: boolean;
  onApplySharedDefault: () => Promise<{ applied: boolean; addedSubjects: number; addedSlots: number }>;
  onLoadStarter: () => Promise<void>;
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
  onToggleAssignmentDone: (assignmentId: string, done: boolean) => Promise<void>;
  onNavigate: (section: NavSection, subTab?: CollegeSubTab) => void;
  onAskTutor: (prompt: string, subjectContext: string) => void;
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

const DAYS_ORDER: DayOfWeek[] = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

const DAY_LABELS: Record<DayOfWeek, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
};

function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function HomeDashboard({
  profile,
  subjects,
  timetable,
  assignments,
  exams,
  notifications,
  attendanceLogs,
  holidays,
  seeding,
  isPresetRecipient,
  sharedPresetInfo,
  presetBusy,
  onApplySharedDefault,
  onLoadStarter,
  onLogDailyAttendance,
  onDeleteAttendanceLog,
  onMarkHoliday,
  onUpdateHolidayReason,
  onRemoveHoliday,
  onUpdateTimetableSlot,
  onToggleAssignmentDone,
  onNavigate,
  onAskTutor,
}: HomeDashboardProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [holidayBusy, setHolidayBusy] = useState(false);
  const [editingTodayHoliday, setEditingTodayHoliday] = useState(false);
  const [todayHolidayReasonDraft, setTodayHolidayReasonDraft] = useState('');
  const [extraSubjectId, setExtraSubjectId] = useState('');
  const [showExtraLecture, setShowExtraLecture] = useState(false);
  const [editingHomeSlotId, setEditingHomeSlotId] = useState<string | null>(null);
  const [homeSlotDraft, setHomeSlotDraft] = useState<{
    subjectId: string;
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    room: string;
    slotType: SlotType;
  } | null>(null);
  const [savingHomeSlot, setSavingHomeSlot] = useState(false);
  const todayIso = useMemo(() => getLocalIsoDate(), []);

  const todayDayIdx = useMemo(() => new Date().getDay(), []);
  const todayCode: DayOfWeek | null = JS_DAY_TO_CODE[todayDayIdx] ?? null;
  const isTodayWeekend = todayCode === null;
  const [timetableTab, setTimetableTab] = useState<'ALL' | DayOfWeek>(() => todayCode ?? 'MON');

  const todayHoliday = useMemo(
    () => holidays.find((h) => h.date === todayIso) ?? null,
    [holidays, todayIso]
  );

  const overallStats = useMemo(() => {
    const attended = subjects.reduce((sum, s) => sum + s.attendedClasses, 0);
    const total = subjects.reduce((sum, s) => sum + s.totalClasses, 0);
    const percent = getAttendancePercent(attended, total);
    const target = profile?.targetAttendance ?? 75;
    const belowTarget = subjects.filter(
      (s) => s.totalClasses > 0 && getAttendancePercent(s.attendedClasses, s.totalClasses) < s.targetPercentage
    ).length;

    return { attended, total, percent, target, belowTarget };
  }, [subjects, profile]);

  const todaysClasses = useMemo(
    () => (todayCode ? timetable.filter((slot) => slot.dayOfWeek === todayCode) : []),
    [timetable, todayCode]
  );

  const extraLogsToday = useMemo(
    () =>
      attendanceLogs.filter(
        (l) => l.date === todayIso && !todaysClasses.some((s) => s.id === l.slotKey)
      ),
    [attendanceLogs, todayIso, todaysClasses]
  );

  const pendingAssignments = useMemo(
    () => assignments.filter((a) => a.status !== 'COMPLETED'),
    [assignments]
  );

  const upcomingExams = useMemo(
    () =>
      [...exams]
        .filter((e) => daysUntilDate(e.examDate) >= -1)
        .sort((a, b) => a.examDate.localeCompare(b.examDate)),
    [exams]
  );

  const nextExam = upcomingExams[0] ?? null;
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const handleDailyMark = async (
    subjectId: string,
    slotKey: string,
    status: AttendanceLogStatus
  ) => {
    const sub = subjects.find((s) => s.id === subjectId);
    if (!sub) return;
    setBusyId(`${subjectId}_${slotKey}`);
    try {
      await onLogDailyAttendance(sub, todayIso, slotKey, status);
    } finally {
      setBusyId(null);
    }
  };

  const handleAddExtraLecture = async (status: AttendanceLogStatus) => {
    const targetSub = subjects.find((s) => s.id === (extraSubjectId || subjects[0]?.id));
    if (!targetSub) return;
    const slotKey = `lec_${Date.now().toString(36)}`;
    setBusyId(`extra_${targetSub.id}`);
    try {
      await onLogDailyAttendance(targetSub, todayIso, slotKey, status);
      setShowExtraLecture(false);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkTodayHoliday = async () => {
    setHolidayBusy(true);
    try {
      await onMarkHoliday(todayIso, 'College Holiday / Chutti');
    } finally {
      setHolidayBusy(false);
    }
  };

  const handleRemoveTodayHoliday = async () => {
    setHolidayBusy(true);
    try {
      await onRemoveHoliday(todayIso);
    } finally {
      setHolidayBusy(false);
    }
  };

  const firstName = profile?.displayName?.split(' ')[0] || 'Student';
  const classesStartDate = profile?.classesStartDate || DEFAULT_CLASSES_START_DATE;
  const isBeforeClassesStart = todayIso < classesStartDate;
  const formattedStartDate = new Date(`${classesStartDate}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const daysToStart = Math.max(0, daysUntilDate(classesStartDate));
  const todayDisplayName =
    todayCode !== null
      ? DAY_LABELS[todayCode]
      : todayDayIdx === 6
      ? 'Saturday'
      : 'Sunday';

  return (
    <div className="space-y-8">
      {/* Header Greeting & Quick Action */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-blue-600">
            {profile?.branch || 'B.Tech AI & Data Science'} · Semester {profile?.semester ?? 5}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-500">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}{' '}
            · {unreadNotifs} unread {unreadNotifs === 1 ? 'alert' : 'alerts'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!profile?.seededDemo && subjects.length === 0 && (
            <button
              type="button"
              onClick={onLoadStarter}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>{seeding ? 'Loading Semester...' : 'Load AI & DS Starter'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('tutor')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open AI Tutor</span>
          </button>
        </div>
      </div>

      {/* Onboarding Banner if empty */}
      {subjects.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="text-lg font-semibold text-slate-900">
              {isPresetRecipient && sharedPresetInfo
                ? `Load shared courses & timetable (${sharedPresetInfo.subjectCount} courses)`
                : 'Set up your B.Tech AI & Data Science semester'}
            </h2>
            <p className="text-sm text-slate-600">
              {isPresetRecipient && sharedPresetInfo
                ? `${SHARED_PRESET_CONFIG.PUBLISHER_EMAIL} shared ${sharedPresetInfo.subjectCount} courses and ${sharedPresetInfo.slotCount} Mon–Fri classes as your default schedule.`
                : 'Load our pre-built Semester 5 workspace (Machine Learning, Deep Learning, DSA, DBMS, Probability, timetable, assignments, and AI roadmap) or add your own subjects manually.'}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {isPresetRecipient && sharedPresetInfo ? (
              <button
                type="button"
                onClick={onApplySharedDefault}
                disabled={presetBusy}
                className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {presetBusy ? 'Syncing...' : 'Apply Shared Default'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onLoadStarter}
                disabled={seeding}
                className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {seeding ? 'Initializing...' : 'Load Starter Pack'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('college', 'subjects')}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Add Subject
            </button>
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="text-xs font-medium text-slate-500">Overall Attendance</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums font-display">
              {overallStats.percent}%
            </span>
            <span
              className={`text-xs font-semibold ${
                overallStats.percent >= overallStats.target ? 'text-emerald-600' : 'text-red-600'
              }`}
            >
              {overallStats.percent >= overallStats.target ? 'On Track' : 'Shortage'}
            </span>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {overallStats.attended} / {overallStats.total} classes · Target {overallStats.target}%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="text-xs font-medium text-slate-500">Subjects Below Target</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums font-display">
              {overallStats.belowTarget}
            </span>
            <span className="text-xs font-medium text-slate-500">
              of {subjects.length} courses
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('college', 'subjects')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open Bunk Calculator</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="text-xs font-medium text-slate-500">Pending Assignments</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums font-display">
              {pendingAssignments.length}
            </span>
            <span className="text-xs font-medium text-slate-500">
              active tasks
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('college', 'assignments')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Review Queue</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="text-xs font-medium text-slate-500">Next Exam</div>
          {nextExam ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums font-display">
                  {Math.max(0, daysUntilDate(nextExam.examDate))}d
                </span>
                <span className="text-xs font-semibold text-amber-600 truncate">
                  {nextExam.subjectName}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                {nextExam.examDate} · {nextExam.preparedPercent}% prepared
              </p>
            </>
          ) : (
            <>
              <div className="text-2xl sm:text-3xl font-bold text-slate-900 font-display">—</div>
              <button
                type="button"
                onClick={() => onNavigate('college', 'exams')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Add Exam Date</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Today's Schedule + Attendance Watch */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Classes (Per-Lecture Day-by-Day Attendance) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {todayDisplayName}&apos;s Classes ({todayIso})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isBeforeClassesStart
                    ? `Classes start from ${formattedStartDate} · Today is not counted in attendance`
                    : isTodayWeekend
                    ? 'Saturday & Sunday are off days — excluded from attendance'
                    : todayHoliday
                    ? `${todayHoliday.reason} — day excluded from attendance`
                    : 'Every individual lecture counts separately toward attendance'}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {!isBeforeClassesStart &&
                  !isTodayWeekend &&
                  (todayHoliday ? (
                    <button
                      type="button"
                      disabled={holidayBusy}
                      onClick={handleRemoveTodayHoliday}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <span>{holidayBusy ? 'Updating...' : 'Undo Holiday'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={holidayBusy}
                      onClick={handleMarkTodayHoliday}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <CalendarOff className="w-3.5 h-3.5" />
                      <span>{holidayBusy ? 'Saving...' : 'Mark Holiday (Chutti)'}</span>
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => onNavigate('college', 'subjects')}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer"
                >
                  Daily Register
                </button>
              </div>
            </div>

            {isBeforeClassesStart ? (
              <div className="py-8 text-center space-y-2.5 border-t border-slate-100">
                <Calendar className="w-7 h-7 text-blue-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">
                  Classes Start on {formattedStartDate}
                  {daysToStart === 1 ? ' (Tomorrow)' : daysToStart > 1 ? ` (in ${daysToStart} days)` : ''}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Today ({todayIso}) is before your semester start date, so no lectures or absences are counted yet. Attendance begins from {formattedStartDate}.
                </p>
                <div className="flex items-center justify-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('college', 'timetable')}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    Review Mon–Fri Timetable
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('profile')}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Change Start Date
                  </button>
                </div>
              </div>
            ) : isTodayWeekend ? (
              <div className="py-8 text-center space-y-2 border-t border-slate-100">
                <CalendarOff className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-800">
                  Weekend Off ({todayDisplayName})
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Saturday and Sunday are automatically excluded from college classes and attendance counts. Use the Daily Register to log or review Mon–Fri lectures.
                </p>
              </div>
            ) : todayHoliday ? (
              <div className="py-7 text-center space-y-2.5 border-t border-slate-100">
                <CalendarOff className="w-7 h-7 text-amber-500 mx-auto" />
                {editingTodayHoliday ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setHolidayBusy(true);
                      try {
                        await onUpdateHolidayReason(todayIso, todayHolidayReasonDraft);
                        setEditingTodayHoliday(false);
                      } finally {
                        setHolidayBusy(false);
                      }
                    }}
                    className="flex flex-col sm:flex-row items-center justify-center gap-2 max-w-md mx-auto pt-1"
                  >
                    <input
                      type="text"
                      maxLength={120}
                      value={todayHolidayReasonDraft}
                      onChange={(e) => setTodayHolidayReasonDraft(e.target.value)}
                      className="w-full sm:flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="submit"
                        disabled={holidayBusy}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTodayHoliday(false)}
                        className="px-2.5 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="inline-flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      Holiday Marked: {todayHoliday.reason}
                    </p>
                    <button
                      type="button"
                      aria-label="Edit holiday reason"
                      onClick={() => {
                        setTodayHolidayReasonDraft(todayHoliday.reason);
                        setEditingTodayHoliday(true);
                      }}
                      className="p-1 text-slate-400 hover:text-blue-600 rounded hover:bg-blue-50 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Today is excluded from attendance and does not count toward any subject&apos;s attended or total lectures.
                </p>
              </div>
            ) : (
              <>
                {todaysClasses.length === 0 && extraLogsToday.length === 0 ? (
                  <div className="py-6 text-center space-y-2 border-t border-slate-100">
                    <Calendar className="w-7 h-7 text-slate-300 mx-auto" />
                    <p className="text-sm font-medium text-slate-700">
                      No timetable slots for {todayDisplayName}
                    </p>
                    <div className="flex items-center justify-center gap-4">
                      {subjects.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowExtraLecture(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Log Individual Lecture</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('college', 'timetable')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Set Mon–Fri Timetable</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {todaysClasses.map((slot) => {
                      const sub = subjects.find((s) => s.id === slot.subjectId);
                      const isBusy = busyId === `${slot.subjectId}_${slot.id}`;
                      const existingLog = attendanceLogs.find(
                        (l) =>
                          l.date === todayIso &&
                          l.subjectId === slot.subjectId &&
                          l.slotKey === slot.id
                      );
                      return (
                        <div
                          key={slot.id}
                          className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                              <span>
                                {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{slot.room || 'TBA'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans font-medium text-slate-700">
                                {slot.slotType}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {slot.subjectCode} · {slot.subjectName}
                            </p>
                          </div>

                          {sub && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDailyMark(sub.id, slot.id, 'PRESENT')}
                                className={`inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                  existingLog?.status === 'PRESENT'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Present</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDailyMark(sub.id, slot.id, 'ABSENT')}
                                className={`inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                  existingLog?.status === 'ABSENT'
                                    ? 'bg-red-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Absent</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDailyMark(sub.id, slot.id, 'CANCELLED')}
                                className={`px-2.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                  existingLog?.status === 'CANCELLED'
                                    ? 'bg-slate-800 text-white'
                                    : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                                }`}
                              >
                                No Class
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {extraLogsToday.map((log, idx) => {
                      const sub = subjects.find((s) => s.id === log.subjectId);
                      const isBusy = busyId === `${log.subjectId}_${log.slotKey}`;
                      return (
                        <div
                          key={log.id}
                          className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="text-xs text-blue-600 font-medium">
                              Logged Lecture #{idx + 1}
                            </div>
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {log.subjectCode} · {log.subjectName}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {sub && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDailyMark(sub.id, log.slotKey, 'PRESENT')}
                                  className={`px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    log.status === 'PRESENT'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  }`}
                                >
                                  Present
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDailyMark(sub.id, log.slotKey, 'ABSENT')}
                                  className={`px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    log.status === 'ABSENT'
                                      ? 'bg-red-600 text-white'
                                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  Absent
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              aria-label="Remove logged lecture"
                              onClick={() => onDeleteAttendanceLog(log)}
                              className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {subjects.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    {!showExtraLecture ? (
                      <button
                        type="button"
                        onClick={() => setShowExtraLecture(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Log Extra / Individual Lecture</span>
                      </button>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <select
                          value={extraSubjectId || subjects[0]?.id || ''}
                          onChange={(e) => setExtraSubjectId(e.target.value)}
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleAddExtraLecture('PRESENT')}
                            className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                          >
                            + Present
                          </button>
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => handleAddExtraLecture('ABSENT')}
                            className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                          >
                            + Absent
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowExtraLecture(false)}
                            className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Weekly Timetable (Mon–Fri) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Weekly Timetable (Mon–Fri)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Full class schedule at a glance in 12-hour format
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('college', 'timetable')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                Edit Timetable
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
              {DAYS_ORDER.map((day) => {
                const count = timetable.filter((t) => t.dayOfWeek === day).length;
                const active = timetableTab === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setTimetableTab(day)}
                    className={`flex-1 min-w-[54px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {day}
                    {day === todayCode ? ' · Today' : count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setTimetableTab('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  timetableTab === 'ALL'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Week
              </button>
            </div>

            {editingHomeSlotId && homeSlotDraft && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const chosen = subjects.find((s) => s.id === homeSlotDraft.subjectId);
                  if (!chosen) return;
                  setSavingHomeSlot(true);
                  try {
                    await onUpdateTimetableSlot(editingHomeSlotId, {
                      subjectId: chosen.id,
                      subjectName: chosen.name,
                      subjectCode: chosen.code,
                      dayOfWeek: homeSlotDraft.dayOfWeek,
                      startTime: homeSlotDraft.startTime,
                      endTime: homeSlotDraft.endTime,
                      room: homeSlotDraft.room,
                      slotType: homeSlotDraft.slotType,
                    });
                    setEditingHomeSlotId(null);
                    setHomeSlotDraft(null);
                  } finally {
                    setSavingHomeSlot(false);
                  }
                }}
                className="p-4 rounded-xl bg-blue-50/40 border border-blue-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-blue-700">Edit Class Slot</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHomeSlotId(null);
                      setHomeSlotDraft(null);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={homeSlotDraft.subjectId}
                    onChange={(e) =>
                      setHomeSlotDraft({ ...homeSlotDraft, subjectId: e.target.value })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={homeSlotDraft.dayOfWeek}
                    onChange={(e) =>
                      setHomeSlotDraft({
                        ...homeSlotDraft,
                        dayOfWeek: e.target.value as DayOfWeek,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                  >
                    {DAYS_ORDER.map((d) => (
                      <option key={d} value={d}>
                        {DAY_LABELS[d]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={homeSlotDraft.slotType}
                    onChange={(e) =>
                      setHomeSlotDraft({
                        ...homeSlotDraft,
                        slotType: e.target.value as SlotType,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                  >
                    <option value="LECTURE">LECTURE</option>
                    <option value="LAB">LAB</option>
                    <option value="TUTORIAL">TUTORIAL</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['startTime', 'endTime'] as const).map((field) => {
                    const parts = parse24hToParts(homeSlotDraft[field]);
                    return (
                      <div key={field} className="grid grid-cols-3 gap-1">
                        <select
                          aria-label={field === 'startTime' ? 'Start hour' : 'End hour'}
                          value={parts.hour12}
                          onChange={(e) =>
                            setHomeSlotDraft({
                              ...homeSlotDraft,
                              [field]: partsTo24h(Number(e.target.value), parts.minute, parts.period),
                            })
                          }
                          className="px-1.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={field === 'startTime' ? 'Start minute' : 'End minute'}
                          value={parts.minute}
                          onChange={(e) =>
                            setHomeSlotDraft({
                              ...homeSlotDraft,
                              [field]: partsTo24h(parts.hour12, e.target.value, parts.period),
                            })
                          }
                          className="px-1.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                        >
                          {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(
                            (m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            )
                          )}
                          {!['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].includes(
                            parts.minute
                          ) && <option value={parts.minute}>{parts.minute}</option>}
                        </select>
                        <select
                          aria-label={field === 'startTime' ? 'Start AM PM' : 'End AM PM'}
                          value={parts.period}
                          onChange={(e) =>
                            setHomeSlotDraft({
                              ...homeSlotDraft,
                              [field]: partsTo24h(
                                parts.hour12,
                                parts.minute,
                                e.target.value as 'AM' | 'PM'
                              ),
                            })
                          }
                          className="px-1.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                        >
                          <option value="AM">AM</option>
                          <option value="PM">PM</option>
                        </select>
                      </div>
                    );
                  })}
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Room / Lab"
                    value={homeSlotDraft.room}
                    onChange={(e) => setHomeSlotDraft({ ...homeSlotDraft, room: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHomeSlotId(null);
                      setHomeSlotDraft(null);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingHomeSlot}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    {savingHomeSlot ? 'Saving...' : 'Save Slot'}
                  </button>
                </div>
              </form>
            )}

            {timetable.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <Calendar className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">No timetable classes added yet</p>
                <button
                  type="button"
                  onClick={() => onNavigate('college', 'timetable')}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  Add Mon–Fri Schedule
                </button>
              </div>
            ) : timetableTab === 'ALL' ? (
              <div className="space-y-4">
                {DAYS_ORDER.map((day) => {
                  const slots = timetable.filter((s) => s.dayOfWeek === day);
                  if (slots.length === 0) return null;
                  return (
                    <div key={day} className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-500 flex items-center gap-2">
                        <span>{DAY_LABELS[day]}</span>
                        {day === todayCode && (
                          <span className="text-blue-600">· Today</span>
                        )}
                      </div>
                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl px-3.5">
                        {slots.map((slot) => (
                          <div
                            key={slot.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {slot.subjectCode} · {slot.subjectName}
                              </p>
                              <p className="text-slate-500 mt-0.5">
                                {slot.room || 'TBA'} · {slot.slotType}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono tabular-nums text-slate-700 font-medium">
                                {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Edit ${slot.subjectCode} class`}
                                onClick={() => {
                                  setEditingHomeSlotId(slot.id);
                                  setHomeSlotDraft({
                                    subjectId: slot.subjectId,
                                    dayOfWeek: slot.dayOfWeek,
                                    startTime: slot.startTime,
                                    endTime: slot.endTime,
                                    room: slot.room,
                                    slotType: slot.slotType,
                                  });
                                }}
                                className="p-1 text-slate-400 hover:text-blue-600 rounded hover:bg-blue-50 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              (() => {
                const slots = timetable.filter((s) => s.dayOfWeek === timetableTab);
                if (slots.length === 0) {
                  return (
                    <p className="text-xs text-slate-500 py-5 text-center">
                      No classes scheduled on {DAY_LABELS[timetableTab]}.
                    </p>
                  );
                }
                return (
                  <div className="divide-y divide-slate-100">
                    {slots.map((slot) => (
                      <div
                        key={slot.id}
                        className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {slot.subjectCode} · {slot.subjectName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {slot.room || 'TBA'} · {slot.slotType}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono font-semibold tabular-nums text-slate-700">
                            {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Edit ${slot.subjectCode} class`}
                            onClick={() => {
                              setEditingHomeSlotId(slot.id);
                              setHomeSlotDraft({
                                subjectId: slot.subjectId,
                                dayOfWeek: slot.dayOfWeek,
                                startTime: slot.startTime,
                                endTime: slot.endTime,
                                room: slot.room,
                                slotType: slot.slotType,
                              });
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()
            )}
          </section>

          {/* Subject Attendance Snapshot */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Attendance &amp; Bunk Status
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Live margin against subject attendance targets
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('college', 'subjects')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer"
              >
                Manage All
              </button>
            </div>

            {subjects.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Add subjects to track attendance and safe bunks.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {subjects.map((sub) => {
                  const summary = getBunkSummary(
                    sub.attendedClasses,
                    sub.totalClasses,
                    sub.targetPercentage
                  );
                  return (
                    <div key={sub.id} className="py-3.5 first:pt-1 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {sub.code} · {sub.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {summary.actionSummary}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-slate-900 tabular-nums font-mono">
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
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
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
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Deadlines, Exams & AI Study Nudge */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Assignments */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">
                Priority Deadlines
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('college', 'assignments')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer"
              >
                View All
              </button>
            </div>

            {pendingAssignments.length === 0 ? (
              <div className="py-6 text-center space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                <p className="text-sm font-medium text-slate-700">All assignments completed</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingAssignments.slice(0, 4).map((asg) => {
                  const daysLeft = daysUntilDate(asg.dueDate);
                  return (
                    <div key={asg.id} className="py-3 first:pt-1 last:pb-0 flex items-start gap-3">
                      <button
                        type="button"
                        aria-label={`Mark ${asg.title} complete`}
                        onClick={() => onToggleAssignmentDone(asg.id, true)}
                        className="mt-0.5 w-6 h-6 rounded-lg border border-slate-300 hover:border-blue-600 hover:bg-blue-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 text-transparent hover:text-blue-600" />
                      </button>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-semibold text-slate-900 leading-snug">
                          {asg.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{asg.subjectName}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-medium tabular-nums ${
                              daysLeft <= 2 ? 'text-red-600' : 'text-slate-600'
                            }`}
                          >
                            {daysLeft < 0
                              ? `${Math.abs(daysLeft)}d overdue`
                              : daysLeft === 0
                              ? 'Due today'
                              : `Due in ${daysLeft}d`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium">{asg.priority}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Upcoming Exams */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">Exam Reminders</h2>
              <button
                type="button"
                onClick={() => onNavigate('college', 'exams')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer"
              >
                Prep Tracker
              </button>
            </div>

            {upcomingExams.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">
                No upcoming exams logged yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingExams.slice(0, 3).map((ex) => {
                  const daysLeft = daysUntilDate(ex.examDate);
                  return (
                    <div key={ex.id} className="py-3 first:pt-1 last:pb-0 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {ex.subjectName} · {ex.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {ex.examDate} · {ex.examTime ? formatTime12h(ex.examTime) : 'TBA'} · {ex.venue || 'TBA'}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-blue-600 tabular-nums shrink-0">
                          {daysLeft <= 0 ? 'Today' : `${daysLeft}d left`}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-slate-900 rounded-full"
                            style={{ width: `${ex.preparedPercent}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-600">
                          {ex.preparedPercent}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Contextual AI Tutor Quick Prompt */}
          <section className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold">
              <Sparkles className="w-4 h-4" />
              <span>Gemini AI Study Assistant</span>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold">
                {nextExam
                  ? `Prepare for ${nextExam.subjectName}`
                  : 'Need a quick concept breakdown?'}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {nextExam
                  ? `Generate exam-ready revision notes or a 4-question practice quiz for ${nextExam.title}.`
                  : 'Ask your AI Tutor to explain algorithms, derive math proofs, or review Python/PyTorch code.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onAskTutor(
                    nextExam
                      ? `Create high-yield exam revision notes and 4 practice questions covering: ${nextExam.syllabus || nextExam.title}`
                      : 'Explain the Bias-Variance Tradeoff in Machine Learning with a concrete example and Python intuition.',
                    nextExam?.subjectName || 'Machine Learning'
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{nextExam ? 'Quiz Me on Next Exam' : 'Explain Bias-Variance'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Open Tutor</span>
              </button>
            </div>
          </section>

          {overallStats.belowTarget > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  Attendance recovery needed in {overallStats.belowTarget}{' '}
                  {overallStats.belowTarget === 1 ? 'subject' : 'subjects'}
                </p>
                <p className="text-xs text-slate-600">
                  Check the Bunk Calculator inside College &rarr; Subjects to see exact consecutive classes required.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

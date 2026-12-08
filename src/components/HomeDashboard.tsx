import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { daysUntilDate, getAttendancePercent, getBunkSummary } from '../lib/bunkCalculator';
import {
  Assignment,
  CollegeSubTab,
  DayOfWeek,
  Exam,
  NavSection,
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
  seeding: boolean;
  onLoadStarter: () => Promise<void>;
  onMarkAttendance: (subject: Subject, attendedDelta: number, totalDelta: number) => Promise<void>;
  onToggleAssignmentDone: (assignmentId: string, done: boolean) => Promise<void>;
  onNavigate: (section: NavSection, subTab?: CollegeSubTab) => void;
  onAskTutor: (prompt: string, subjectContext: string) => void;
}

const JS_DAY_TO_CODE: Record<number, DayOfWeek> = {
  1: 'MON',
  2: 'TUE',
  3: 'WED',
  4: 'THU',
  5: 'FRI',
  6: 'SAT',
  0: 'MON',
};

const DAY_LABELS: Record<DayOfWeek, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
};

export function HomeDashboard({
  profile,
  subjects,
  timetable,
  assignments,
  exams,
  notifications,
  seeding,
  onLoadStarter,
  onMarkAttendance,
  onToggleAssignmentDone,
  onNavigate,
  onAskTutor,
}: HomeDashboardProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const todayCode: DayOfWeek = useMemo(() => {
    const dayIdx = new Date().getDay();
    return JS_DAY_TO_CODE[dayIdx] ?? 'MON';
  }, []);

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
    () => timetable.filter((slot) => slot.dayOfWeek === todayCode),
    [timetable, todayCode]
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

  const handleQuickAttendance = async (subjectId: string, attendedDelta: number, totalDelta: number) => {
    const sub = subjects.find((s) => s.id === subjectId);
    if (!sub) return;
    setBusyId(subjectId);
    try {
      await onMarkAttendance(sub, attendedDelta, totalDelta);
    } finally {
      setBusyId(null);
    }
  };

  const firstName = profile?.displayName?.split(' ')[0] || 'Student';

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
              Set up your B.Tech AI &amp; Data Science semester
            </h2>
            <p className="text-sm text-slate-600">
              Load our pre-built Semester 5 workspace (Machine Learning, Deep Learning, DSA, DBMS, Probability, timetable, assignments, and AI roadmap) or add your own subjects manually.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLoadStarter}
              disabled={seeding}
              className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {seeding ? 'Initializing...' : 'Load Starter Pack'}
            </button>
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
          {/* Today's Classes */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {DAY_LABELS[todayCode]}&apos;s Classes
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Log attendance directly from your schedule
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('college', 'timetable')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap cursor-pointer"
              >
                Full Timetable
              </button>
            </div>

            {todaysClasses.length === 0 ? (
              <div className="py-8 text-center space-y-2 border-t border-slate-100">
                <Calendar className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  No classes scheduled for {DAY_LABELS[todayCode]}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('college', 'timetable')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Timetable Slot</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {todaysClasses.map((slot) => {
                  const sub = subjects.find((s) => s.id === slot.subjectId);
                  const isBusy = busyId === slot.subjectId;
                  return (
                    <div
                      key={slot.id}
                      className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span>
                            {slot.startTime} – {slot.endTime}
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
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickAttendance(sub.id, 1, 1)}
                            className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Present</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickAttendance(sub.id, 0, 1)}
                            className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Missed</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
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
                            {ex.examDate} · {ex.examTime || 'TBA'} · {ex.venue || 'TBA'}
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

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Calendar,
  Check,
  ClipboardList,
  ExternalLink,
  FileText,
  GraduationCap,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  daysUntilDate,
  getBunkSummary,
  isValidHttpUrl,
  simulateAttendance,
} from '../lib/bunkCalculator';
import {
  Assignment,
  AssignmentStatus,
  CollegeSubTab,
  DayOfWeek,
  Exam,
  ExamType,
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
  onMarkAttendance: (subject: Subject, attendedDelta: number, totalDelta: number) => Promise<void>;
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
  onDeleteTimetableSlot: (slotId: string) => Promise<void>;
  onAddAssignment: (input: {
    subjectId: string;
    subjectName: string;
    title: string;
    description: string;
    dueDate: string;
    priority: PriorityLevel;
  }) => Promise<void>;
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
  onUpdateExamPrepared: (id: string, preparedPercent: number) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  onAddNote: (input: {
    subjectId: string;
    subjectName: string;
    title: string;
    content: string;
    resourceUrl: string;
    materialType: MaterialType;
  }) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onAskTutor: (prompt: string, subjectContext: string) => void;
}

const DAYS: DayOfWeek[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

interface StudyPlanResult {
  focusStrategy?: string;
  blocks?: Array<{ dayRange: string; title: string; actionItem: string }>;
}

export function CollegeHub({
  activeSubTab,
  onChangeSubTab,
  subjects,
  timetable,
  assignments,
  exams,
  notes,
  onAddSubject,
  onMarkAttendance,
  onDeleteSubject,
  onAddTimetableSlot,
  onDeleteTimetableSlot,
  onAddAssignment,
  onUpdateAssignmentStatus,
  onDeleteAssignment,
  onAddExam,
  onUpdateExamPrepared,
  onDeleteExam,
  onAddNote,
  onDeleteNote,
  onAskTutor,
}: CollegeHubProps) {
  const { getIdToken } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Subject & Bunk Simulator State
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subFaculty, setSubFaculty] = useState('');
  const [subCredits, setSubCredits] = useState(4);
  const [subAttended, setSubAttended] = useState(12);
  const [subTotal, setSubTotal] = useState(15);
  const [subTarget, setSubTarget] = useState(75);
  const [simSubjectId, setSimSubjectId] = useState<string | null>(null);
  const [simExtraAttend, setSimExtraAttend] = useState(0);
  const [simExtraMiss, setSimExtraMiss] = useState(2);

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

  const simSubject = useMemo(
    () => subjects.find((s) => s.id === simSubjectId) ?? subjects[0] ?? null,
    [subjects, simSubjectId]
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
      });
      setAsgTitle('');
      setAsgDesc('');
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
        examTime: exTime,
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
      });
      setNoteTitle('');
      setNoteContent('');
      setNoteUrl('');
      setShowNoteForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save study material.');
    } finally {
      setSaving(false);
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
      const data = (await resp.json()) as StudyPlanResult & { error?: string };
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
                    <span>Attended</span>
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
                    <span>Total</span>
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

                        <div className="flex items-center gap-4 shrink-0">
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

              <div className="grid grid-cols-3 gap-4">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Start (24h)</span>
                  <input
                    type="time"
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>End (24h)</span>
                  <input
                    type="time"
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </label>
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
              daySlots.map((slot) => (
                <div
                  key={slot.id}
                  className="p-4 sm:p-5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span>
                        {slot.startTime} – {slot.endTime}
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
                  <button
                    type="button"
                    aria-label="Remove slot"
                    onClick={() => onDeleteTimetableSlot(slot.id)}
                    className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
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

            <button
              type="button"
              onClick={() => setShowAsgForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Assignment</span>
            </button>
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

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAsgForm(false)}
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
                return (
                  <div
                    key={asg.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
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

                    <div className="flex items-center gap-2 shrink-0">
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
                        aria-label="Delete assignment"
                        onClick={() => onDeleteAssignment(asg.id)}
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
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
                          {ex.examDate} · {ex.examTime || 'TBA'} · {ex.venue || 'TBA'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-blue-600 tabular-nums">
                          {daysLeft < 0
                            ? 'Past'
                            : daysLeft === 0
                            ? 'Today'
                            : `${daysLeft}d left`}
                        </span>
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

            <button
              type="button"
              onClick={() => setShowNoteForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Note / Material</span>
            </button>
          </div>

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

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNoteForm(false)}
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
              {filteredNotes.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs text-slate-500">
                        {item.subjectName} · {item.materialType}
                      </div>
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={() => onDeleteNote(item.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                    {item.content && (
                      <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                        {item.content}
                      </p>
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
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

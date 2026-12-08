import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Circle, Clock, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { getAttendancePercent } from '../lib/bunkCalculator';
import {
  Assignment,
  Exam,
  MilestoneStatus,
  RoadmapMilestone,
  StudentProfile,
  Subject,
} from '../types/campus';

interface ProgressViewProps {
  profile: StudentProfile | null;
  subjects: Subject[];
  assignments: Assignment[];
  exams: Exam[];
  roadmap: RoadmapMilestone[];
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
  onAddMilestone: (input: {
    phase: string;
    title: string;
    description: string;
    skills: string[];
  }) => Promise<void>;
  onUpdateMilestone: (
    milestoneId: string,
    patch: {
      phase: string;
      title: string;
      description: string;
      orderIndex: number;
      status: MilestoneStatus;
      skills: string[];
    }
  ) => Promise<void>;
  onUpdateMilestoneStatus: (id: string, status: MilestoneStatus) => Promise<void>;
  onDeleteMilestone: (id: string) => Promise<void>;
}

export function ProgressView({
  profile,
  subjects,
  assignments,
  exams,
  roadmap,
  onUpdateSubjectDetails,
  onAddMilestone,
  onUpdateMilestone,
  onUpdateMilestoneStatus,
  onDeleteMilestone,
}: ProgressViewProps) {
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [phase, setPhase] = useState('Phase 5 · Specialization');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [saving, setSaving] = useState(false);

  // Interactive What-If Grade Points map for SGPA calculation
  const [gradeOverrides, setGradeOverrides] = useState<Record<string, number>>({});
  const [savingGrades, setSavingGrades] = useState(false);

  // Inline Edit Milestone state
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [editMilestoneDraft, setEditMilestoneDraft] = useState<{
    phase: string;
    title: string;
    description: string;
    orderIndex: number;
    status: MilestoneStatus;
    skillsText: string;
  } | null>(null);

  const metrics = useMemo(() => {
    const totalCredits = subjects.reduce((acc, s) => acc + s.credits, 0);
    const weightedPoints = subjects.reduce((acc, s) => {
      const gp = gradeOverrides[s.id] ?? s.gradePoint;
      return acc + gp * s.credits;
    }, 0);
    const projectedSgpa = totalCredits > 0 ? (weightedPoints / totalCredits).toFixed(2) : '—';

    const completedAsg = assignments.filter((a) => a.status === 'COMPLETED').length;
    const asgRate =
      assignments.length > 0 ? Math.round((completedAsg / assignments.length) * 100) : 0;

    const avgExamPrep =
      exams.length > 0
        ? Math.round(exams.reduce((s, e) => s + e.preparedPercent, 0) / exams.length)
        : 0;

    const completedMilestones = roadmap.filter((r) => r.status === 'COMPLETED').length;
    const roadmapPct =
      roadmap.length > 0 ? Math.round((completedMilestones / roadmap.length) * 100) : 0;

    return {
      totalCredits,
      projectedSgpa,
      completedAsg,
      asgRate,
      avgExamPrep,
      completedMilestones,
      roadmapPct,
    };
  }, [subjects, gradeOverrides, assignments, exams, roadmap]);

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !phase.trim()) return;
    setSaving(true);
    try {
      await onAddMilestone({
        phase,
        title,
        description,
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setTitle('');
      setDescription('');
      setSkillsText('');
      setShowAddMilestone(false);
    } finally {
      setSaving(false);
    }
  };

  const targetThreshold = profile?.targetAttendance ?? 75;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Academic Progress &amp; AI Roadmap
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Attendance analytics, credit-weighted SGPA planner, and B.Tech AI &amp; DS skill milestones.
        </p>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Projected SGPA</div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.projectedSgpa}
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {metrics.totalCredits} active credits · CGPA {profile?.currentCgpa?.toFixed(2) ?? '—'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Assignment Completion</div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.asgRate}%
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {metrics.completedAsg} of {assignments.length} tasks done
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Exam Readiness</div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.avgExamPrep}%
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            Across {exams.length} upcoming assessments
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Roadmap Progress</div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {metrics.roadmapPct}%
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            {metrics.completedMilestones} of {roadmap.length} milestones
          </p>
        </div>
      </div>

      {/* Charts & SGPA Simulator Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Subject Attendance Comparison Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Attendance Distribution by Subject
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compared against {targetThreshold}% institutional requirement
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              Threshold: {targetThreshold}%
            </span>
          </div>

          {subjects.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Add subjects to view attendance analytics.
            </p>
          ) : (
            <div className="space-y-4">
              {subjects.map((sub) => {
                const pct = getAttendancePercent(sub.attendedClasses, sub.totalClasses);
                const safe = pct >= sub.targetPercentage;
                return (
                  <div key={sub.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 truncate pr-4">
                        {sub.code} · {sub.name}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          safe ? 'text-blue-600' : 'text-red-600'
                        }`}
                      >
                        {pct}% ({sub.attendedClasses}/{sub.totalClasses})
                      </span>
                    </div>
                    <div className="relative h-6 bg-slate-100 rounded-lg overflow-hidden">
                      <div
                        className={`h-full rounded-lg transition-all duration-300 ${
                          safe ? 'bg-blue-600' : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-900/60"
                        style={{ left: `${targetThreshold}%` }}
                        title={`${targetThreshold}% target`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SGPA Credit Simulator */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">SGPA Grade Estimator</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Adjust expected grade points (0–10) per subject
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-blue-600 font-mono font-bold text-lg tabular-nums">
              <Award className="w-4 h-4" />
              <span>{metrics.projectedSgpa}</span>
            </div>
          </div>

          {subjects.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Add subjects with credits to estimate your SGPA.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="divide-y divide-slate-100">
                {subjects.map((sub) => {
                  const gp = gradeOverrides[sub.id] ?? sub.gradePoint;
                  return (
                    <div key={sub.id} className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{sub.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {sub.code} · {sub.credits} credits
                        </p>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.5}
                        value={gp}
                        onChange={(e) =>
                          setGradeOverrides((prev) => ({
                            ...prev,
                            [sub.id]: Math.min(10, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm font-mono font-semibold text-right tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>
              {Object.keys(gradeOverrides).length > 0 && (
                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setGradeOverrides({})}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    disabled={savingGrades}
                    onClick={async () => {
                      setSavingGrades(true);
                      try {
                        for (const sub of subjects) {
                          if (gradeOverrides[sub.id] !== undefined && gradeOverrides[sub.id] !== sub.gradePoint) {
                            await onUpdateSubjectDetails(sub.id, {
                              code: sub.code,
                              name: sub.name,
                              faculty: sub.faculty,
                              credits: sub.credits,
                              attendedClasses: sub.attendedClasses,
                              totalClasses: sub.totalClasses,
                              targetPercentage: sub.targetPercentage,
                              colorHex: sub.colorHex,
                              gradePoint: gradeOverrides[sub.id],
                            });
                          }
                        }
                        setGradeOverrides({});
                      } finally {
                        setSavingGrades(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingGrades ? 'Saving...' : 'Save Grade Points'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* B.Tech AI & Data Science Learning Roadmap */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              B.Tech AI &amp; Data Science Learning Roadmap
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track technical skills from Python &amp; Linear Algebra to Transformers &amp; MLOps.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddMilestone((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Milestone</span>
          </button>
        </div>

        {showAddMilestone && (
          <form
            onSubmit={handleCreateMilestone}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-medium text-slate-700">
                <span>Phase</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={phase}
                  onChange={(e) => setPhase(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-700">
                <span>Milestone Title</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  placeholder="Fine-tuning LLMs with LoRA & PEFT"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Description</span>
              <textarea
                rows={2}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              <span>Skills (comma-separated, max 10)</span>
              <input
                type="text"
                placeholder="PyTorch, HuggingFace, QLoRA"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddMilestone(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Milestone'}
              </button>
            </div>
          </form>
        )}

        {roadmap.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            No roadmap milestones added yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {roadmap.map((item) => {
              const statusIcon =
                item.status === 'COMPLETED' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : item.status === 'IN_PROGRESS' ? (
                  <Clock className="w-5 h-5 text-blue-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                );

              const isEditingMilestone =
                editingMilestoneId === item.id && editMilestoneDraft !== null;
              if (isEditingMilestone && editMilestoneDraft) {
                return (
                  <form
                    key={item.id}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSaving(true);
                      try {
                        await onUpdateMilestone(item.id, {
                          phase: editMilestoneDraft.phase,
                          title: editMilestoneDraft.title,
                          description: editMilestoneDraft.description,
                          orderIndex: editMilestoneDraft.orderIndex,
                          status: editMilestoneDraft.status,
                          skills: editMilestoneDraft.skillsText
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        });
                        setEditingMilestoneId(null);
                        setEditMilestoneDraft(null);
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-blue-700">Editing Milestone</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMilestoneId(null);
                          setEditMilestoneDraft(null);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs font-medium text-slate-700">
                        <span>Phase</span>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={editMilestoneDraft.phase}
                          onChange={(e) =>
                            setEditMilestoneDraft({
                              ...editMilestoneDraft,
                              phase: e.target.value,
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-medium text-slate-700">
                        <span>Status</span>
                        <select
                          value={editMilestoneDraft.status}
                          onChange={(e) =>
                            setEditMilestoneDraft({
                              ...editMilestoneDraft,
                              status: e.target.value as MilestoneStatus,
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                        >
                          <option value="NOT_STARTED">Planned</option>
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
                        value={editMilestoneDraft.title}
                        onChange={(e) =>
                          setEditMilestoneDraft({
                            ...editMilestoneDraft,
                            title: e.target.value,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium text-slate-700">
                      <span>Description</span>
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={editMilestoneDraft.description}
                        onChange={(e) =>
                          setEditMilestoneDraft({
                            ...editMilestoneDraft,
                            description: e.target.value,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium text-slate-700">
                      <span>Skills (comma-separated)</span>
                      <input
                        type="text"
                        value={editMilestoneDraft.skillsText}
                        onChange={(e) =>
                          setEditMilestoneDraft({
                            ...editMilestoneDraft,
                            skillsText: e.target.value,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                      />
                    </label>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMilestoneId(null);
                          setEditMilestoneDraft(null);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        {saving ? 'Saving...' : 'Save Milestone'}
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {statusIcon}
                        <span className="text-xs font-semibold text-blue-600 truncate">
                          {item.phase}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label="Edit milestone"
                          onClick={() => {
                            setEditingMilestoneId(item.id);
                            setEditMilestoneDraft({
                              phase: item.phase,
                              title: item.title,
                              description: item.description,
                              orderIndex: item.orderIndex,
                              status: item.status,
                              skillsText: item.skills.join(', '),
                            });
                          }}
                          className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-blue-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete milestone"
                          onClick={() => onDeleteMilestone(item.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                    {item.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                    )}
                    {item.skills.length > 0 && (
                      <p className="text-xs text-slate-500 font-mono">
                        {item.skills.join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-3 border-t border-slate-100">
                    {(
                      [
                        { id: 'NOT_STARTED', label: 'Planned' },
                        { id: 'IN_PROGRESS', label: 'In Progress' },
                        { id: 'COMPLETED', label: 'Completed' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onUpdateMilestoneStatus(item.id, st.id)}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          item.status === st.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

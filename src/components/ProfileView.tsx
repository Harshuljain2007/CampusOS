import React, { useEffect, useState } from 'react';
import { Bell, Check, Download, LogOut, Pencil, Save, Share2, ShieldCheck, Trash2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  femaleStudentAvatar,
  formatStudentGender,
  getStudentAvatar,
  maleStudentAvatar,
} from '../lib/avatars';
import { getAttendancePercent } from '../lib/bunkCalculator';
import {
  DEFAULT_CLASSES_START_DATE,
  NotificationCategory,
  SHARED_PRESET_CONFIG,
  SharedPresetInfo,
  StudentGender,
  StudentNotification,
  StudentProfile,
  Subject,
  TimetableSlot,
} from '../types/campus';

interface ProfileViewProps {
  profile: StudentProfile | null;
  subjects: Subject[];
  timetable: TimetableSlot[];
  notifications: StudentNotification[];
  isPresetPublisher: boolean;
  isPresetRecipient: boolean;
  sharedPresetInfo: SharedPresetInfo | null;
  presetBusy: boolean;
  onPublishDefault: () => Promise<SharedPresetInfo | null>;
  onApplySharedDefault: () => Promise<{ applied: boolean; addedSubjects: number; addedSlots: number }>;
  onUpdateProfile: (patch: {
    displayName: string;
    branch: string;
    semester: number;
    rollNumber: string;
    gender?: StudentGender;
    targetAttendance: number;
    currentCgpa: number;
    classesStartDate?: string;
    notificationsEnabled: boolean;
    examAlertsEnabled: boolean;
    attendanceAlertsEnabled: boolean;
  }) => Promise<void>;
  onUpdateGender: (gender: StudentGender) => Promise<void>;
  onCreateNotification: (input: {
    title: string;
    message: string;
    category: NotificationCategory;
  }) => Promise<void>;
  onUpdateNotification: (
    notificationId: string,
    patch: {
      title: string;
      message: string;
      category: NotificationCategory;
      isRead: boolean;
    }
  ) => Promise<void>;
  onMarkNotificationRead: (id: string, isRead: boolean) => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
}

export function ProfileView({
  profile,
  subjects,
  timetable,
  notifications,
  isPresetPublisher,
  isPresetRecipient,
  sharedPresetInfo,
  presetBusy,
  onPublishDefault,
  onApplySharedDefault,
  onUpdateProfile,
  onUpdateGender,
  onCreateNotification,
  onUpdateNotification,
  onMarkNotificationRead,
  onDeleteNotification,
}: ProfileViewProps) {
  const { signOutUser } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [branch, setBranch] = useState(profile?.branch ?? 'B.Tech AI & Data Science');
  const [semester, setSemester] = useState(profile?.semester ?? 5);
  const [rollNumber, setRollNumber] = useState(profile?.rollNumber ?? '');
  const [gender, setGender] = useState<StudentGender>(
    profile?.gender === 'FEMALE' ? 'FEMALE' : 'MALE'
  );
  const [targetAttendance, setTargetAttendance] = useState(profile?.targetAttendance ?? 75);
  const [currentCgpa, setCurrentCgpa] = useState(profile?.currentCgpa ?? 8.5);
  const [classesStartDate, setClassesStartDate] = useState(
    profile?.classesStartDate || DEFAULT_CLASSES_START_DATE
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.notificationsEnabled ?? true
  );
  const [examAlertsEnabled, setExamAlertsEnabled] = useState(
    profile?.examAlertsEnabled ?? true
  );
  const [attendanceAlertsEnabled, setAttendanceAlertsEnabled] = useState(
    profile?.attendanceAlertsEnabled ?? true
  );

  const [saving, setSaving] = useState(false);
  const [savingGender, setSavingGender] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [editingNotifId, setEditingNotifId] = useState<string | null>(null);
  const [editNotifDraft, setEditNotifDraft] = useState<{
    title: string;
    message: string;
    category: NotificationCategory;
    isRead: boolean;
  } | null>(null);
  const [savingNotif, setSavingNotif] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setBranch(profile.branch);
    setSemester(profile.semester);
    setRollNumber(profile.rollNumber);
    setGender(profile.gender === 'FEMALE' ? 'FEMALE' : 'MALE');
    setTargetAttendance(profile.targetAttendance);
    setCurrentCgpa(profile.currentCgpa);
    setClassesStartDate(profile.classesStartDate || DEFAULT_CLASSES_START_DATE);
    setNotificationsEnabled(profile.notificationsEnabled);
    setExamAlertsEnabled(profile.examAlertsEnabled);
    setAttendanceAlertsEnabled(profile.attendanceAlertsEnabled);
  }, [profile]);

  const handleSelectGender = async (nextGender: StudentGender) => {
    if (nextGender === gender && profile?.gender === nextGender) return;
    setError(null);
    setSavedNotice(null);
    setGender(nextGender);
    setSavingGender(true);
    try {
      await onUpdateGender(nextGender);
      setSavedNotice(`Profile set to ${formatStudentGender(nextGender)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update gender.');
    } finally {
      setSavingGender(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      await onUpdateProfile({
        displayName,
        branch,
        semester,
        rollNumber,
        gender,
        targetAttendance,
        currentCgpa,
        classesStartDate,
        notificationsEnabled,
        examAlertsEnabled,
        attendanceAlertsEnabled,
      });
      setSavedNotice('Academic profile and notification preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunSmartCheck = async () => {
    const lowSubjects = subjects.filter(
      (s) => s.totalClasses > 0 && getAttendancePercent(s.attendedClasses, s.totalClasses) < s.targetPercentage
    );
    if (lowSubjects.length === 0) {
      await onCreateNotification({
        title: 'All Subjects Above Target',
        message: 'Every enrolled course currently satisfies your target attendance requirement.',
        category: 'ATTENDANCE',
      });
    } else {
      const names = lowSubjects.map((s) => `${s.code} (${getAttendancePercent(s.attendedClasses, s.totalClasses)}%)`).join(', ');
      await onCreateNotification({
        title: `Attendance Watch: ${lowSubjects.length} ${lowSubjects.length === 1 ? 'Course' : 'Courses'}`,
        message: `Below target in: ${names}. Check Bunk Calculator for recovery sessions.`,
        category: 'ATTENDANCE',
      });
    }
  };

  const handlePublishPreset = async () => {
    setPresetError(null);
    setPresetNotice(null);
    try {
      const updated = await onPublishDefault();
      if (updated) {
        setPresetNotice(
          `Published ${updated.subjectCount} courses and ${updated.slotCount} classes as default for ${SHARED_PRESET_CONFIG.RECIPIENT_EMAIL}.`
        );
      }
    } catch (err) {
      setPresetError(err instanceof Error ? err.message : 'Unable to publish default courses.');
    }
  };

  const handleApplySharedPreset = async () => {
    setPresetError(null);
    setPresetNotice(null);
    try {
      const res = await onApplySharedDefault();
      if (!res.applied) {
        setPresetError(
          `No shared preset found yet. Ask ${SHARED_PRESET_CONFIG.PUBLISHER_EMAIL} to click Publish as Default first.`
        );
      } else if (res.addedSubjects === 0 && res.addedSlots === 0) {
        setPresetNotice('All shared default courses and classes are already in your workspace.');
      } else {
        setPresetNotice(
          `Added ${res.addedSubjects} courses and ${res.addedSlots} classes from ${SHARED_PRESET_CONFIG.PUBLISHER_EMAIL}.`
        );
      }
    } catch (err) {
      setPresetError(err instanceof Error ? err.message : 'Unable to sync shared default.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Student Profile &amp; Alerts
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Synced account settings shared between CampusOS Web and Android.
          </p>
        </div>

        <button
          type="button"
          onClick={signOutUser}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Profile Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
            <img
              src={getStudentAvatar(gender)}
              alt={displayName || 'Student avatar'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0 bg-white"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 truncate">
                  {profile?.displayName || 'Student'}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-semibold text-slate-700 shrink-0">
                  {formatStudentGender(gender)}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">{profile?.email}</p>
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium mt-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Google &amp; Firestore Sync</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
              {savedNotice}
            </div>
          )}

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Gender &amp; Avatar</span>
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Select gender">
              {(
                [
                  { value: 'MALE' as const, label: 'Male', avatar: maleStudentAvatar },
                  { value: 'FEMALE' as const, label: 'Female', avatar: femaleStudentAvatar },
                ] as const
              ).map((option) => {
                const selected = gender === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={savingGender}
                    onClick={() => handleSelectGender(option.value)}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={option.avatar}
                        alt={`${option.label} avatar`}
                        className="w-8 h-8 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                      />
                      <span className="text-sm font-semibold">{option.label}</span>
                    </div>
                    {selected && (
                      <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium text-slate-700">
              <span>Full Name</span>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-slate-700">
              <span>Roll Number / Student ID</span>
              <input
                type="text"
                maxLength={40}
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium text-slate-700">
              <span>Degree &amp; Branch</span>
              <input
                type="text"
                required
                maxLength={80}
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="space-y-1 text-xs font-medium text-slate-700">
                <span>Sem</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-700">
                <span>Target %</span>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={targetAttendance}
                  onChange={(e) => setTargetAttendance(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-slate-700">
                <span>CGPA</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.01}
                  value={currentCgpa}
                  onChange={(e) => setCurrentCgpa(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <label className="space-y-1 text-xs font-medium text-slate-700">
              <span>Classes Start Date</span>
              <input
                type="date"
                required
                value={classesStartDate}
                onChange={(e) => setClassesStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
              />
            </label>
            <div className="flex items-end pb-1">
              <p className="text-xs text-slate-500">
                Dates before your classes start date are excluded from attendance counts.
              </p>
            </div>
          </div>

          <div className="pt-2 space-y-2.5 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-900">Notification Preferences</p>
            <label className="flex items-center justify-between gap-4 py-1 text-sm text-slate-700 cursor-pointer">
              <span>Enable CampusOS reminders</span>
              <input
                type="checkbox"
                checked={notificationsEnabled}
                onChange={(e) => setNotificationsEnabled(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
            <label className="flex items-center justify-between gap-4 py-1 text-sm text-slate-700 cursor-pointer">
              <span>Attendance shortage alerts</span>
              <input
                type="checkbox"
                checked={attendanceAlertsEnabled}
                onChange={(e) => setAttendanceAlertsEnabled(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
            <label className="flex items-center justify-between gap-4 py-1 text-sm text-slate-700 cursor-pointer">
              <span>Exam countdown alerts</span>
              <input
                type="checkbox"
                checked={examAlertsEnabled}
                onChange={(e) => setExamAlertsEnabled(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>

        {/* Right Column: Shared Default Sync + Notifications Center */}
        <div className="lg:col-span-5 space-y-6">
          {(isPresetPublisher || isPresetRecipient) && (
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {isPresetPublisher ? (
                      <Share2 className="w-4 h-4 text-blue-600" />
                    ) : (
                      <Download className="w-4 h-4 text-blue-600" />
                    )}
                    <h2 className="text-base font-semibold text-slate-900">
                      {isPresetPublisher
                        ? 'Share Courses & Classes as Default'
                        : 'Shared Default Courses & Classes'}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {isPresetPublisher
                      ? `Sets your ${subjects.length} courses and ${timetable.length} Mon–Fri timetable slots as the default template for ${SHARED_PRESET_CONFIG.RECIPIENT_EMAIL} (with attendance reset to 0/0).`
                      : `Synced default course list and Mon–Fri classes from ${SHARED_PRESET_CONFIG.PUBLISHER_EMAIL}.`}
                  </p>
                </div>
              </div>

              {sharedPresetInfo && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-slate-900">
                    Synced Template: {sharedPresetInfo.subjectCount} courses · {sharedPresetInfo.slotCount} classes
                  </div>
                  <div className="text-slate-500">
                    {sharedPresetInfo.branch} · Sem {sharedPresetInfo.semester} · Starts {sharedPresetInfo.classesStartDate}
                  </div>
                </div>
              )}

              {presetError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {presetError}
                </div>
              )}
              {presetNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                  {presetNotice}
                </div>
              )}

              {isPresetPublisher ? (
                <button
                  type="button"
                  disabled={presetBusy || subjects.length === 0}
                  onClick={handlePublishPreset}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>
                    {presetBusy
                      ? 'Publishing Default...'
                      : `Publish as Default for ${SHARED_PRESET_CONFIG.RECIPIENT_EMAIL}`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={presetBusy || !sharedPresetInfo}
                  onClick={handleApplySharedPreset}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {presetBusy
                      ? 'Syncing Courses...'
                      : sharedPresetInfo
                      ? 'Sync Default Courses & Classes'
                      : `Waiting for ${SHARED_PRESET_CONFIG.PUBLISHER_EMAIL} to Publish`}
                  </span>
                </button>
              )}
            </section>
          )}

          {/* Notifications Center */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-semibold text-slate-900">Notifications</h2>
              </div>
              <button
                type="button"
                onClick={handleRunSmartCheck}
                className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold cursor-pointer"
              >
                Run Attendance Check
              </button>
            </div>

            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No active notifications.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((n) => {
                  const isEditingNotif = editingNotifId === n.id && editNotifDraft !== null;
                  if (isEditingNotif && editNotifDraft) {
                    return (
                      <form
                        key={n.id}
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setSavingNotif(true);
                          try {
                            await onUpdateNotification(n.id, editNotifDraft);
                            setEditingNotifId(null);
                            setEditNotifDraft(null);
                          } finally {
                            setSavingNotif(false);
                          }
                        }}
                        className="py-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-blue-700">Editing Alert</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNotifId(null);
                              setEditNotifDraft(null);
                            }}
                            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            required
                            maxLength={140}
                            value={editNotifDraft.title}
                            onChange={(e) =>
                              setEditNotifDraft({ ...editNotifDraft, title: e.target.value })
                            }
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                          />
                          <select
                            value={editNotifDraft.category}
                            onChange={(e) =>
                              setEditNotifDraft({
                                ...editNotifDraft,
                                category: e.target.value as NotificationCategory,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                          >
                            <option value="ATTENDANCE">ATTENDANCE</option>
                            <option value="EXAM">EXAM</option>
                            <option value="ASSIGNMENT">ASSIGNMENT</option>
                            <option value="SYSTEM">SYSTEM</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          required
                          maxLength={500}
                          value={editNotifDraft.message}
                          onChange={(e) =>
                            setEditNotifDraft({ ...editNotifDraft, message: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNotifId(null);
                              setEditNotifDraft(null);
                            }}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingNotif}
                            className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                          >
                            {savingNotif ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </form>
                    );
                  }
                  return (
                    <div key={n.id} className="py-3.5 first:pt-1 last:pb-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-blue-600">
                            {n.category} · {n.isRead ? 'Read' : 'Unread'}
                          </div>
                          <p
                            className={`text-sm font-semibold ${
                              n.isRead ? 'text-slate-500' : 'text-slate-900'
                            }`}
                          >
                            {n.title}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {!n.isRead && (
                            <button
                              type="button"
                              aria-label="Mark as read"
                              onClick={() => onMarkNotificationRead(n.id, true)}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Edit notification"
                            onClick={() => {
                              setEditingNotifId(n.id);
                              setEditNotifDraft({
                                title: n.title,
                                message: n.message,
                                category: n.category,
                                isRead: n.isRead,
                              });
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete notification"
                            onClick={() => onDeleteNotification(n.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

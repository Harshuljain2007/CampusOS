import React, { useEffect, useState } from 'react';
import { Bell, Check, LogOut, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getAttendancePercent } from '../lib/bunkCalculator';
import {
  DEFAULT_CLASSES_START_DATE,
  NotificationCategory,
  StudentNotification,
  StudentProfile,
  Subject,
} from '../types/campus';

interface ProfileViewProps {
  profile: StudentProfile | null;
  subjects: Subject[];
  notifications: StudentNotification[];
  onUpdateProfile: (patch: {
    displayName: string;
    branch: string;
    semester: number;
    rollNumber: string;
    targetAttendance: number;
    currentCgpa: number;
    classesStartDate?: string;
    notificationsEnabled: boolean;
    examAlertsEnabled: boolean;
    attendanceAlertsEnabled: boolean;
  }) => Promise<void>;
  onCreateNotification: (input: {
    title: string;
    message: string;
    category: NotificationCategory;
  }) => Promise<void>;
  onMarkNotificationRead: (id: string, isRead: boolean) => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
}

export function ProfileView({
  profile,
  subjects,
  notifications,
  onUpdateProfile,
  onCreateNotification,
  onMarkNotificationRead,
  onDeleteNotification,
}: ProfileViewProps) {
  const { signOutUser } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [branch, setBranch] = useState(profile?.branch ?? 'B.Tech AI & Data Science');
  const [semester, setSemester] = useState(profile?.semester ?? 5);
  const [rollNumber, setRollNumber] = useState(profile?.rollNumber ?? '');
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
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setBranch(profile.branch);
    setSemester(profile.semester);
    setRollNumber(profile.rollNumber);
    setTargetAttendance(profile.targetAttendance);
    setCurrentCgpa(profile.currentCgpa);
    setClassesStartDate(profile.classesStartDate || DEFAULT_CLASSES_START_DATE);
    setNotificationsEnabled(profile.notificationsEnabled);
    setExamAlertsEnabled(profile.examAlertsEnabled);
    setAttendanceAlertsEnabled(profile.attendanceAlertsEnabled);
  }, [profile]);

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
              src="/src/assets/images/student_profile_avatar_1796715324408.jpg"
              alt={displayName || 'Student avatar'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">
                {profile?.displayName || 'Student'}
              </h2>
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

        {/* Notifications Center */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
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
              {notifications.map((n) => (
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
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

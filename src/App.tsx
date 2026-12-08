import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpenCheck,
  Home,
  LineChart,
  Sparkles,
  UserCircle,
} from 'lucide-react';
import { AiTutorView } from './components/AiTutorView';
import { AuthGate } from './components/AuthGate';
import { CampusLogo } from './components/CampusLogo';
import { CollegeHub } from './components/CollegeHub';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import { ProfileView } from './components/ProfileView';
import { ProgressView } from './components/ProgressView';
import { SplashScreen } from './components/SplashScreen';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { useCampusData } from './hooks/useCampusData';
import { getStudentAvatar } from './lib/avatars';
import { CollegeSubTab, DEFAULT_CLASSES_START_DATE, NavSection } from './types/campus';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'college', label: 'College', icon: BookOpenCheck },
  { id: 'tutor', label: 'AI Tutor', icon: Sparkles },
  { id: 'progress', label: 'Progress', icon: LineChart },
  { id: 'profile', label: 'Profile', icon: UserCircle },
];

function CampusOSWorkspace() {
  const { user, authReady } = useAuth();
  const campus = useCampusData();
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [collegeSubTab, setCollegeSubTab] = useState<CollegeSubTab>('subjects');
  const [tutorPrefill, setTutorPrefill] = useState<{
    prompt: string;
    subjectContext: string;
  } | null>(null);

  const [minSplashDone, setMinSplashDone] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinSplashDone(true), 850);
    return () => window.clearTimeout(timer);
  }, []);

  const showSplash = !authReady || !minSplashDone;

  if (!authReady || !user) {
    return (
      <>
        <SplashScreen visible={showSplash} />
        {authReady && !user && <AuthGate />}
      </>
    );
  }

  const unreadCount = campus.notifications.filter((n) => !n.isRead).length;

  const handleNavigate = (section: NavSection, subTab?: CollegeSubTab) => {
    setActiveSection(section);
    if (subTab) {
      setCollegeSubTab(subTab);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAskTutor = (prompt: string, subjectContext: string) => {
    setTutorPrefill({ prompt, subjectContext });
    setActiveSection('tutor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <SplashScreen visible={showSplash} />
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-6 h-16 flex items-center border-b border-slate-200">
          <CampusLogo size="md" />
        </div>

        <nav className="flex-1 p-4 space-y-1.5" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4.5 h-4.5 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => handleNavigate('profile')}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors text-left cursor-pointer"
          >
            <img
              src={getStudentAvatar(campus.profile?.gender)}
              alt="Student avatar"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {campus.profile?.displayName || user.displayName || 'Student'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Sem {campus.profile?.semester ?? 5} · AI &amp; DS
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Bar (Compact 52px mobile, 64px desktop) */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <CampusLogo size="sm" className="lg:hidden" />
            <span className="hidden lg:inline text-sm font-semibold text-slate-700 whitespace-nowrap">
              {NAV_ITEMS.find((n) => n.id === activeSection)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              aria-label="View notifications"
              className="inline-flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4 text-slate-600" />
              <span className="tabular-nums">
                {unreadCount > 0 ? `${unreadCount} Alerts` : 'Alerts'}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-12">
          {campus.loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-8 w-56 bg-slate-200 rounded-lg" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-white border border-slate-200 rounded-2xl" />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-2xl" />
            </div>
          ) : (
            <>
              {activeSection === 'home' && (
                <HomeDashboard
                  profile={campus.profile}
                  subjects={campus.subjects}
                  timetable={campus.timetable}
                  assignments={campus.assignments}
                  exams={campus.exams}
                  notifications={campus.notifications}
                  attendanceLogs={campus.attendanceLogs}
                  holidays={campus.holidays}
                  seeding={campus.seeding}
                  isPresetRecipient={campus.isPresetRecipient}
                  sharedPresetInfo={campus.sharedPresetInfo}
                  presetBusy={campus.presetBusy}
                  onApplySharedDefault={campus.applySharedDefault}
                  onLoadStarter={campus.loadStarterWorkspace}
                  onLogDailyAttendance={campus.logDailyAttendance}
                  onDeleteAttendanceLog={campus.deleteAttendanceLog}
                  onMarkHoliday={campus.markDayHoliday}
                  onUpdateHolidayReason={campus.updateHolidayReason}
                  onRemoveHoliday={campus.removeDayHoliday}
                  onUpdateTimetableSlot={campus.updateTimetableSlot}
                  onToggleAssignmentDone={(id, done) =>
                    campus.updateAssignmentStatus(id, done ? 'COMPLETED' : 'PENDING')
                  }
                  onNavigate={handleNavigate}
                  onAskTutor={handleAskTutor}
                />
              )}

              {activeSection === 'college' && (
                <CollegeHub
                  activeSubTab={collegeSubTab}
                  onChangeSubTab={setCollegeSubTab}
                  subjects={campus.subjects}
                  timetable={campus.timetable}
                  assignments={campus.assignments}
                  exams={campus.exams}
                  notes={campus.notes}
                  attendanceLogs={campus.attendanceLogs}
                  holidays={campus.holidays}
                  classesStartDate={campus.profile?.classesStartDate || DEFAULT_CLASSES_START_DATE}
                  onAddSubject={campus.addSubject}
                  onUpdateSubjectDetails={campus.updateSubjectDetails}
                  onMarkAttendance={campus.markSubjectAttendance}
                  onLogDailyAttendance={campus.logDailyAttendance}
                  onDeleteAttendanceLog={campus.deleteAttendanceLog}
                  onMarkHoliday={campus.markDayHoliday}
                  onUpdateHolidayReason={campus.updateHolidayReason}
                  onRemoveHoliday={campus.removeDayHoliday}
                  onDeleteSubject={campus.deleteSubject}
                  onAddTimetableSlot={campus.addTimetableSlot}
                  onUpdateTimetableSlot={campus.updateTimetableSlot}
                  onDeleteTimetableSlot={campus.deleteTimetableSlot}
                  onAddAssignment={campus.addAssignment}
                  onUpdateAssignment={campus.updateAssignment}
                  onAttachFileToAssignment={campus.attachFileToAssignment}
                  onUpdateAssignmentStatus={campus.updateAssignmentStatus}
                  onDeleteAssignment={campus.deleteAssignment}
                  onAddExam={campus.addExam}
                  onUpdateExam={campus.updateExam}
                  onUpdateExamPrepared={campus.updateExamPrepared}
                  onDeleteExam={campus.deleteExam}
                  onAddNote={campus.addNote}
                  onUpdateNote={campus.updateNote}
                  onAttachFileToNote={campus.attachFileToNote}
                  onDeleteNote={campus.deleteNote}
                  onResolveAttachment={campus.resolveAttachmentBlob}
                  onAskTutor={handleAskTutor}
                />
              )}

              {activeSection === 'tutor' && (
                <AiTutorView
                  profile={campus.profile}
                  subjects={campus.subjects}
                  messages={campus.aiChats}
                  prefillPrompt={tutorPrefill}
                  onClearPrefill={() => setTutorPrefill(null)}
                  onSaveMessage={campus.saveAiChatMessage}
                  onDeleteMessage={campus.deleteAiChatMessage}
                />
              )}

              {activeSection === 'progress' && (
                <ProgressView
                  profile={campus.profile}
                  subjects={campus.subjects}
                  assignments={campus.assignments}
                  exams={campus.exams}
                  roadmap={campus.roadmap}
                  onUpdateSubjectDetails={campus.updateSubjectDetails}
                  onAddMilestone={campus.addRoadmapMilestone}
                  onUpdateMilestone={campus.updateRoadmapMilestone}
                  onUpdateMilestoneStatus={campus.updateMilestoneStatus}
                  onDeleteMilestone={campus.deleteRoadmapMilestone}
                />
              )}

              {activeSection === 'profile' && (
                <ProfileView
                  profile={campus.profile}
                  subjects={campus.subjects}
                  timetable={campus.timetable}
                  notifications={campus.notifications}
                  isPresetPublisher={campus.isPresetPublisher}
                  isPresetRecipient={campus.isPresetRecipient}
                  sharedPresetInfo={campus.sharedPresetInfo}
                  presetBusy={campus.presetBusy}
                  onPublishDefault={campus.publishDefaultForRecipient}
                  onApplySharedDefault={campus.applySharedDefault}
                  onUpdateProfile={campus.updateProfile}
                  onUpdateGender={campus.updateStudentGender}
                  onCreateNotification={campus.createNotification}
                  onUpdateNotification={campus.updateNotification}
                  onMarkNotificationRead={campus.markNotificationRead}
                  onDeleteNotification={campus.deleteNotification}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-blue-600' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CampusOSWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}

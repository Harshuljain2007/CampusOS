import { BookOpen, Calculator, CalendarClock, GraduationCap, Sparkles, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function AuthGate() {
  const { signInWithGoogle, signingIn, authError } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
          CampusOS
        </span>
        <span className="text-sm text-slate-500 hidden sm:inline">
          B.Tech Artificial Intelligence &amp; Data Science
        </span>
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={signingIn}
          className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          {signingIn ? 'Signing in...' : 'Sign in'}
        </button>
      </header>

      <main className="max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-blue-600">
              Student Academic Operating System
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
              Command your semester, attendance, and AI study workflow.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Built for B.Tech AI &amp; Data Science students to track 75% attendance margins, plan weekly labs, manage assignments and exam prep, and study with a subject-aware Gemini AI Tutor synced across devices.
            </p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {authError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={signingIn}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <GraduationCap className="w-5 h-5" />
              <span>{signingIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <span className="text-xs text-slate-500">
              Synced via Firebase Auth &amp; Cloud Firestore
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-4 pt-6 border-t border-slate-200">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Calculator className="w-4 h-4 text-blue-600" />
                <span>75% Bunk Calculator</span>
              </div>
              <p className="text-xs text-slate-500">
                Exact safe-to-skip &amp; recovery class counts per subject.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <CalendarClock className="w-4 h-4 text-blue-600" />
                <span>Timetable &amp; Exams</span>
              </div>
              <p className="text-xs text-slate-500">
                Daily class schedule, deadline queue, and exam readiness.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>Gemini AI Tutor</span>
              </div>
              <p className="text-xs text-slate-500">
                Subject-aware explanations, practice quizzes, and study plans.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <BookOpen className="w-4 h-4 text-blue-600" />
                <span>AI &amp; DS Roadmap</span>
              </div>
              <p className="text-xs text-slate-500">
                Track ML, Deep Learning, and MLOps milestones plus SGPA.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 flex">
          <div className="w-full bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
            <div className="relative h-64 sm:h-80 lg:h-full min-h-[260px] bg-slate-100">
              <img
                src="/src/assets/images/ai_study_banner_1796715325457.jpg"
                alt="CampusOS neural network and data grid illustration"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex flex-col justify-end p-6 text-white">
                <p className="text-xs font-medium text-blue-200">
                  Web &amp; Android Companion Ready
                </p>
                <p className="text-lg font-semibold mt-1">
                  One unified student workspace backed by real-time Firestore sync.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-6 py-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <span>CampusOS Academic Workspace</span>
        <span>Private student-owned Firestore storage</span>
      </footer>
    </div>
  );
}

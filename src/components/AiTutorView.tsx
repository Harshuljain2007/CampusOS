import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Send, Sparkles, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { parseApiJson } from '../lib/apiClient';
import { AiChatMessage, StudentProfile, Subject } from '../types/campus';

type TutorMode = 'EXPLAIN' | 'QUIZ' | 'SUMMARY' | 'SOLVE';

interface AiTutorViewProps {
  profile: StudentProfile | null;
  subjects: Subject[];
  messages: AiChatMessage[];
  prefillPrompt: { prompt: string; subjectContext: string } | null;
  onClearPrefill: () => void;
  onSaveMessage: (role: 'user' | 'assistant', subjectContext: string, content: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
}

const STARTER_PROMPTS = [
  {
    label: 'Transformer Self-Attention',
    subject: 'Deep Learning & Neural Nets',
    prompt: 'Derive the scaled dot-product attention equation and explain why we divide by sqrt(d_k).',
  },
  {
    label: 'Bias-Variance Tradeoff',
    subject: 'Machine Learning',
    prompt: 'Explain the Bias-Variance decomposition and how bagging vs boosting reduces each component.',
  },
  {
    label: 'B+ Tree vs Hash Index',
    subject: 'Database & Vector Systems',
    prompt: 'Compare B+ Tree indexes against Hash indexes for range queries and vector metadata filtering.',
  },
  {
    label: 'PCA & Eigenvalues',
    subject: 'Probability & Linear Algebra',
    prompt: 'Walk through how covariance matrix eigenvectors give principal components in PCA.',
  },
];

function FormattedTutorText({ text }: { text: string }) {
  const segments = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {segments.map((segment, index) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const inner = segment.slice(3, -3).replace(/^[a-zA-Z0-9_+-]+\n/, '');
          return (
            <pre
              key={index}
              className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto"
            >
              <code>{inner}</code>
            </pre>
          );
        }

        const lines = segment.split('\n');
        return (
          <div key={index} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={lIdx} className="text-sm font-bold text-slate-900 pt-1">
                    {trimmed.slice(4)}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={lIdx} className="text-base font-bold text-slate-900 pt-1">
                    {trimmed.slice(3)}
                  </h3>
                );
              }
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="text-blue-600 font-bold mt-0.5">&bull;</span>
                    <span className="text-slate-700">{trimmed.slice(2)}</span>
                  </div>
                );
              }
              return (
                <p key={lIdx} className="text-slate-700">
                  {trimmed}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function AiTutorView({
  profile,
  subjects,
  messages,
  prefillPrompt,
  onClearPrefill,
  onSaveMessage,
  onDeleteMessage,
}: AiTutorViewProps) {
  const { getIdToken } = useAuth();
  const [subjectContext, setSubjectContext] = useState('B.Tech AI & Data Science (General)');
  const [mode, setMode] = useState<TutorMode>('EXPLAIN');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<{ subject: string; content: string } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt.prompt);
      if (prefillPrompt.subjectContext) {
        setSubjectContext(prefillPrompt.subjectContext);
      }
      onClearPrefill();
    }
  }, [prefillPrompt, onClearPrefill]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendPrompt = async (promptText: string, overrideSubject?: string) => {
    const clean = promptText.trim();
    if (!clean || sending) return;
    const activeSubject = overrideSubject || subjectContext;

    setError(null);
    setSending(true);
    setPendingPrompt({ subject: activeSubject, content: clean });
    setInput('');

    try {
      const token = await getIdToken();
      const studentSummary = profile
        ? `${profile.branch}, Semester ${profile.semester}, Target Attendance ${profile.targetAttendance}%`
        : '';

      const resp = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: clean,
          subjectContext: activeSubject,
          mode,
          studentSummary,
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await parseApiJson<{ reply?: string; error?: string }>(resp);
      if (!resp.ok || !data.reply) {
        throw new Error(data.error || 'Failed to get response from Gemini AI Tutor.');
      }

      await onSaveMessage('user', activeSubject, clean);
      await onSaveMessage('assistant', activeSubject, data.reply);
    } catch (err) {
      setInput(clean);
      setError(err instanceof Error ? err.message : 'Unable to reach AI Tutor.');
    } finally {
      setPendingPrompt(null);
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleClearChat = async () => {
    for (const msg of messages) {
      await onDeleteMessage(msg.id);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Gemini AI Tutor
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Subject-aware explanations, problem solving, practice quizzes, and exam summaries.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClearChat}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
          <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
          <span className="shrink-0">Subject:</span>
          <select
            value={subjectContext}
            onChange={(e) => setSubjectContext(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 max-w-[240px]"
          >
            <option value="B.Tech AI & Data Science (General)">General AI &amp; DS</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.name}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'EXPLAIN', label: 'Explain' },
              { id: 'SOLVE', label: 'Solve Step-by-Step' },
              { id: 'QUIZ', label: 'Practice Quiz' },
              { id: 'SUMMARY', label: 'Exam Notes' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Conversation Viewport */}
      <div className="bg-white border border-slate-200 rounded-2xl flex flex-col min-h-[420px] max-h-[62vh]">
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="py-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-100">
                <img
                  src="/src/assets/images/ai_study_banner_1796715325457.jpg"
                  alt="AI Tutor study visualization"
                  referrerPolicy="no-referrer"
                  className="w-24 h-16 rounded-xl object-cover shrink-0 border border-slate-200"
                />
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Start a focused AI &amp; Data Science study session
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pick a prompt below or ask any question about ML algorithms, PyTorch, probability, or SQL.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => {
                      setSubjectContext(starter.subject);
                      void sendPrompt(starter.prompt, starter.subject);
                    }}
                    className="text-left p-4 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition-colors space-y-1 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-blue-600">{starter.subject}</div>
                    <div className="text-sm font-semibold text-slate-900">{starter.label}</div>
                    <p className="text-xs text-slate-500 line-clamp-2">{starter.prompt}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className="text-[11px] font-medium text-slate-400 mb-1">
                  {msg.role === 'user' ? 'You' : 'CampusOS AI Tutor'} · {msg.subjectContext}
                </div>
                <div
                  className={`max-w-3xl rounded-2xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-slate-900 text-white text-sm leading-relaxed'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <FormattedTutorText text={msg.content} />
                  )}
                </div>
              </div>
            ))
          )}

          {pendingPrompt && (
            <div className="flex flex-col items-end">
              <div className="text-[11px] font-medium text-slate-400 mb-1">
                You · {pendingPrompt.subject}
              </div>
              <div className="max-w-3xl rounded-2xl px-4 py-3 bg-slate-900 text-white text-sm leading-relaxed">
                <p className="whitespace-pre-wrap">{pendingPrompt.content}</p>
              </div>
            </div>
          )}

          {sending && (
            <div className="flex items-start gap-2.5 text-xs text-slate-500">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>Generating structured response...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Prompt Input */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-slate-200 flex items-end gap-3"
        >
          <textarea
            rows={2}
            maxLength={4000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            placeholder={`Ask about ${subjectContext}...`}
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}

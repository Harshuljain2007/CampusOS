import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
}

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
}

function getFirebaseApiKey(): string | null {
  if (process.env.FIREBASE_WEB_API_KEY) return process.env.FIREBASE_WEB_API_KEY;
  if (process.env.VITE_FIREBASE_API_KEY) return process.env.VITE_FIREBASE_API_KEY;

  try {
    const req = createRequire(import.meta.url);
    const loaded = req('../../firebase-applet-config.json') as FirebaseAppletConfig;
    if (loaded?.apiKey) return loaded.apiKey;
  } catch {
    // Fallback to fs read below
  }

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
      if (parsed?.apiKey) return parsed.apiKey;
    }
  } catch {
    return null;
  }

  return null;
}

async function verifyFirebaseBearerToken(
  rawAuthHeader: string | string[] | undefined
): Promise<{ uid: string; email?: string } | null> {
  const authHeader = Array.isArray(rawAuthHeader) ? rawAuthHeader[0] : rawAuthHeader;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  const apiKey = getFirebaseApiKey();
  if (!idToken || idToken.length > 4096 || !apiKey) {
    return null;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return null;
    }
    const payload = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId || !user.emailVerified) {
      return null;
    }
    return { uid: user.localId, email: user.email };
  } catch {
    return null;
  }
}

interface ChatTurnInput {
  role: string;
  content: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!verifiedUser) {
    res.status(401).json({
      error: 'Authentication required. Please sign in with a verified Google account.',
    });
    return;
  }

  const apiKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is missing in your hosting Environment Variables. Add GEMINI_API_KEY in Vercel Settings > Environment Variables and redeploy.',
    });
    return;
  }

  let parsedBody: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    parsedBody = req.body as Record<string, unknown>;
  }

  const message = parsedBody.message;
  if (typeof message !== 'string' || message.trim().length === 0 || message.length > 4000) {
    res.status(400).json({ error: 'Prompt message must be between 1 and 4000 characters.' });
    return;
  }

  const subjectContext =
    typeof parsedBody.subjectContext === 'string' && parsedBody.subjectContext.trim().length > 0
      ? parsedBody.subjectContext.trim().slice(0, 100)
      : 'B.Tech AI & Data Science (General)';

  const allowedModes = ['EXPLAIN', 'QUIZ', 'SUMMARY', 'SOLVE'];
  const mode =
    typeof parsedBody.mode === 'string' && allowedModes.includes(parsedBody.mode)
      ? parsedBody.mode
      : 'EXPLAIN';

  const studentSummary =
    typeof parsedBody.studentSummary === 'string' ? parsedBody.studentSummary.slice(0, 800) : '';

  const historyItems: ChatTurnInput[] = Array.isArray(parsedBody.history)
    ? parsedBody.history
        .slice(-10)
        .filter(
          (item): item is ChatTurnInput =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as ChatTurnInput).role === 'user' || (item as ChatTurnInput).role === 'assistant') &&
            typeof (item as ChatTurnInput).content === 'string' &&
            (item as ChatTurnInput).content.trim().length > 0 &&
            (item as ChatTurnInput).content.length <= 4000
        )
    : [];

  const modeDirectives: Record<string, string> = {
    EXPLAIN:
      'Give a crystal-clear, structured university-level explanation with intuition, key equations/algorithms, and a concise Python or mathematical example where relevant.',
    QUIZ: 'Create 4 targeted practice questions (mix of conceptual and numerical/coding) with hidden-style answer keys at the bottom so the student can test themselves.',
    SUMMARY:
      'Produce concise, exam-ready revision notes organized by core definitions, formulas, edge cases, and high-yield viva questions.',
    SOLVE:
      'Walk through the problem step-by-step, stating assumptions, intermediate derivations, complexity/math check, and final conclusion.',
  };

  const systemInstruction = [
    'You are the CampusOS AI Tutor for a B.Tech Artificial Intelligence & Data Science undergraduate student.',
    `Active Subject Context: ${subjectContext}.`,
    `Tutor Mode: ${mode} — ${modeDirectives[mode]}`,
    studentSummary ? `Student Academic Context: ${studentSummary}` : '',
    'Keep formatting clean with crisp Markdown headings, bullet lists, and fenced code blocks when showing Python/SQL/math. Be accurate, concise, and encouraging without filler.',
  ]
    .filter(Boolean)
    .join('\n');

  const conversationTranscript = historyItems
    .map((h) => `${h.role === 'user' ? 'Student' : 'Tutor'}: ${h.content}`)
    .join('\n\n');

  const fullPrompt = conversationTranscript
    ? `Previous Conversation:\n${conversationTranscript}\n\nStudent: ${message.trim()}`
    : message.trim();

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      res.status(502).json({ error: 'No response generated by the tutor model.' });
      return;
    }

    res.status(200).json({ reply: text, subjectContext, mode });
  } catch (err) {
    console.error('Gemini AI Tutor error:', err);
    const errMsg = err instanceof Error ? err.message : 'Failed to reach Gemini AI Tutor.';
    res.status(500).json({ error: errMsg });
  }
}

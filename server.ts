import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
}

let firebaseConfig: FirebaseAppletConfig | null = null;
try {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
  }
} catch (err) {
  console.error('Failed to load firebase-applet-config.json:', err);
}

const serverGeminiKey =
  process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;

const ai = new GoogleGenAI({
  apiKey: serverGeminiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<{ uid: string; email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096 || !firebaseConfig?.apiKey) {
    return null;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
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

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'campusos' });
});

app.post('/api/ai/tutor', async (req, res) => {
  const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!verifiedUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in with a verified Google account.' });
    return;
  }

  if (!serverGeminiKey) {
    res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
    return;
  }

  const body = req.body as {
    message?: unknown;
    subjectContext?: unknown;
    mode?: unknown;
    history?: unknown;
    studentSummary?: unknown;
  };

  if (typeof body.message !== 'string' || body.message.trim().length === 0 || body.message.length > 4000) {
    res.status(400).json({ error: 'Prompt message must be between 1 and 4000 characters.' });
    return;
  }

  const subjectContext =
    typeof body.subjectContext === 'string' && body.subjectContext.trim().length > 0
      ? body.subjectContext.trim().slice(0, 100)
      : 'B.Tech AI & Data Science (General)';

  const allowedModes = ['EXPLAIN', 'QUIZ', 'SUMMARY', 'SOLVE'];
  const mode = typeof body.mode === 'string' && allowedModes.includes(body.mode) ? body.mode : 'EXPLAIN';

  const studentSummary =
    typeof body.studentSummary === 'string' ? body.studentSummary.slice(0, 800) : '';

  const historyItems: ChatTurnInput[] = Array.isArray(body.history)
    ? body.history
        .slice(-10)
        .filter(
          (item): item is ChatTurnInput =>
            Boolean(item) &&
            typeof item === 'object' &&
            (item.role === 'user' || item.role === 'assistant') &&
            typeof item.content === 'string' &&
            item.content.trim().length > 0 &&
            item.content.length <= 4000
        )
    : [];

  const modeDirectives: Record<string, string> = {
    EXPLAIN: 'Give a crystal-clear, structured university-level explanation with intuition, key equations/algorithms, and a concise Python or mathematical example where relevant.',
    QUIZ: 'Create 4 targeted practice questions (mix of conceptual and numerical/coding) with hidden-style answer keys at the bottom so the student can test themselves.',
    SUMMARY: 'Produce concise, exam-ready revision notes organized by core definitions, formulas, edge cases, and high-yield viva questions.',
    SOLVE: 'Walk through the problem step-by-step, stating assumptions, intermediate derivations, complexity/math check, and final conclusion.',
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
    ? `Previous Conversation:\n${conversationTranscript}\n\nStudent: ${body.message.trim()}`
    : body.message.trim();

  try {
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

    res.json({ reply: text, subjectContext, mode });
  } catch (err) {
    console.error('Gemini AI Tutor error:', err);
    const message = err instanceof Error ? err.message : 'Failed to reach Gemini AI Tutor.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/study-plan', async (req, res) => {
  const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!verifiedUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  if (!serverGeminiKey) {
    res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
    return;
  }

  const body = req.body as { subjectName?: unknown; topic?: unknown; daysRemaining?: unknown };
  const subjectName = typeof body.subjectName === 'string' ? body.subjectName.trim().slice(0, 100) : '';
  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 500) : '';
  const daysRemaining =
    typeof body.daysRemaining === 'number' && Number.isFinite(body.daysRemaining)
      ? Math.max(1, Math.min(60, Math.round(body.daysRemaining)))
      : 7;

  if (!subjectName || !topic) {
    res.status(400).json({ error: 'Subject name and syllabus topic are required.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Create a focused ${daysRemaining}-day exam prep checklist (max 5 concrete study blocks) for a B.Tech AI & Data Science exam in "${subjectName}" covering: ${topic}.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            focusStrategy: {
              type: Type.STRING,
              description: 'One concise sentence summarizing the study approach.',
            },
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayRange: { type: Type.STRING },
                  title: { type: Type.STRING },
                  actionItem: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch (err) {
    console.error('Gemini study-plan error:', err);
    const message = err instanceof Error ? err.message : 'Failed to generate study plan.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusOS server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

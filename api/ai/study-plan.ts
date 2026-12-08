import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';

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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const verifiedUser = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!verifiedUser) {
    res.status(401).json({ error: 'Authentication required.' });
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

  const subjectName =
    typeof parsedBody.subjectName === 'string' ? parsedBody.subjectName.trim().slice(0, 100) : '';
  const topic = typeof parsedBody.topic === 'string' ? parsedBody.topic.trim().slice(0, 500) : '';
  const daysRemaining =
    typeof parsedBody.daysRemaining === 'number' && Number.isFinite(parsedBody.daysRemaining)
      ? Math.max(1, Math.min(60, Math.round(parsedBody.daysRemaining)))
      : 7;

  if (!subjectName || !topic) {
    res.status(400).json({ error: 'Subject name and syllabus topic are required.' });
    return;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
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
    res.status(200).json(parsed);
  } catch (err) {
    console.error('Gemini study-plan error:', err);
    const message = err instanceof Error ? err.message : 'Failed to generate study plan.';
    res.status(500).json({ error: message });
  }
}

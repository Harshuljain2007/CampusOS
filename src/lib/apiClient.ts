export async function parseApiJson<T>(resp: Response): Promise<T> {
  const raw = await resp.text();
  if (!raw.trim()) {
    if (!resp.ok) {
      throw new Error(`Server returned HTTP ${resp.status} with an empty response.`);
    }
    return {} as T;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    if (resp.status === 404) {
      throw new Error(
        'AI API route (/api/ai/*) was not found (404). Redeploy with the /api serverless functions and configure GEMINI_API_KEY in project environment variables.'
      );
    }
    throw new Error(
      `Unexpected non-JSON response from server (HTTP ${resp.status}): ${raw.slice(0, 120)}`
    );
  }
}

import { metric } from '@vercel/functions';

declare const process: {
  env: Record<string, string | undefined>;
};

interface CoachRequestBody {
  fenAfter?: string;
  pgn?: string;
  moveSan?: string;
  quality?: string;
  topLinesBefore?: string;
  topLinesAfter?: string;
  activeLabTitle?: string;
  activeLabSubtitle?: string;
}

function getServerGeminiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 10 ? trimmed : null;
}

export async function GET(): Promise<Response> {
  const configured = getServerGeminiKey() !== null;
  return Response.json(
    { configured },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const apiKey = getServerGeminiKey();

  if (!apiKey) {
    metric('coach.ai_analysis', 1, { outcome: 'unconfigured' });
    return Response.json(
      { ok: false, configured: false },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  let body: CoachRequestBody;
  try {
    body = (await request.json()) as CoachRequestBody;
  } catch {
    metric('coach.ai_analysis', 1, { outcome: 'bad_request' });
    return Response.json(
      { ok: false, error: 'Invalid JSON payload' },
      { status: 400 },
    );
  }

  const fenAfter = String(body.fenAfter ?? '').slice(0, 140);
  const moveSan = String(body.moveSan ?? '').slice(0, 16);
  if (!fenAfter || !moveSan) {
    metric('coach.ai_analysis', 1, { outcome: 'bad_request' });
    return Response.json(
      { ok: false, error: 'Missing fenAfter or moveSan' },
      { status: 400 },
    );
  }

  const pgn = String(body.pgn ?? '').slice(-1200);
  const quality = String(body.quality ?? 'good').slice(0, 24);
  const topLinesBefore = String(body.topLinesBefore ?? '').slice(0, 300);
  const topLinesAfter = String(body.topLinesAfter ?? '').slice(0, 300);
  const activeLabTitle = String(body.activeLabTitle ?? '').slice(0, 80);
  const activeLabSubtitle = String(body.activeLabSubtitle ?? '').slice(0, 140);

  const prompt = [
    'You are an encouraging, sharp chess coach mentoring an intermediate-beginner player (~1000-1400 Elo).',
    `Current FEN (after move ${moveSan}): ${fenAfter}`,
    `PGN history: ${pgn || '(opening move)'}`,
    `Player just played: ${moveSan} (quality: ${quality})`,
    `Top 2 Stockfish lines BEFORE move: ${topLinesBefore || 'N/A'}`,
    `Top 2 Stockfish lines AFTER move: ${topLinesAfter || 'N/A'}`,
    activeLabTitle
      ? `Active Strategy Lab: ${activeLabTitle}${activeLabSubtitle ? ` (${activeLabSubtitle})` : ''}`
      : '',
    'Respond ONLY with compact JSON: {"title":"<=40 chars","summary":"1-2 crisp sentences explaining WHY the move works or fails (center, king safety, piece activity, weak squares, tactics)","detail":"1 short actionable coaching tip or follow-up idea"}',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 220,
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    if (!geminiRes.ok) {
      console.error(
        '[api/coach] Gemini upstream returned non-OK status:',
        geminiRes.status,
      );
      metric('coach.ai_analysis', 1, { outcome: 'upstream_error' });
      return Response.json(
        { ok: false, configured: true },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const data = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      metric('coach.ai_analysis', 1, { outcome: 'empty_response' });
      return Response.json(
        { ok: false, configured: true },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const parsed = JSON.parse(rawText) as {
      title?: string;
      summary?: string;
      detail?: string;
    };

    if (!parsed.summary || typeof parsed.summary !== 'string') {
      metric('coach.ai_analysis', 1, { outcome: 'parse_error' });
      return Response.json(
        { ok: false, configured: true },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    metric('coach.ai_analysis', 1, { outcome: 'success' });
    return Response.json(
      {
        ok: true,
        configured: true,
        title: typeof parsed.title === 'string' ? parsed.title.trim() : undefined,
        summary: parsed.summary.trim(),
        detail:
          typeof parsed.detail === 'string' ? parsed.detail.trim() : undefined,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    console.error(
      '[api/coach] Unexpected error calling Gemini:',
      error instanceof Error ? error.message : 'unknown error',
    );
    metric('coach.ai_analysis', 1, { outcome: 'error' });
    return Response.json(
      { ok: false, configured: true },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  } finally {
    metric('coach.ai_duration_ms', Math.round(performance.now() - startedAt));
  }
}

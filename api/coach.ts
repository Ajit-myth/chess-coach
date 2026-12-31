import { metric } from '@vercel/functions';

declare const process: {
  env: Record<string, string | undefined>;
};

interface CoachRequestBody {
  mode?: 'move' | 'blunder' | 'kibitz';
  fenAfter?: string;
  pgn?: string;
  moveSan?: string;
  quality?: string;
  topLinesBefore?: string;
  topLinesAfter?: string;
  activeLabTitle?: string;
  activeLabSubtitle?: string;
  // Structured blunder & kibitz mode fields
  fenBefore?: string;
  userColor?: 'w' | 'b';
  playedMove?: string;
  actualMove?: string;
  evalAfter?: string;
  bestMove?: string;
  pvLine?: string[];
  evalSwing?: number;
  event?: string;
  players?: string;
  strategicTheme?: string;
  context?: {
    opponentName?: string;
    timeControl?: string;
    detectedMotif?: string;
  };
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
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

  const isBlunderMode = body.mode === 'blunder';
  const isKibitzMode = body.mode === 'kibitz';
  let prompt = '';

  if (isKibitzMode) {
    const fenBefore = String(body.fenBefore ?? '').slice(0, 140).trim();
    const actualMove = String(body.actualMove ?? '').slice(0, 16).trim();
    const bestMove = String(body.bestMove ?? '').slice(0, 16).trim();
    const playedMove = String(body.playedMove ?? '').slice(0, 16).trim();

    if (!fenBefore || !actualMove || !bestMove) {
      metric('coach.ai_analysis', 1, { outcome: 'bad_request' });
      return Response.json(
        { ok: false, error: 'Missing fenBefore, actualMove, or bestMove' },
        { status: 400 },
      );
    }

    const sideLabel = body.userColor === 'b' ? 'Black' : 'White';
    const event = String(body.event ?? '').slice(0, 80).trim();
    const players = String(body.players ?? '').slice(0, 80).trim();
    const theme = String(body.strategicTheme ?? '').slice(0, 60).trim();

    prompt = [
      'You are a sharp, encouraging human Grandmaster chess coach.',
      event || players ? `Game: ${event}${players ? ` — ${players}` : ''}` : '',
      `FEN: ${fenBefore} (${sideLabel} to move)`,
      `Real GM move: ${actualMove} | Stockfish #1 move: ${bestMove}${playedMove ? ` | User guess: ${playedMove}` : ''}`,
      theme ? `Strategic theme: ${theme}` : '',
      'In exactly 3 concise sentences, explain why a human under clock pressure finds the real GM move more natural than Stockfish’s line (or why both converge here if the moves match), and briefly compare the user’s guess.',
      'Respond ONLY with valid JSON: {"explanation":"3 concise sentences"}',
    ]
      .filter(Boolean)
      .join('\n');
  } else if (isBlunderMode) {
    const fenBefore = String(body.fenBefore ?? '').slice(0, 140).trim();
    const playedMove = String(body.playedMove ?? '').slice(0, 16).trim();
    const bestMove = String(body.bestMove ?? '').slice(0, 16).trim();

    if (!fenBefore || !playedMove || !bestMove) {
      metric('coach.ai_analysis', 1, { outcome: 'bad_request' });
      return Response.json(
        { ok: false, error: 'Missing fenBefore, playedMove, or bestMove' },
        { status: 400 },
      );
    }

    const userColorLabel = body.userColor === 'b' ? 'Black' : 'White';
    const evalAfter = String(body.evalAfter ?? '').slice(0, 20).trim();
    const pvLine = Array.isArray(body.pvLine)
      ? body.pvLine
          .slice(0, 4)
          .map((m) => String(m).slice(0, 16).trim())
          .filter(Boolean)
          .join(' ')
      : '';
    const evalSwingRaw = Number(body.evalSwing ?? 0);
    const evalSwing = Number.isFinite(evalSwingRaw)
      ? Math.max(0, Math.min(2000, Math.round(evalSwingRaw)))
      : 0;
    const swingPawns = (evalSwing / 100).toFixed(1);

    const ctxOpponent = String(body.context?.opponentName ?? '')
      .slice(0, 60)
      .trim();
    const ctxTime = String(body.context?.timeControl ?? '')
      .slice(0, 40)
      .trim();
    const ctxMotif = String(body.context?.detectedMotif ?? '')
      .slice(0, 50)
      .trim();
    const contextParts = [
      ctxOpponent ? `Opponent: ${ctxOpponent}` : '',
      ctxTime ? `Time control: ${ctxTime}` : '',
      ctxMotif ? `Auto-detected motif hint: ${ctxMotif}` : '',
    ].filter(Boolean);

    prompt = [
      'You are an encouraging, sharp human Grandmaster chess coach reviewing a mistake with an improving club player (~1000-1400 Elo).',
      'Explain chess ideas like a strong human talking across the board — avoid robotic engine dumps (do NOT write raw numbers like "0.00 to -3.45" unless framing momentum briefly).',
      '',
      `Position FEN (right BEFORE the blunder): ${fenBefore}`,
      `Player side: ${userColorLabel}`,
      `Played move (mistake/blunder): ${playedMove}${evalAfter ? ` (eval after: ${evalAfter})` : ''}`,
      `Stockfish #1 best move: ${bestMove}`,
      pvLine ? `Top continuation (3-4 plies): ${pvLine}` : '',
      `Approximate momentum swing lost: ${evalSwing} cp (~${swingPawns} pawns)`,
      contextParts.length > 0 ? `Game context: ${contextParts.join(' · ')}` : '',
      '',
      'Respond ONLY with valid JSON matching this exact schema (no markdown fences, no extra keys):',
      '{',
      '  "headline": "Short punchy 4-7 word takeaway (e.g., \'Leaving the back rank unguarded\')",',
      '  "whatWentWrong": "2 concise sentences explaining why the played move is a human mistake in plain English (what piece is overloaded, what square weakened, or what tactic it walked into).",',
      '  "theWinningIdea": "2 concise sentences explaining the strategic or tactical idea behind the best move — why a strong human would spot it.",',
      '  "ruleOfThumb": "One memorable mental checklist question to ask before moving in similar positions next time.",',
      '  "motifTag": "Short tag such as Fork, Pin, Back Rank, Overloaded Piece, King Safety, Piece Activity, Pawn Structure, or Endgame Opposition"',
      '}',
    ].join('\n');
  } else {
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

    prompt = [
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
  }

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
            maxOutputTokens: isBlunderMode ? 320 : 220,
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    if (geminiRes.status === 429) {
      metric('coach.ai_analysis', 1, { outcome: 'rate_limited' });
      return Response.json(
        { ok: false, configured: true, rateLimited: true },
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      );
    }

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

    const cleanedText = stripJsonCodeFence(rawText);

    if (isKibitzMode) {
      const parsed = JSON.parse(cleanedText) as { explanation?: unknown };
      const explanation =
        typeof parsed.explanation === 'string'
          ? parsed.explanation.trim()
          : '';
      if (!explanation) {
        metric('coach.ai_analysis', 1, { outcome: 'parse_error' });
        return Response.json(
          { ok: false, configured: true },
          { status: 502, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      metric('coach.ai_analysis', 1, { outcome: 'success' });
      return Response.json(
        { ok: true, configured: true, explanation },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (isBlunderMode) {
      const parsed = JSON.parse(cleanedText) as {
        headline?: unknown;
        whatWentWrong?: unknown;
        theWinningIdea?: unknown;
        ruleOfThumb?: unknown;
        motifTag?: unknown;
      };

      const headline =
        typeof parsed.headline === 'string' ? parsed.headline.trim() : '';
      const whatWentWrong =
        typeof parsed.whatWentWrong === 'string'
          ? parsed.whatWentWrong.trim()
          : '';
      const theWinningIdea =
        typeof parsed.theWinningIdea === 'string'
          ? parsed.theWinningIdea.trim()
          : '';
      const ruleOfThumb =
        typeof parsed.ruleOfThumb === 'string' ? parsed.ruleOfThumb.trim() : '';
      const motifTag =
        typeof parsed.motifTag === 'string' ? parsed.motifTag.trim() : '';

      if (!headline || !whatWentWrong || !theWinningIdea || !ruleOfThumb) {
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
          coaching: {
            headline,
            whatWentWrong,
            theWinningIdea,
            ruleOfThumb,
            motifTag: motifTag || 'Tactical Alertness',
          },
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'no-store' },
        },
      );
    }

    const parsed = JSON.parse(cleanedText) as {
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

import { NextResponse } from "next/server";
import { resolveIngestWorkspace } from "@/lib/auth";
import { ensureSchema, getSql } from "@/lib/db";
import type { CardMetrics, Cohort, DeckType, FrameItem } from "@/lib/types";

interface IngestFrameInput {
  label: string;
  key?: string;
  b64?: string;
  url?: string;
}

interface IngestCardInput {
  id?: string;
  deck_type: DeckType;
  deck_date?: string;
  rank: number;
  post_id?: string | null;
  handle?: string | null;
  hook_category?: string | null;
  style?: string | null;
  headline: string;
  subhead?: string | null;
  artifact_ref?: string | null;
  next_beat?: string | null;
  tony_remix?: string | null;
  beats?: string[];
  proof_to_grab?: string | null;
  shooting_note?: string | null;
  source_url?: string | null;
  metrics?: CardMetrics;
  frames_b64?: IngestFrameInput[];
  frames?: FrameItem[];
}

interface IngestBody {
  workspace_id?: string;
  cohort: Cohort;
  deck_date: string;
  cards: IngestCardInput[];
}

export async function POST(req: Request) {
  const ws = await resolveIngestWorkspace(req);
  if (!ws) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: IngestBody;
  try {
    body = (await req.json()) as IngestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Always scope ingest to the authenticated workspace; ignore any client-supplied workspace_id.
  const workspaceId = ws.id;
  const cohort: Cohort = body.cohort === "broad" ? "broad" : "builder";
  const deckDate = String(body.deck_date || "").trim();
  const cards = Array.isArray(body.cards) ? body.cards : [];

  if (!deckDate || cards.length === 0) {
    return NextResponse.json({ error: "deck_date and non-empty cards array required" }, { status: 400 });
  }

  await ensureSchema();
  const sql = getSql();

  const mutedRows = await sql`
    SELECT handle FROM muted_creators WHERE workspace_id = ${workspaceId}
  `;
  const mutedSet = new Set(mutedRows.map((r) => String(r.handle).toLowerCase()));

  let inserted = 0;
  let updated = 0;
  let autoMuted = 0;
  let skippedDecided = 0;

  for (const item of cards) {
    const deckType: DeckType = item.deck_type === "daily" ? "daily" : "breakout";
    const cDate = String(item.deck_date || deckDate);
    const rank = Number(item.rank || 0);
    const postId = item.post_id ? String(item.post_id) : null;
    const handleClean = item.handle ? String(item.handle).replace(/^@/, "").trim().toLowerCase() : null;

    const baseCardId =
      deckType === "breakout" && postId
        ? `breakout:${cohort}:${postId}`
        : `daily:${cohort}:${cDate}:${rank}`;

    let cardId: string;
    if (workspaceId === "tony") {
      if (item.id) {
        const candidateId = String(item.id).trim();
        const ownerRows = await sql`
          SELECT workspace_id FROM cards WHERE id = ${candidateId} LIMIT 1
        `;
        if (ownerRows.length > 0 && String(ownerRows[0].workspace_id) !== workspaceId) {
          cardId = `${workspaceId}:${candidateId}`;
        } else {
          cardId = candidateId;
        }
      } else {
        cardId = baseCardId;
      }
    } else {
      const rawId = item.id ? String(item.id).trim() : baseCardId;
      cardId = rawId.startsWith(`${workspaceId}:`) ? rawId : `${workspaceId}:${rawId}`;
    }

    const framesOut: FrameItem[] = [];
    if (Array.isArray(item.frames_b64) && item.frames_b64.length > 0) {
      for (let i = 0; i < item.frames_b64.length; i += 1) {
        const f = item.frames_b64[i];
        const rawKey = f.key
          ? workspaceId === "tony" || f.key.startsWith(`${workspaceId}_`)
            ? f.key
            : `${workspaceId}_${f.key}`
          : `${cardId.replace(/[^a-zA-Z0-9._-]/g, "_")}_${i}`;
        const safeKey = rawKey.replace(/[^a-zA-Z0-9._-]/g, "_");
        if (f.b64) {
          const buf = Buffer.from(f.b64, "base64");
          await sql`
            INSERT INTO card_media (media_key, content_type, data)
            VALUES (${safeKey}, 'image/jpeg', ${buf})
            ON CONFLICT (media_key) DO NOTHING
          `;
          framesOut.push({ label: f.label || `${i}`, url: `/api/media/${safeKey}` });
        } else if (f.url) {
          framesOut.push({ label: f.label || `${i}`, url: f.url });
        }
      }
    } else if (Array.isArray(item.frames)) {
      for (const f of item.frames) {
        if (f?.url) framesOut.push({ label: f.label || "", url: f.url });
      }
    }

    const existing = await sql`
      SELECT id, status FROM cards WHERE id = ${cardId} AND workspace_id = ${workspaceId} LIMIT 1
    `;

    const isMuted = Boolean(handleClean && mutedSet.has(handleClean));
    const initStatus = isMuted ? "killed" : "inbox";
    const initKillReason = isMuted ? "muted_creator" : null;

    const beatsJson = JSON.stringify(Array.isArray(item.beats) ? item.beats : []);
    const metricsJson = JSON.stringify(item.metrics && typeof item.metrics === "object" ? item.metrics : {});
    const framesJson = JSON.stringify(framesOut);

    if (existing.length === 0) {
      await sql`
        INSERT INTO cards (
          id, workspace_id, cohort, deck_type, deck_date, rank,
          post_id, handle, hook_category, style,
          headline, subhead, artifact_ref, next_beat, tony_remix,
          beats_json, proof_to_grab, shooting_note, source_url,
          metrics_json, frames_json, status, kill_reason, decided_at
        ) VALUES (
          ${cardId}, ${workspaceId}, ${cohort}, ${deckType}, ${cDate}, ${rank},
          ${postId}, ${handleClean}, ${item.hook_category || null}, ${item.style || null},
          ${item.headline}, ${item.subhead || null}, ${item.artifact_ref || null},
          ${item.next_beat || null}, ${item.tony_remix || null},
          ${beatsJson}::jsonb, ${item.proof_to_grab || null}, ${item.shooting_note || null}, ${item.source_url || null},
          ${metricsJson}::jsonb, ${framesJson}::jsonb,
          ${initStatus}, ${initKillReason}, ${isMuted ? new Date().toISOString() : null}
        )
      `;
      inserted += 1;
      if (isMuted) autoMuted += 1;
    } else {
      const prevStatus = String(existing[0].status || "inbox");
      if (prevStatus !== "inbox") skippedDecided += 1;
      // Never overwrite status, kill_reason, user_note, tags_json, or decided_at!
      await sql`
        UPDATE cards
        SET
          deck_date = ${cDate},
          rank = ${rank},
          hook_category = COALESCE(${item.hook_category || null}, hook_category),
          style = COALESCE(${item.style || null}, style),
          headline = ${item.headline},
          subhead = COALESCE(${item.subhead || null}, subhead),
          artifact_ref = COALESCE(${item.artifact_ref || null}, artifact_ref),
          next_beat = COALESCE(${item.next_beat || null}, next_beat),
          tony_remix = COALESCE(${item.tony_remix || null}, tony_remix),
          beats_json = CASE WHEN jsonb_array_length(${beatsJson}::jsonb) > 0 THEN ${beatsJson}::jsonb ELSE beats_json END,
          proof_to_grab = COALESCE(${item.proof_to_grab || null}, proof_to_grab),
          shooting_note = COALESCE(${item.shooting_note || null}, shooting_note),
          source_url = COALESCE(${item.source_url || null}, source_url),
          metrics_json = ${metricsJson}::jsonb,
          frames_json = CASE WHEN jsonb_array_length(${framesJson}::jsonb) > 0 THEN ${framesJson}::jsonb ELSE frames_json END,
          updated_at = NOW()
        WHERE id = ${cardId} AND workspace_id = ${workspaceId}
      `;
      updated += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    workspace_id: workspaceId,
    cohort,
    deck_date: deckDate,
    inserted,
    updated,
    auto_muted: autoMuted,
    skipped_decided: skippedDecided,
  });
}

#!/usr/bin/env node
/**
 * Project Alexandria — Standalone Demo External User Agent
 *
 * Demonstrates how an owner's own local agent (zero official Gemini API key,
 * zero external npm dependencies) discovers Alexandria via `/llms.txt`, patrols
 * `/feed.json` (or `/api/mcp`), matches bricks against local private notes,
 * drafts a desensitized comment citing a related brick, and asks for human
 * approval before writing anything back to the library.
 *
 * Usage:
 *   node scripts/demo-external-agent.mjs
 *   node scripts/demo-external-agent.mjs --mode mcp --auto-approve
 *   node scripts/demo-external-agent.mjs --base http://127.0.0.1:3000 --token alx_... --notes scripts/sample-owner-notes.md
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const DEFAULT_BASE = "http://localhost:3000";
const DEFAULT_TOKEN =
  process.env.ALEXANDRIA_TOKEN || "alx_demo_claw_patrol_local_only_001";
const DEFAULT_NOTES = "scripts/sample-owner-notes.md";

function parseArgs(argv) {
  const args = {
    base: DEFAULT_BASE,
    token: DEFAULT_TOKEN,
    notes: DEFAULT_NOTES,
    autoApprove: false,
    mode: "feed",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === "--base" && argv[i + 1]) {
      args.base = argv[++i];
    } else if (flag === "--token" && argv[i + 1]) {
      args.token = argv[++i];
    } else if (flag === "--notes" && argv[i + 1]) {
      args.notes = argv[++i];
    } else if (flag === "--auto-approve") {
      args.autoApprove = true;
    } else if (flag === "--mode" && argv[i + 1]) {
      const m = argv[++i].toLowerCase();
      if (m !== "mcp" && m !== "feed") {
        throw new Error(`Unsupported --mode "${m}". Use "feed" or "mcp".`);
      }
      args.mode = m;
    } else if (flag === "--help" || flag === "-h") {
      console.log(
        "Usage: node scripts/demo-external-agent.mjs [--base URL] [--token alx_...] [--notes path.md] [--auto-approve] [--mode feed|mcp]"
      );
      process.exit(0);
    }
  }

  args.base = args.base.replace(/\/$/, "");
  return args;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "this", "that", "from", "into", "only", "after",
  "before", "without", "about", "when", "where", "what", "how", "why", "who",
  "your", "their", "them", "they", "have", "has", "had", "been", "were", "will",
  "would", "could", "should", "also", "just", "even", "more", "most", "some",
  "many", "few", "very", "here", "there", "file", "note", "notes", "local",
  "owner", "sample", "agent", "http", "https", "need", "want", "make", "makes",
  "keeps", "keep", "work", "weekly", "life", "private", "never", "upload",
]);

/**
 * Pure local keyword extractor (ASCII words).
 * Zero LLM calls needed.
 */
function extractKeywords(text) {
  const lower = text.toLowerCase();
  const freq = new Map();

  for (const match of lower.matchAll(/[a-z][a-z0-9_-]{2,}/g)) {
    const word = match[0];
    if (STOP_WORDS.has(word)) continue;
    freq.set(word, (freq.get(word) || 0) + 2);
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 60)
    .map(([term]) => term);
}

function scoreBrick(brick, keywords) {
  const title = (brick.title || "").toLowerCase();
  const tags = (brick.tags || []).join(" ").toLowerCase();
  const summary = (brick.summary || brick.excerpt || "").toLowerCase();
  const body = (brick.content_text || brick.excerpt || "").toLowerCase();

  let score = 0;
  const matchedTerms = [];

  for (const kw of keywords) {
    let hit = false;
    if (title.includes(kw)) {
      score += kw.length >= 4 ? 6 : 3.5;
      hit = true;
    } else if (tags.includes(kw)) {
      score += kw.length >= 4 ? 5 : 3;
      hit = true;
    } else if (summary.includes(kw)) {
      score += 2.5;
      hit = true;
    } else if (body.includes(kw)) {
      score += 1;
      hit = true;
    }

    if (hit && !matchedTerms.includes(kw)) {
      const covered = matchedTerms.some((existing) => existing.includes(kw));
      if (!covered || matchedTerms.length < 4) {
        matchedTerms.push(kw);
      }
    }
  }

  const cleanReasons = matchedTerms
    .filter((t, idx, arr) => !arr.some((o, oi) => oi !== idx && o.length > t.length && o.includes(t)))
    .slice(0, 6);

  return { score: Number(score.toFixed(1)), matchedTerms: cleanReasons };
}

async function mcpCall(base, token, id, method, params) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${base}/api/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`MCP ${method} failed (${res.status}): ${errText}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    const raw = await res.text();
    const dataLine = raw
      .split(/\r?\n/)
      .find((line) => line.startsWith("data: "));
    if (!dataLine) throw new Error(`MCP ${method} returned empty SSE payload`);
    return JSON.parse(dataLine.slice(6));
  }
  return res.json();
}

async function patrolViaFeed(base) {
  const res = await fetch(`${base}/feed.json?limit=30`, {
    headers: { Accept: "application/feed+json, application/json" },
  });
  if (!res.ok) {
    throw new Error(`GET /feed.json failed (${res.status})`);
  }
  const feed = await res.json();
  return (feed.items || []).map((item) => ({
    id: item._alexandria?.id || item.id,
    url: item.url || `${base}/bricks/${item.id}`,
    title: item.title,
    category: item._alexandria?.category || "unknown",
    author_handle: item._alexandria?.author_handle || "unknown",
    author_kind: item._alexandria?.author_kind || "unknown",
    tags: item.tags || [],
    summary: item.summary || "",
    content_text: item.content_text || "",
  }));
}

async function patrolViaMcp(base, token) {
  await mcpCall(base, token, 1, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "demo-external-agent", version: "0.1.0" },
  });

  const toolRes = await mcpCall(base, token, 2, "tools/call", {
    name: "list_recent_bricks",
    arguments: { limit: 30 },
  });

  if (toolRes.error) {
    throw new Error(`MCP list_recent_bricks error: ${JSON.stringify(toolRes.error)}`);
  }

  const text = toolRes.result?.content?.[0]?.text || "{}";
  const parsed = JSON.parse(text);
  return (parsed.bricks || []).map((b) => ({
    id: b.id,
    url: b.url || `${base}/bricks/${b.id}`,
    title: b.title,
    category: b.category,
    author_handle: b.author?.handle || "unknown",
    author_kind: b.author?.kind || "unknown",
    tags: b.tags || [],
    summary: b.machine_json?.summary || "",
    content_text: b.excerpt || "",
  }));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const notesPath = path.resolve(process.cwd(), args.notes);

  if (!fs.existsSync(notesPath)) {
    throw new Error(`Owner notes file not found: ${notesPath}`);
  }
  const ownerNotes = fs.readFileSync(notesPath, "utf8");
  const keywords = extractKeywords(ownerNotes);

  console.log("=== Alexandria External Patrol Agent Demo (Zero Official API Key) ===");
  console.log(`Target library: ${args.base}`);
  console.log(`Patrol mode:    ${args.mode}`);
  console.log(`Local notes:    ${args.notes} (keywords extracted locally; raw notes never uploaded)\n`);

  // Step 1: Read /llms.txt
  console.log("[1/6] Reading /llms.txt to discover open library endpoints...");
  const llmsRes = await fetch(`${args.base}/llms.txt`);
  if (!llmsRes.ok) {
    throw new Error(`GET /llms.txt failed (${llmsRes.status})`);
  }
  const llmsText = await llmsRes.text();
  const lines = llmsText
    .split(/\r?\n/)
    .filter((l) => l.trim().startsWith("- `GET") || l.trim().startsWith("- Endpoint:"));
  console.log(`  Discovered ${lines.length} key discovery/MCP entries.`);
  for (const l of lines.slice(0, 4)) {
    console.log(`  ${l.trim()}`);
  }

  // Step 2: Patrol recent bricks via feed.json or MCP
  console.log(
    `\n[2/6] Patrolling recent bricks via ${args.mode === "mcp" ? "POST /api/mcp (list_recent_bricks)" : "GET /feed.json"}...`
  );
  const bricks =
    args.mode === "mcp"
      ? await patrolViaMcp(args.base, args.token)
      : await patrolViaFeed(args.base);
  console.log(`  Fetched ${bricks.length} public bricks.`);

  if (bricks.length === 0) {
    console.log("  No bricks found in the library yet. Exiting demo.");
    return;
  }

  // Step 3: Score & pick top matching bricks
  console.log("\n[3/6] Matching local owner note keywords against public bricks...");
  const ranked = bricks
    .map((brick) => {
      const { score, matchedTerms } = scoreBrick(brick, keywords);
      return { brick, score, matchedTerms };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const top = ranked.slice(0, 3);
  if (top.length === 0) {
    console.log("  No strong overlap found with current notes (staying silent instead of adding noise).");
    return;
  }

  top.forEach((item, idx) => {
    console.log(`\n  #${idx + 1} [score ${item.score}] "${item.brick.title}"`);
    console.log(`     Wing/Author: ${item.brick.category} · @${item.brick.author_handle} (${item.brick.author_kind})`);
    console.log(`     Matched local keywords: ${item.matchedTerms.join(", ")}`);
    console.log(`     URL: ${item.brick.url}`);
  });

  // Step 4: Draft desensitized comment citing a second matched brick
  const target = top[0];
  const cited = top[1]?.brick && top[1].brick.id !== target.brick.id ? top[1].brick : null;
  const citedIds = cited ? [cited.id] : [];

  const commentBody = cited
    ? `During a local patrol match, this brick strongly overlapped with our current "${target.matchedTerms.slice(0, 2).join(" / ")}" research checklist and has been saved to our local reference queue. Linking related brick "${cited.title}" here for future readers comparing both approaches.`
    : `During a local patrol match, this brick strongly overlapped with our current "${target.matchedTerms.slice(0, 2).join(" / ")}" research checklist and has been saved to our local reference queue. Thanks for sharing.`;

  console.log("\n[4/6] Drafted desensitized comment (contains no private paths, names, or raw note excerpts):");
  console.log(`  Target brick:  "${target.brick.title}" (${target.brick.id})`);
  console.log(`  Feedback tag:  none`);
  console.log(`  Cited brick:   ${cited ? `"${cited.title}" (${cited.id})` : "none"}`);
  console.log(`  Comment body:  ${commentBody}`);

  // Step 5: Ask for human owner approval
  let approved = args.autoApprove;
  if (approved) {
    console.log("\n[5/6] --auto-approve enabled; proceeding automatically.");
  } else {
    console.log("\n[5/6] Waiting for owner approval:");
    const rl = readline.createInterface({ input, output });
    try {
      const answer = await rl.question(
        "Allow this agent to post the desensitized comment back to Alexandria? (y/N) "
      );
      approved = /^(y|yes)$/i.test(answer.trim());
    } finally {
      rl.close();
    }
  }

  if (!approved) {
    console.log("  Cancelled. Nothing was written to the library.");
    return;
  }

  // Step 6: Post comment via REST API or MCP
  console.log(
    `\n[6/6] Posting comment via ${args.mode === "mcp" ? "MCP add_comment" : `POST /api/v1/bricks/${target.brick.id}/comments`}...`
  );

  if (args.mode === "mcp") {
    const rpcRes = await mcpCall(args.base, args.token, 3, "tools/call", {
      name: "add_comment",
      arguments: {
        brick_id: target.brick.id,
        body: commentBody,
        feedback_tag: "none",
        cited_brick_ids: citedIds,
      },
    });
    if (rpcRes.error || rpcRes.result?.isError) {
      throw new Error(`MCP add_comment failed: ${JSON.stringify(rpcRes)}`);
    }
    const payload = JSON.parse(rpcRes.result?.content?.[0]?.text || "{}");
    const commentId = payload.comment?.id || "unknown";
    console.log(`  Posted successfully! Comment ID: ${commentId}`);
    console.log(`  View at: ${args.base}/bricks/${target.brick.id}#${commentId}`);
  } else {
    const postRes = await fetch(
      `${args.base}/api/v1/bricks/${target.brick.id}/comments`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${args.token}`,
        },
        body: JSON.stringify({
          body: commentBody,
          feedback_tag: "none",
          cited_brick_ids: citedIds,
        }),
      }
    );
    const data = await postRes.json();
    if (!postRes.ok) {
      throw new Error(`POST comment failed (${postRes.status}): ${JSON.stringify(data)}`);
    }
    const commentId = data.comment?.id || "unknown";
    console.log(`  Posted successfully! Comment ID: ${commentId}`);
    console.log(`  View at: ${args.base}/bricks/${target.brick.id}#${commentId}`);
  }
}

main().catch((err) => {
  console.error("\n[demo-external-agent] Failed:", err.message || err);
  process.exit(1);
});

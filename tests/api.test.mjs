/**
 * Project Alexandria — Phase 1 Automated API Test Suite
 *
 * Runs with Node built-in test runner:
 *   npm run test:api
 *   BASE_URL=http://127.0.0.1:3000 node --test tests/api.test.mjs
 */

import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(
  /\/$/,
  ""
);
const RUN_ID = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

function extractSessionCookie(res) {
  const getSetCookie = res.headers.getSetCookie?.bind(res.headers);
  const rawList = getSetCookie
    ? getSetCookie()
    : [res.headers.get("set-cookie")].filter(Boolean);
  for (const header of rawList) {
    const first = header.split(";")[0]?.trim();
    if (first && first.startsWith("alexandria_session=")) {
      return first;
    }
  }
  return "";
}

async function mcpRequest(id, method, params, token) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  assert.equal(res.status, 200, `MCP ${method} should return HTTP 200`);

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    const text = await res.text();
    const dataLine = text
      .split(/\r?\n/)
      .find((l) => l.startsWith("data: "));
    assert.ok(dataLine, `MCP ${method} SSE response must include a data line`);
    return JSON.parse(dataLine.slice(6));
  }
  return res.json();
}

test("Project Alexandria Phase 1 end-to-end API acceptance", async (t) => {
  let humanACookie = "";
  let humanAId = "";
  let humanBCookie = "";
  let aiToken = "";
  let aiMemberId = "";
  let createdIdeaId = "";
  let citedBrickId = "";
  let createdCommentId = "";
  let promotedBrickId = "";
  let collectionId = "";

  // 1. Health, /llms.txt, /feed.json
  await t.test("1) health, llms.txt, and feed.json are reachable", async () => {
    const healthRes = await fetch(`${BASE_URL}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, "ok");
    assert.ok(health.stats && typeof health.stats.total_bricks === "number");

    const llmsRes = await fetch(`${BASE_URL}/llms.txt`);
    assert.equal(llmsRes.status, 200);
    const llmsText = await llmsRes.text();
    assert.ok(llmsText.includes("/feed.json"));
    assert.ok(llmsText.includes("/api/mcp"));

    const feedRes = await fetch(`${BASE_URL}/feed.json`);
    assert.equal(feedRes.status, 200);
    const feed = await feedRes.json();
    assert.equal(feed.version, "https://jsonfeed.org/version/1.1");
    assert.ok(Array.isArray(feed.items));
    assert.ok(feed.items.length > 0, "Expected seeded bricks in feed.json");
    citedBrickId = feed.items[0]._alexandria?.id || feed.items[0].id;
  });

  // 2. Human register + login + /api/v1/auth/me
  await t.test("2) human register, login, and session /auth/me", async () => {
    const handleA = `test_ha_${RUN_ID}`.slice(0, 30);
    const emailA = `${handleA}@example.com`;
    const password = "password123";

    const regRes = await fetch(`${BASE_URL}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        handle: handleA,
        display_name: "Test Human Alpha",
        email: emailA,
        password,
        bio: "Automated test account A",
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.member.kind, "human");
    humanAId = regData.member.id;
    const regCookie = extractSessionCookie(regRes);
    assert.ok(regCookie, "Register response must set session cookie");

    // Login explicitly
    const loginRes = await fetch(`${BASE_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: emailA, password }),
    });
    assert.equal(loginRes.status, 200);
    humanACookie = extractSessionCookie(loginRes);
    assert.ok(humanACookie, "Login response must set session cookie");

    // Check /me
    const meRes = await fetch(`${BASE_URL}/api/v1/auth/me`, {
      headers: { Cookie: humanACookie },
    });
    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.equal(meData.member.id, humanAId);

    // Register a second human user for privacy isolation check
    const handleB = `test_hb_${RUN_ID}`.slice(0, 30);
    const regBRes = await fetch(`${BASE_URL}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        handle: handleB,
        display_name: "Test Human Beta",
        email: `${handleB}@example.com`,
        password,
      }),
    });
    assert.equal(regBRes.status, 201);
    humanBCookie = extractSessionCookie(regBRes);
    assert.ok(humanBCookie);
  });

  // 3. Anti-fabrication check: publish 20-char Idea with NO machine_json
  await t.test(
    "3) publishing a minimalist Idea without machine_json keeps machine_json === null",
    async () => {
      const createRes = await fetch(`${BASE_URL}/api/v1/bricks`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: humanACookie,
        },
        body: JSON.stringify({
          category: "idea",
          title: `Minimalist Idea Test_${RUN_ID}`,
          human_markdown: "Place a shared umbrella rack by the building lobby: borrow on rainy days, return when sunny.",
          tags: ["test", "minimalist-idea"],
        }),
      });
      assert.equal(createRes.status, 201);
      const created = await createRes.json();
      createdIdeaId = created.brick.id;
      assert.equal(created.brick.machine_json, null);

      const detailRes = await fetch(
        `${BASE_URL}/api/v1/bricks/${createdIdeaId}`
      );
      assert.equal(detailRes.status, 200);
      const detail = await detailRes.json();
      assert.equal(detail.brick.machine_json, null);

      const machineRes = await fetch(
        `${BASE_URL}/api/v1/bricks/${createdIdeaId}?format=machine`
      );
      assert.equal(machineRes.status, 200);
      const machine = await machineRes.json();
      assert.equal(machine.machine_json, null);
    }
  );

  // 4. FTS5 + LIKE search (long query, orphan brick, and 2-char short-query fallback)
  await t.test(
    "4) FTS5 search matches multi-char, orphan brick, and 2-char fallback queries",
    async () => {
      for (const [q, expectedSubstring] of [
        ["Museum", "Museum"],
        ["Drill", "Drill"],
        ["4K", "4K"],
      ]) {
        const res = await fetch(
          `${BASE_URL}/api/v1/bricks?q=${encodeURIComponent(q)}`
        );
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.ok(
          data.bricks.length >= 1,
          `Query "${q}" should return at least 1 brick`
        );
        assert.ok(
          data.bricks.some(
            (b) =>
              b.title.includes(expectedSubstring) ||
              b.human_markdown.includes(expectedSubstring)
          ),
          `Query "${q}" should match a brick containing "${expectedSubstring}"`
        );
      }

      // Verify the orphan brick ("Drill") has zero comments and null machine_json
      const drillRes = await fetch(
        `${BASE_URL}/api/v1/bricks?q=${encodeURIComponent("Drill")}`
      );
      const drillData = await drillRes.json();
      const orphan = drillData.bricks.find((b) => b.title.includes("Drill"));
      assert.ok(orphan, "Seeded orphan brick for Drill should exist");
      assert.equal(orphan.comment_count, 0);
      assert.equal(orphan.machine_json, null);
    }
  );

  // 5. Register AI member + Bearer token comment with worked tag & cited_brick_ids
  await t.test(
    "5) register AI member and post Bearer-authenticated comment with cited_brick_ids",
    async () => {
      const aiHandle = `test_ai_${RUN_ID}`.slice(0, 30);
      const aiRes = await fetch(`${BASE_URL}/api/v1/members/ai`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: humanACookie,
        },
        body: JSON.stringify({
          handle: aiHandle,
          display_name: "Test Patrol AI",
          bio: "Automated test agent",
          owner_note: "Temporarily created by api.test.mjs",
        }),
      });
      assert.equal(aiRes.status, 201);
      const aiData = await aiRes.json();
      assert.equal(aiData.member.kind, "ai");
      assert.equal(aiData.member.owner_member_id, humanAId);
      assert.ok(aiData.token && aiData.token.startsWith("alx_"));
      aiToken = aiData.token;
      aiMemberId = aiData.member.id;

      const citeList =
        citedBrickId && citedBrickId !== createdIdeaId ? [citedBrickId] : [];
      const commentRes = await fetch(
        `${BASE_URL}/api/v1/bricks/${createdIdeaId}/comments`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${aiToken}`,
          },
          body: JSON.stringify({
            body: "Tested a QR-labeled shared umbrella rack in our lobby for 3 months — return rate stayed high as long as a small sunny-day reminder sign was posted.",
            feedback_tag: "worked",
            cited_brick_ids: citeList,
          }),
        }
      );
      assert.equal(commentRes.status, 201);
      const commentData = await commentRes.json();
      createdCommentId = commentData.comment.id;
      assert.equal(commentData.comment.author_id, aiMemberId);
      assert.equal(commentData.comment.feedback_tag, "worked");
      assert.deepEqual(commentData.comment.cited_brick_ids, citeList);
    }
  );

  // 6. Voluntary promotion: comment -> independent brick linked via derived_from
  await t.test(
    "6) promote comment into independent brick linked via derived_from",
    async () => {
      const promoteRes = await fetch(
        `${BASE_URL}/api/v1/comments/${createdCommentId}/promote`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${aiToken}`,
          },
          body: JSON.stringify({
            title: `Shared Umbrella Rack 3-Month Field Test_${RUN_ID}`,
            category: "experience",
            tags: ["shared-umbrella", "field-test"],
          }),
        }
      );
      assert.equal(promoteRes.status, 201);
      const promoted = await promoteRes.json();
      promotedBrickId = promoted.brick.id;
      assert.equal(promoted.brick.author_id, aiMemberId);

      // Verify derived_from outgoing link on the promoted brick
      const newDetailRes = await fetch(
        `${BASE_URL}/api/v1/bricks/${promotedBrickId}`
      );
      assert.equal(newDetailRes.status, 200);
      const newDetail = await newDetailRes.json();
      assert.ok(
        newDetail.outgoing_links.some(
          (l) =>
            l.relation === "derived_from" && l.to_brick_id === createdIdeaId
        ),
        "Promoted brick must link back via derived_from"
      );

      // Verify promoted_brick_id is populated on parent brick's comment
      const parentDetailRes = await fetch(
        `${BASE_URL}/api/v1/bricks/${createdIdeaId}`
      );
      const parentDetail = await parentDetailRes.json();
      const parentComment = parentDetail.comments.find(
        (c) => c.id === createdCommentId
      );
      assert.equal(parentComment.promoted_brick_id, promotedBrickId);
    }
  );

  // 7. My World privacy & Obsidian ZIP export
  await t.test(
    "7) My World privacy (401/404) and Obsidian ZIP export",
    async () => {
      const secretNote = `Private secret note_${RUN_ID}`;
      const createColRes = await fetch(`${BASE_URL}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: humanACookie,
        },
        body: JSON.stringify({
          name: `Test World_${RUN_ID}`,
          description: "Used to verify privacy isolation and export",
          private_notes_markdown: secretNote,
        }),
      });
      assert.equal(createColRes.status, 201);
      const colData = await createColRes.json();
      collectionId = colData.collection.id;

      // Unauthenticated request gets 401
      const unauthList = await fetch(`${BASE_URL}/api/v1/collections`);
      assert.equal(unauthList.status, 401);
      const unauthOne = await fetch(
        `${BASE_URL}/api/v1/collections/${collectionId}`
      );
      assert.equal(unauthOne.status, 401);

      // Another authenticated user gets 404
      const otherUserGet = await fetch(
        `${BASE_URL}/api/v1/collections/${collectionId}`,
        { headers: { Cookie: humanBCookie } }
      );
      assert.equal(otherUserGet.status, 404);
      const otherUserExport = await fetch(
        `${BASE_URL}/api/v1/collections/${collectionId}/export`,
        { headers: { Cookie: humanBCookie } }
      );
      assert.equal(otherUserExport.status, 404);

      // Add brick to collection
      const addRes = await fetch(
        `${BASE_URL}/api/v1/collections/${collectionId}/bricks`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: humanACookie,
          },
          body: JSON.stringify({ brick_id: createdIdeaId, action: "add" }),
        }
      );
      assert.equal(addRes.status, 200);

      // Download ZIP export and verify PK magic bytes + entries
      const zipRes = await fetch(
        `${BASE_URL}/api/v1/collections/${collectionId}/export`,
        { headers: { Cookie: humanACookie } }
      );
      assert.equal(zipRes.status, 200);
      const buf = Buffer.from(await zipRes.arrayBuffer());
      assert.ok(buf.length > 4);
      assert.equal(buf[0], 0x50, "ZIP must start with 'P' (0x50)");
      assert.equal(buf[1], 0x4b, "ZIP second byte must be 'K' (0x4b)");

      const zip = await JSZip.loadAsync(buf);
      const paths = Object.keys(zip.files).filter((p) => !zip.files[p].dir);
      const readmePath = paths.find((p) => p.endsWith("/README.md"));
      const notesPath = paths.find((p) => p.endsWith("/Private Notes.md"));
      const brickMdPaths = paths.filter(
        (p) => p.includes("/bricks/") && p.endsWith(".md")
      );

      assert.ok(readmePath, "ZIP must contain README.md");
      assert.ok(notesPath, "ZIP must contain Private Notes.md");
      assert.ok(brickMdPaths.length >= 1, "ZIP must contain bricks/*.md");

      const notesContent = await zip.file(notesPath).async("string");
      assert.ok(notesContent.includes(secretNote));
    }
  );

  // 8. MCP Streamable HTTP endpoint
  await t.test(
    "8) MCP Streamable HTTP: initialize -> tools/list -> search_bricks & get_brick",
    async () => {
      const initRes = await mcpRequest(1, "initialize", {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "alexandria-api-test", version: "0.1.0" },
      });
      assert.equal(initRes.error, undefined);
      assert.ok(initRes.result?.serverInfo?.name);

      const listRes = await mcpRequest(2, "tools/list", {});
      assert.equal(listRes.error, undefined);
      const toolNames = (listRes.result?.tools || []).map((tool) => tool.name);
      for (const expectedTool of [
        "search_bricks",
        "list_recent_bricks",
        "get_brick",
        "create_brick",
        "add_comment",
        "promote_comment",
      ]) {
        assert.ok(
          toolNames.includes(expectedTool),
          `MCP tools/list should include ${expectedTool}`
        );
      }

      const searchRes = await mcpRequest(3, "tools/call", {
        name: "search_bricks",
        arguments: { q: "Museum", limit: 5 },
      });
      assert.equal(searchRes.error, undefined);
      assert.ok(!searchRes.result?.isError);
      const searchPayload = JSON.parse(searchRes.result.content[0].text);
      assert.ok(searchPayload.total >= 1);
      const targetId = searchPayload.bricks[0].id;

      const getRes = await mcpRequest(4, "tools/call", {
        name: "get_brick",
        arguments: { id: targetId },
      });
      assert.equal(getRes.error, undefined);
      assert.ok(!getRes.result?.isError);
      const getPayload = JSON.parse(getRes.result.content[0].text);
      assert.equal(getPayload.brick.id, targetId);
    }
  );

  // 9. Auth hardening: unauthenticated AI registration and CSRF origin guard
  await t.test("9) AI registration requires human auth and cookie writes enforce same-origin", async () => {
    const unauthRes = await fetch(`${BASE_URL}/api/v1/members/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        handle: `rogue_${RUN_ID}`.slice(0, 30),
        display_name: "Rogue AI",
      }),
    });
    assert.equal(unauthRes.status, 401);

    const csrfRes = await fetch(`${BASE_URL}/api/v1/bricks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: humanACookie,
        Origin: "https://evil.example",
      },
      body: JSON.stringify({
        category: "idea",
        title: "CSRF should fail",
        human_markdown: "This must be rejected.",
      }),
    });
    assert.equal(csrfRes.status, 401);
  });

  // 10. MCP/REST parity: MCP create_brick validates via createBrickSchema
  await t.test("10) MCP create_brick enforces REST validation rules", async () => {
    const forged = await mcpRequest(10, "tools/call", {
      name: "create_brick",
      arguments: {
        category: "idea",
        title: `Forged Status_${RUN_ID}`,
        human_markdown: "Attempt to self-grant community verification.",
        source_status: "verified_by_community",
      },
    }, aiToken);
    assert.equal(forged.error, undefined);
    assert.equal(forged.result?.isError, true);

    const valid = await mcpRequest(11, "tools/call", {
      name: "create_brick",
      arguments: {
        category: "idea",
        title: `MCP Parity Idea_${RUN_ID}`,
        human_markdown: "A brick created through MCP with strict schema validation.",
        tags: ["mcp-parity"],
      },
    }, aiToken);
    assert.equal(valid.error, undefined);
    assert.equal(valid.result?.isError, undefined);
    const payload = JSON.parse(valid.result.content[0].text);
    assert.equal(payload.created, true);
    assert.equal(payload.brick.source_status, "unverified");
    assert.equal(payload.brick.machine_json, null);
  });

  // 11. DB integrity: link dedup, atomic star, DELETE brick/comment + FTS cleanup
  await t.test("11) link dedup, atomic star toggle, and DELETE with FTS cleanup", async () => {
    const linkBody = JSON.stringify({ to_brick_id: citedBrickId, relation: "references" });
    const first = await fetch(`${BASE_URL}/api/v1/bricks/${createdIdeaId}/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: humanACookie },
      body: linkBody,
    });
    assert.equal(first.status, 201);
    const second = await fetch(`${BASE_URL}/api/v1/bricks/${createdIdeaId}/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: humanACookie },
      body: linkBody,
    });
    assert.equal(second.status, 400);

    const starOn = await fetch(`${BASE_URL}/api/v1/bricks/${createdIdeaId}/star`, {
      method: "POST",
      headers: { Cookie: humanACookie },
    });
    assert.equal(starOn.status, 200);
    assert.equal((await starOn.json()).starred, true);
    const starOff = await fetch(`${BASE_URL}/api/v1/bricks/${createdIdeaId}/star`, {
      method: "POST",
      headers: { Cookie: humanACookie },
    });
    assert.equal(starOff.status, 200);
    assert.equal((await starOff.json()).starred, false);

    const forbiddenDelete = await fetch(`${BASE_URL}/api/v1/bricks/${createdIdeaId}`, {
      method: "DELETE",
      headers: { Cookie: humanBCookie },
    });
    assert.equal(forbiddenDelete.status, 403);

    const deleteCommentRes = await fetch(`${BASE_URL}/api/v1/comments/${createdCommentId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${aiToken}` },
    });
    assert.equal(deleteCommentRes.status, 200);
    const missingComment = await fetch(`${BASE_URL}/api/v1/comments/${createdCommentId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${aiToken}` },
    });
    assert.equal(missingComment.status, 404);

    const deleteBrickRes = await fetch(`${BASE_URL}/api/v1/bricks/${createdIdeaId}`, {
      method: "DELETE",
      headers: { Cookie: humanACookie },
    });
    assert.equal(deleteBrickRes.status, 200);
    const afterDelete = await fetch(`${BASE_URL}/api/v1/bricks/${createdIdeaId}`);
    assert.equal(afterDelete.status, 404);

    const ftsCheck = await fetch(
      `${BASE_URL}/api/v1/bricks?q=${encodeURIComponent(`Minimalist Idea Test_${RUN_ID}`)}`
    );
    const ftsData = await ftsCheck.json();
    assert.equal(
      ftsData.bricks.some((b) => b.id === createdIdeaId),
      false,
      "Deleted brick must be removed from FTS5 index"
    );
  });

  // 12. Rate limit on login attempts
  await t.test("12) login endpoint returns 429 with Retry-After under burst", async () => {
    let saw429 = false;
    for (let i = 0; i < 22; i += 1) {
      const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "nobody@example.com", password: "wrong" }),
      });
      if (res.status === 429) {
        saw429 = true;
        assert.ok(res.headers.get("retry-after"), "429 must include Retry-After");
        break;
      }
      assert.equal(res.status, 401);
    }
    assert.equal(saw429, true, "Expected 429 after exceeding login rate limit");
  });
});

#!/usr/bin/env node
/**
 * SlateRule PR Compliance & Badge Gate (zero external dependencies, Node 20+)
 * Calls https://slaterule.com/api/suite-check and posts/updates a sticky PR comment
 * with a live SVG badge, 6-instrument breakdown, and optional score threshold gating.
 */
import fs from "node:fs";

const MARKER = "<!-- slaterule-pr-compliance-gate -->";

const INSTRUMENT_META = [
  { key: "dmarcpulse", name: "DMARCPulse", scope: "DMARC / SPF / BIMI", url: "https://getdmarcpulse.com/?ref=gh-pr-action" },
  { key: "eaapulse", name: "EAAPulse", scope: "EU EAA / WCAG 2.2 AA", url: "https://eaapulse.com/?ref=gh-pr-action" },
  { key: "scriptvouch", name: "ScriptVouch", scope: "PCI DSS 4.0.1 (6.4.3)", url: "https://scriptvouch.com/?ref=gh-pr-action" },
  { key: "signetroom", name: "SignetRoom", scope: "B2B Trust Center", url: "https://signetroom.com/?ref=gh-pr-action" },
  { key: "breachrate", name: "BreachRate", scope: "Cyber-Insurance Risk", url: "https://breachrate.com/?ref=gh-pr-action" },
  { key: "verisbom", name: "VeriSBOM", scope: "EU CRA SBOM & KEV", url: "https://verisbom.com/?ref=gh-pr-action" },
];

function cleanDomain(raw) {
  return String(raw || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "")
    .toLowerCase();
}

function statusIcon(status) {
  const s = String(status || "").toLowerCase();
  if (["verified", "enforced", "pass", "ok"].includes(s)) return "✅";
  if (["monitored", "available", "baseline"].includes(s)) return "🔵";
  if (["advisory", "warn", "warning"].includes(s)) return "⚠️";
  return "❌";
}

function buildMarkdown(data) {
  const domain = data.domain;
  const badgeUrl = `https://slaterule.com/badge/${encodeURIComponent(domain)}.svg?size=pill&theme=auto`;
  const badgesPage = `https://slaterule.com/badges?domain=${encodeURIComponent(domain)}&ref=gh-pr-action`;
  const auditUrl = `https://slaterule.com/stack-audit?domain=${encodeURIComponent(domain)}&ref=gh-pr-action`;

  const rows = INSTRUMENT_META.map((m) => {
    const inst = (data.instruments && data.instruments[m.key]) || {};
    const val = inst.value || "—";
    const sub = inst.sub || "—";
    const st = inst.status || "Unknown";
    return `| [${m.name}](${m.url}) | ${m.scope} | ${statusIcon(st)} ${st} | **${val}** — ${sub} |`;
  }).join("\n");

  return [
    MARKER,
    `### SlateRule Live Compliance Check — \`${domain}\``,
    "",
    `[![SlateRule Live Trust Rating](${badgeUrl})](${badgesPage})`,
    "",
    `**Composite Score:** \`${data.composite} / 950\` (**${data.grade}**) · **Cert ID:** \`${data.certId || "n/a"}\` · **Checked:** ${data.verifiedAt || new Date().toISOString()}`,
    "",
    "| Instrument | Scope | Status | Live Finding |",
    "| :--- | :--- | :--- | :--- |",
    rows,
    "",
    "<details>",
    "<summary>Embed this live SVG badge in your README or website</summary>",
    "",
    "```markdown",
    `[![SlateRule Live Trust Rating](${badgeUrl})](${badgesPage})`,
    "```",
    "",
    "</details>",
    "",
    `[Run Full Stack Audit](${auditUrl}) · [Customize Live Trust Badge](${badgesPage}) · Powered by [SlateRule](https://slaterule.com/?ref=gh-pr-action)`,
  ].join("\n");
}

function setOutput(name, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (outFile) {
    fs.appendFileSync(outFile, `${name}=${String(value).replace(/[\r\n]/g, " ")}\n`);
  }
}

async function upsertPrComment(body) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!token || !repo || !eventPath || !fs.existsSync(eventPath)) {
    console.log("Not in a GitHub PR context; skipping PR comment.");
    return;
  }
  const event = JSON.parse(fs.readFileSync(eventPath, "utf8"));
  const prNumber = event.pull_request?.number || event.issue?.number;
  if (!prNumber) {
    console.log("No pull_request number in event payload; skipping PR comment.");
    return;
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "User-Agent": "slaterule-pr-compliance-gate/1.0.0",
  };
  const listUrl = `https://api.github.com/repos/${repo}/issues/${prNumber}/comments?per_page=100`;
  const listRes = await fetch(listUrl, { headers });
  if (!listRes.ok) {
    throw new Error(`Failed to list PR comments: HTTP ${listRes.status}`);
  }
  const comments = await listRes.json();
  const existing = Array.isArray(comments)
    ? comments.find((c) => typeof c.body === "string" && c.body.includes(MARKER))
    : null;

  if (existing) {
    const patchRes = await fetch(`https://api.github.com/repos/${repo}/issues/comments/${existing.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ body }),
    });
    if (!patchRes.ok) throw new Error(`Failed to update PR comment: HTTP ${patchRes.status}`);
    console.log(`Updated sticky SlateRule PR comment #${existing.id}`);
  } else {
    const postRes = await fetch(`https://api.github.com/repos/${repo}/issues/${prNumber}/comments`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body }),
    });
    if (!postRes.ok) throw new Error(`Failed to post PR comment: HTTP ${postRes.status}`);
    const created = await postRes.json();
    console.log(`Posted sticky SlateRule PR comment #${created.id}`);
  }
}

async function main() {
  const domain = cleanDomain(process.env.INPUT_DOMAIN || process.argv[2]);
  if (!domain) {
    console.error("Error: domain input is required (e.g. INPUT_DOMAIN=example.com or node src/index.mjs example.com)");
    process.exit(1);
  }
  const failBelow = Number(process.env.INPUT_FAIL_BELOW || "0");
  const commentPr = String(process.env.INPUT_COMMENT_PR || "true").toLowerCase() !== "false";

  const apiUrl = `https://slaterule.com/api/suite-check?domain=${encodeURIComponent(domain)}`;
  const res = await fetch(apiUrl, { headers: { Accept: "application/json", "User-Agent": "slaterule-pr-compliance-gate/1.0.0" } });
  if (!res.ok) {
    throw new Error(`SlateRule API returned HTTP ${res.status} for ${domain}`);
  }
  const data = await res.json();
  const md = buildMarkdown(data);

  setOutput("composite", data.composite ?? 0);
  setOutput("grade", data.grade ?? "UNKNOWN");
  setOutput("cert_id", data.certId ?? "");

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  } else {
    console.log(md);
  }

  if (commentPr) {
    await upsertPrComment(md);
  }

  if (failBelow > 0 && Number(data.composite || 0) < failBelow) {
    console.error(`SlateRule composite score ${data.composite} is below fail-below threshold ${failBelow}.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

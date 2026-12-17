import { readFile, writeFile } from "node:fs/promises";

const USERNAME = process.env.LEETCODE_USERNAME;
const README = process.env.README_PATH ?? "README.md";
const HISTORY = process.env.HISTORY_PATH ?? "leetcode-history.json";
const SHOW = Number(process.env.LEETCODE_SHOW ?? 15);
const START = "<!-- LEETCODE:START -->";
const END = "<!-- LEETCODE:END -->";

if (!USERNAME) throw new Error("Defina LEETCODE_USERNAME.");

const query = `
  query ($username: String!, $limit: Int!) {
    recentAcSubmissionList(username: $username, limit: $limit) {
      id title titleSlug timestamp
    }
  }`;

const res = await fetch("https://leetcode.com/graphql", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Referer: "https://leetcode.com",
    "User-Agent": "Mozilla/5.0 (readme-leetcode-action)",
  },
  body: JSON.stringify({ query, variables: { username: USERNAME, limit: 20 } }),
});
if (!res.ok) throw new Error(`LeetCode respondeu ${res.status}`);
const { data, errors } = await res.json();
if (errors?.length) throw new Error(errors.map((e) => e.message).join("; "));
const recent = data?.recentAcSubmissionList ?? [];

// Junta com o histórico salvo, sem duplicar
let history = [];
try {
  history = JSON.parse(await readFile(HISTORY, "utf8"));
} catch {}
const seen = new Set(history.map((s) => s.id));
let added = 0;
for (const s of recent) {
  if (!seen.has(s.id)) {
    history.push(s);
    added++;
  }
}
history.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
await writeFile(HISTORY, JSON.stringify(history, null, 2) + "\n");

const fmt = (ts) =>
  new Date(Number(ts) * 1000).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const uniqueProblems = new Set(history.map((s) => s.titleSlug)).size;

const rows = history
  .slice(0, SHOW)
  .map((s) => `| ${fmt(s.timestamp)} | [${s.title}](https://leetcode.com/problems/${s.titleSlug}/) |`)
  .join("\n");

const block = [
  START,
  "| Data | Problema |",
  "| --- | --- |",
  rows || "| — | Nenhum problema aceito ainda |",
  "",
  `<sub>${uniqueProblems} problemas distintos no histórico · atualizado em ${fmt(Date.now() / 1000)}</sub>`,
  END,
].join("\n");

const readme = await readFile(README, "utf8");
const pattern = new RegExp(`${START}[\\s\\S]*?${END}`);
if (!pattern.test(readme)) {
  throw new Error(`Coloque ${START} e ${END} no ${README} onde a tabela deve aparecer.`);
}
await writeFile(README, readme.replace(pattern, block));

console.log(`${recent.length} recentes, ${added} novos, ${history.length} no histórico.`);

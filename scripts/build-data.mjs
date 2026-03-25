import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import process from "node:process";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const sourcePath = path.join(rootDir, "reference-runtime.json");
const outputPath = path.join(rootDir, "data.js");
const sourceOrigin = "https://skill.tae.truesightai.com";

const escapeTemplateString = (value) =>
  value.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");

const stripFrontMatter = (markdown) => {
  if (!markdown.startsWith("---")) {
    return markdown.trim();
  }

  const closingIndex = markdown.indexOf("\n---", 3);
  if (closingIndex === -1) {
    return markdown.trim();
  }

  return markdown.slice(closingIndex + 4).trim();
};

const createPrompt = (skill) =>
  [
    `请读取技能「${skill.name}」的说明文档和入口文件，`,
    "严格遵守其中的约束、前置条件和输出要求，",
    "先看必读入口，再开始执行，不要跳过限制。",
  ].join("");

const fetchMarkdown = async (skillId) => {
  const response = await fetch(`${sourceOrigin}/skills/${skillId}/SKILL.md`);
  if (!response.ok) {
    throw new Error(`Failed to fetch markdown for ${skillId}: ${response.status}`);
  }

  return response.text();
};

const build = async () => {
  const raw = await readFile(sourcePath, "utf8");
  const runtime = JSON.parse(raw);
  const skillsPayload = runtime.skills?.payload;
  const statsPayload = runtime.stats?.data ?? {};

  if (!skillsPayload?.skills?.length) {
    throw new Error("No skills were found in reference-runtime.json");
  }

  const skills = await Promise.all(
    skillsPayload.skills.map(async (skill) => {
      const markdown = await fetchMarkdown(skill.id);

      return {
        ...skill,
        prompt: createPrompt(skill),
        sourceUrl: `${sourceOrigin}/skills/${skill.id}`,
        sourceDocUrl: `${sourceOrigin}/skills/${skill.id}/SKILL.md`,
        markdown: stripFrontMatter(markdown),
        stats: statsPayload[skill.id] ?? { views: 0, copies: 0, mcp_calls: 0 },
      };
    }),
  );

  const domainCounts = skills.reduce((counts, skill) => {
    for (const domain of skill.domains) {
      counts[domain] = (counts[domain] ?? 0) + 1;
    }
    return counts;
  }, {});

  const payload = {
    brand: {
      name: "M 的 skill",
      subtitle: "An editorial remake of a living AI skill library",
    },
    generatedAt: new Date().toISOString(),
    sourceGeneratedAt: skillsPayload.generatedAt ?? null,
    sourceSummary: skillsPayload.summary ?? "",
    recommendedReadOrder: skillsPayload.recommendedReadOrder ?? [],
    totalSkills: skills.length,
    totalDomains: Object.keys(domainCounts).length,
    domainCounts,
    skills,
  };

  const fileContent = `window.M_SKILL_DATA = JSON.parse(\`${escapeTemplateString(
    JSON.stringify(payload),
  )}\`);\n`;

  await mkdir(rootDir, { recursive: true });
  await writeFile(outputPath, fileContent, "utf8");

  console.log(`Generated ${outputPath}`);
  console.log(`Skills: ${skills.length}`);
};

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

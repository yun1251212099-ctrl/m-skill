const data = window.M_SKILL_DATA;
const app = document.querySelector("#app");

if (!data?.skills?.length) {
  app.innerHTML = `
    <section class="story-block">
      <p class="eyebrow">Data Missing</p>
      <h2>没有检测到技能数据。</h2>
      <p>先运行 <code>node ./scripts/build-data.mjs</code> 生成本地数据，再打开这个页面。</p>
    </section>
  `;
  throw new Error("M_SKILL_DATA is missing");
}

const displayStatus = (skill) => (skill.reviewRequired ? "review" : skill.status || "active");
const escapeHtml = (value = "") =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const escapeAttribute = (value = "") => escapeHtml(value).replaceAll("`", "&#96;");

const renderInline = (value = "") => {
  let text = escapeHtml(value);
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, url) => {
    return `<a href="${escapeAttribute(url)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`;
  });
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return text;
};

const isTableBreak = (line = "") => /^\|?[\s:-]+\|[\s|:-]*$/.test(line.trim());
const splitTableRow = (line = "") =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

const renderMarkdown = (markdown = "") => {
  const lines = markdown.replace(/\r/g, "").split("\n");
  const blocks = [];

  const startsBlock = (line, nextLine = "") => {
    const trimmed = line.trim();
    return (
      !trimmed ||
      /^#{1,6}\s+/.test(trimmed) ||
      /^```/.test(trimmed) ||
      /^>\s?/.test(trimmed) ||
      /^\s*[-*+]\s+/.test(trimmed) ||
      /^\s*\d+\.\s+/.test(trimmed) ||
      /^---+$/.test(trimmed) ||
      /^\*\*\*+$/.test(trimmed) ||
      (trimmed.startsWith("|") && isTableBreak(nextLine))
    );
  };

  for (let index = 0; index < lines.length; ) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (/^```/.test(trimmed)) {
      const language = trimmed.slice(3).trim();
      const codeLines = [];
      index += 1;

      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        codeLines.push(lines[index]);
        index += 1;
      }

      index += 1;
      blocks.push(
        `<pre><code class="${language ? `language-${escapeAttribute(language)}` : ""}">${escapeHtml(
          codeLines.join("\n"),
        )}</code></pre>`,
      );
      continue;
    }

    if (trimmed.startsWith("|") && isTableBreak(lines[index + 1] ?? "")) {
      const header = splitTableRow(trimmed);
      const rows = [];
      index += 2;

      while (index < lines.length && lines[index].trim().startsWith("|")) {
        rows.push(splitTableRow(lines[index]));
        index += 1;
      }

      blocks.push(`
        <table>
          <thead>
            <tr>${header.map((cell) => `<th>${renderInline(cell)}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) =>
                  `<tr>${row.map((cell) => `<td>${renderInline(cell)}</td>`).join("")}</tr>`,
              )
              .join("")}
          </tbody>
        </table>
      `);
      continue;
    }

    if (/^#{1,6}\s+/.test(trimmed)) {
      const level = Math.min(trimmed.match(/^#+/)[0].length, 6);
      const content = trimmed.replace(/^#{1,6}\s+/, "");
      blocks.push(`<h${level}>${renderInline(content)}</h${level}>`);
      index += 1;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines = [];
      while (index < lines.length && /^>\s?/.test(lines[index].trim())) {
        quoteLines.push(lines[index].trim().replace(/^>\s?/, ""));
        index += 1;
      }

      blocks.push(`<blockquote>${quoteLines.map(renderInline).join("<br>")}</blockquote>`);
      continue;
    }

    if (/^\s*[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\s*[-*+]\s+/, ""));
        index += 1;
      }

      blocks.push(`<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\s*\d+\.\s+/, ""));
        index += 1;
      }

      blocks.push(`<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`);
      continue;
    }

    if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
      blocks.push("<hr />");
      index += 1;
      continue;
    }

    const paragraph = [];
    while (
      index < lines.length &&
      !startsBlock(lines[index], lines[index + 1]) &&
      lines[index].trim()
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }

    blocks.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
  }

  return blocks.join("");
};

const orderMap = new Map(
  data.skills
    .slice()
    .sort((left, right) => left.name.localeCompare(right.name, "zh-CN"))
    .map((skill, index) => [skill.id, index]),
);

const aggregate = data.skills.reduce(
  (summary, skill) => {
    summary.views += skill.stats?.views ?? 0;
    summary.copies += skill.stats?.copies ?? 0;
    summary.mcpCalls += skill.stats?.mcp_calls ?? 0;
    summary.constraints += skill.constraints?.length ?? 0;
    summary.intents += skill.intentSignals?.length ?? 0;
    summary.entrypoints +=
      (skill.entrypoints?.required?.length ?? 0) + (skill.entrypoints?.optional?.length ?? 0);
    return summary;
  },
  { views: 0, copies: 0, mcpCalls: 0, constraints: 0, intents: 0, entrypoints: 0 },
);

const domainEntries = Object.entries(data.domainCounts).sort((left, right) => {
  if (right[1] !== left[1]) {
    return right[1] - left[1];
  }
  return left[0].localeCompare(right[0], "en");
});

const sortOptions = [
  { value: "name", label: "按名称" },
  { value: "views", label: "按浏览" },
  { value: "copies", label: "按复制" },
  { value: "signals", label: "按意图信号" },
];

const state = {
  search: "",
  status: "all",
  domain: "all",
  sort: "name",
  selectedId: "",
  copiedPromptId: "",
};

const skillsById = new Map(data.skills.map((skill) => [skill.id, skill]));

const formatDateTime = (value) =>
  new Date(value).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const formatList = (items = []) => {
  if (!items.length) {
    return `<p class="stat-label">暂无记录</p>`;
  }

  return `<ul class="detail-list">${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`;
};

const buildRequirementList = (skill) => {
  const runtime = (skill.requirements?.runtime ?? []).map((item) => `Runtime: ${item}`);
  const services = (skill.requirements?.services ?? []).map((item) => `Service: ${item}`);
  const files = (skill.requirements?.files ?? []).map((item) => `File: ${item}`);
  return [...runtime, ...services, ...files];
};

const getStatusLabel = (status) => {
  switch (status) {
    case "review":
      return "review";
    case "experimental":
      return "experimental";
    case "deprecated":
      return "deprecated";
    default:
      return "active";
  }
};

const getSortedSkills = () => {
  const filtered = data.skills.filter((skill) => {
    const haystack = [
      skill.id,
      skill.name,
      skill.summary,
      ...(skill.domains ?? []),
      ...(skill.intentSignals ?? []),
    ]
      .join(" ")
      .toLowerCase();

    const query = state.search.trim().toLowerCase();
    if (query && !haystack.includes(query)) {
      return false;
    }

    if (state.status !== "all" && displayStatus(skill) !== state.status) {
      return false;
    }

    if (state.domain !== "all" && !(skill.domains ?? []).includes(state.domain)) {
      return false;
    }

    return true;
  });

  const sorter = {
    name: (left, right) => left.name.localeCompare(right.name, "zh-CN"),
    views: (left, right) => (right.stats?.views ?? 0) - (left.stats?.views ?? 0),
    copies: (left, right) => (right.stats?.copies ?? 0) - (left.stats?.copies ?? 0),
    signals: (left, right) => (right.intentSignals?.length ?? 0) - (left.intentSignals?.length ?? 0),
  }[state.sort];

  return filtered.slice().sort((left, right) => {
    const primary = sorter(left, right);
    if (primary !== 0) {
      return primary;
    }
    return orderMap.get(left.id) - orderMap.get(right.id);
  });
};

const syncSelection = (skills) => {
  if (!skills.length) {
    state.selectedId = "";
    return null;
  }

  if (!skills.some((skill) => skill.id === state.selectedId)) {
    state.selectedId = skills[0].id;
  }

  return skills.find((skill) => skill.id === state.selectedId) ?? skills[0];
};

const selectSkill = (skillId) => {
  if (!skillsById.has(skillId)) {
    return;
  }

  state.selectedId = skillId;
  history.replaceState(null, "", `#${skillId}`);
  render();
};

const copyPrompt = async (skill) => {
  try {
    await navigator.clipboard.writeText(skill.prompt);
    state.copiedPromptId = skill.id;
    render();
    window.setTimeout(() => {
      if (state.copiedPromptId === skill.id) {
        state.copiedPromptId = "";
        render();
      }
    }, 1800);
  } catch (error) {
    console.error(error);
  }
};

const renderHero = () => {
  const topDomains = domainEntries.slice(0, 12);

  return `
    <section class="hero fade-up">
      <div class="hero-grid">
        <div class="hero-copy">
          <div class="hero-top">
            <p class="summary-chip fade-up">New brand, same real skill DNA</p>
            <h2 class="hero-title fade-up delay-1">M 的 skill</h2>
            <p class="hero-subtitle fade-up delay-2">
              把参考站里真实存在的技能清单、约束、入口文件和说明文档，重新排版成一座更像档案馆、
              也更适合浏览与筛选的技能网站。
            </p>
          </div>

          <div class="hero-bottom fade-up delay-3">
            <div class="read-order">
              <p class="section-kicker">Recommended Read Order</p>
              <ol class="order-list">
                ${data.recommendedReadOrder
                  .map(
                    (entry, index) => `
                      <li>
                        <span class="order-index">${String(index + 1).padStart(2, "0")}</span>
                        <span class="order-text">${escapeHtml(entry)}</span>
                      </li>
                    `,
                  )
                  .join("")}
              </ol>
            </div>

            <div class="hero-domains">
              <p class="section-kicker">Most Used Domains</p>
              <div class="domain-cloud">
                ${topDomains
                  .map(
                    ([domain, count]) => `
                      <span class="count-pill">${escapeHtml(domain)} <strong>${count}</strong></span>
                    `,
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </div>

        <div class="hero-side">
          <section class="stats-board fade-up delay-2">
            <p class="section-kicker">Library Scale</p>
            <div class="stat-grid">
              <div class="stat-cell">
                <span class="stat-number">${data.totalSkills}</span>
                <span class="stat-label">skills in archive</span>
              </div>
              <div class="stat-cell">
                <span class="stat-number">${data.totalDomains}</span>
                <span class="stat-label">distinct domains</span>
              </div>
              <div class="stat-cell">
                <span class="stat-number">${aggregate.entrypoints}</span>
                <span class="stat-label">entrypoint references</span>
              </div>
              <div class="stat-cell">
                <span class="stat-number">${aggregate.constraints}</span>
                <span class="stat-label">hard constraints</span>
              </div>
            </div>
            <p class="stat-note">
              每个技能都来自参考站运行时里的真实 manifest，再配上本地抓取到的 <code>SKILL.md</code>。
            </p>
          </section>

          <section class="manifest-panel fade-up delay-3">
            <p class="section-kicker">Source Runtime</p>
            <h3 class="manifest-title">Not a mockup. A live manifest remake.</h3>
            <p class="manifest-copy">${escapeHtml(data.sourceSummary || "真实技能库的再编排版本。")}</p>
            <div class="manifest-meta">
              <span class="meta-chip">source updated ${formatDateTime(data.sourceGeneratedAt || data.generatedAt)}</span>
              <span class="meta-chip">local export ${formatDateTime(data.generatedAt)}</span>
              <span class="meta-chip">${aggregate.views} total views captured</span>
            </div>
          </section>
        </div>
      </div>
    </section>
  `;
};

const renderStoryStrip = () => {
  return `
    <section class="story-strip">
      <article class="story-block fade-up">
        <p class="eyebrow">01 Real Payload</p>
        <h2>不是临摹截图，是把运行时技能库重新装帧。</h2>
        <p>标题、状态、领域、入口文件、约束、意图信号和统计都从真实数据抽取，不是手填样板。</p>
      </article>
      <article class="story-block fade-up delay-1">
        <p class="eyebrow">02 Faster Scan</p>
        <h2>给“找 skill”这件事重新做了阅读顺序。</h2>
        <p>先看海报级概览，再按状态、领域和关键词收窄，最后在右侧像工作台一样读详情和说明文档。</p>
      </article>
      <article class="story-block fade-up delay-2">
        <p class="eyebrow">03 Better Detail</p>
        <h2>技能不是一句简介，而是一整套边界与入口。</h2>
        <p>${aggregate.intents} 条意图信号、${aggregate.constraints} 条约束和 ${aggregate.entrypoints} 个入口路径都被保留下来。</p>
      </article>
    </section>
  `;
};

const renderSkillRow = (skill) => {
  const status = displayStatus(skill);
  const selected = state.selectedId === skill.id;

  return `
    <button
      class="skill-row ${selected ? "is-selected" : ""}"
      data-select-skill="${escapeAttribute(skill.id)}"
      ${selected ? 'aria-current="true"' : ""}
    >
      <div class="skill-row-head">
        <div class="skill-row-title">
          <p class="skill-path">${escapeHtml(skill.path)}</p>
          <h3>${escapeHtml(skill.name)}</h3>
        </div>
        <span class="status-pill status-inline status-${escapeAttribute(status)} ${selected ? "is-active" : ""}">
          ${escapeHtml(getStatusLabel(status))}
        </span>
      </div>
      <p class="skill-summary">${escapeHtml(skill.summary)}</p>
      <div class="skill-meta">
        ${skill.domains.map((domain) => `<span class="tag">${escapeHtml(domain)}</span>`).join("")}
      </div>
    </button>
  `;
};

const renderDetail = (skill) => {
  const requirements = buildRequirementList(skill);
  const status = displayStatus(skill);
  const promptCopied = state.copiedPromptId === skill.id;

  return `
    <section class="detail-panel">
      <div class="detail-scroll">
        <header class="detail-top">
          <p class="detail-kicker">Skill Sheet</p>
          <div class="detail-title">
            <div class="detail-meta-row">
              <span class="meta-chip detail-id">${escapeHtml(skill.id)}</span>
              <span class="status-pill status-inline status-${escapeAttribute(status)}">${escapeHtml(
                getStatusLabel(status),
              )}</span>
              ${skill.owners?.length ? `<span class="meta-chip">${escapeHtml(skill.owners.join(" · "))}</span>` : ""}
            </div>
            <h2>${escapeHtml(skill.name)}</h2>
          </div>
          <p class="detail-summary">${escapeHtml(skill.summary)}</p>
          <div class="detail-stats">
            <span class="stat-pill">${skill.stats?.views ?? 0} 次浏览</span>
            <span class="stat-pill">${skill.stats?.copies ?? 0} 次复制</span>
            <span class="stat-pill">${skill.stats?.mcp_calls ?? 0} 次 MCP 调用</span>
          </div>
        </header>

        <section class="detail-section">
          <h3>Domains</h3>
          <div class="detail-tags">
            ${skill.domains.map((domain) => `<span class="tag">${escapeHtml(domain)}</span>`).join("")}
          </div>
        </section>

        <section class="detail-section">
          <h3>Actions</h3>
          <div class="detail-action-row">
            <button class="action-button ${promptCopied ? "is-copied" : ""}" data-copy-prompt="${escapeAttribute(
              skill.id,
            )}">
              ${promptCopied ? "提示词已复制" : "复制使用提示词"}
            </button>
            <a class="link-button" href="${escapeAttribute(skill.sourceDocUrl)}" target="_blank" rel="noreferrer">查看原始 SKILL.md</a>
            <a class="link-button" href="${escapeAttribute(skill.sourceUrl)}" target="_blank" rel="noreferrer">打开原站详情</a>
          </div>
        </section>

        <section class="detail-section">
          <div class="detail-grid">
            <article class="detail-card">
              <h4>Entrypoints</h4>
              ${formatList([...(skill.entrypoints?.required ?? []), ...(skill.entrypoints?.optional ?? [])])}
            </article>
            <article class="detail-card">
              <h4>Requirements</h4>
              ${formatList(requirements)}
            </article>
            <article class="detail-card">
              <h4>Intent Signals</h4>
              ${formatList(skill.intentSignals)}
            </article>
            <article class="detail-card">
              <h4>Outputs</h4>
              ${formatList(skill.outputs?.artifacts ?? [])}
            </article>
          </div>
        </section>

        <section class="detail-section">
          <h3>Constraints</h3>
          ${formatList(skill.constraints)}
        </section>

        ${
          skill.notes?.length
            ? `
              <section class="detail-section">
                <h3>Notes</h3>
                ${formatList(skill.notes)}
              </section>
            `
            : ""
        }

        <section class="detail-section">
          <div class="doc-shell">
            <div class="doc-head">
              <div>
                <p class="doc-kicker">Local Document Copy</p>
                <h3>SKILL.md</h3>
              </div>
              <span class="meta-chip">${escapeHtml(skill.manifestPath)}</span>
            </div>
            <article class="doc-block">
              ${renderMarkdown(skill.markdown)}
            </article>
          </div>
        </section>
      </div>
    </section>
  `;
};

const renderWorkspace = () => {
  const skills = getSortedSkills();
  const selected = syncSelection(skills);
  const statuses = ["all", ...new Set(data.skills.map((skill) => displayStatus(skill)))];

  return `
    <section class="workspace">
      <section class="library-panel fade-up">
        <header class="panel-head">
          <div>
            <p class="eyebrow">Library</p>
            <h2>技能目录</h2>
          </div>
          <p>先把范围缩小，再把一个 skill 读透。</p>
        </header>

        <section class="filters">
          <div class="filter-row">
            <label class="filter-label" for="search">Search</label>
            <div class="search-wrap">
              <input
                id="search"
                class="search-input"
                type="search"
                placeholder="按名称、领域、简介或意图信号搜索"
                value="${escapeAttribute(state.search)}"
              />
            </div>
            <label class="filter-label" for="sort">Sort</label>
            <select id="sort" class="sort-select">
              ${sortOptions
                .map(
                  (option) => `
                    <option value="${escapeAttribute(option.value)}" ${
                      option.value === state.sort ? "selected" : ""
                    }>${escapeHtml(option.label)}</option>
                  `,
                )
                .join("")}
            </select>
          </div>

          <div class="filter-row">
            <span class="filter-label">Status</span>
            <div class="status-group">
              ${statuses
                .map(
                  (status) => `
                    <button
                      class="status-pill ${state.status === status ? "is-active" : ""}"
                      data-set-status="${escapeAttribute(status)}"
                    >
                      ${status === "all" ? "全部" : escapeHtml(getStatusLabel(status))}
                    </button>
                  `,
                )
                .join("")}
            </div>
          </div>

          <div class="filter-row">
            <span class="filter-label">Domain</span>
            <div class="domain-list">
              <button class="domain-chip ${state.domain === "all" ? "is-active" : ""}" data-set-domain="all">
                全部领域
                <small>${data.totalDomains}</small>
              </button>
              ${domainEntries
                .map(
                  ([domain, count]) => `
                    <button
                      class="domain-chip ${state.domain === domain ? "is-active" : ""}"
                      data-set-domain="${escapeAttribute(domain)}"
                    >
                      ${escapeHtml(domain)}
                      <small>${count}</small>
                    </button>
                  `,
                )
                .join("")}
            </div>
          </div>
        </section>

        <div class="result-meta">
          <span>${skills.length} / ${data.totalSkills} skills</span>
          <span>当前选中：${selected ? escapeHtml(selected.name) : "无"}</span>
        </div>

        ${
          skills.length
            ? `<div class="skill-list">${skills.map(renderSkillRow).join("")}</div>`
            : `
              <div class="empty-state">
                <p class="eyebrow">No Match</p>
                <h3>没有找到对应技能。</h3>
                <p>试试清空关键词，或者把状态与领域切回“全部”。</p>
              </div>
            `
        }
      </section>

      ${selected ? renderDetail(selected) : ""}
    </section>
  `;
};

const renderFooter = () => {
  return `
    <footer class="site-footer">
      <p>Built as a local remake of a live Skill Forge runtime.</p>
      <p class="footer-note">M 的 skill / exported ${formatDateTime(data.generatedAt)}</p>
    </footer>
  `;
};

const render = () => {
  app.innerHTML = `${renderHero()}${renderStoryStrip()}${renderWorkspace()}${renderFooter()}`;
};

app.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  if (target.id === "search") {
    state.search = target.value;
    render();
  }
});

app.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) {
    return;
  }

  if (target.id === "sort") {
    state.sort = target.value;
    render();
  }
});

app.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  const selectButton = target.closest("[data-select-skill]");
  if (selectButton) {
    selectSkill(selectButton.getAttribute("data-select-skill"));
    return;
  }

  const statusButton = target.closest("[data-set-status]");
  if (statusButton) {
    state.status = statusButton.getAttribute("data-set-status");
    render();
    return;
  }

  const domainButton = target.closest("[data-set-domain]");
  if (domainButton) {
    state.domain = domainButton.getAttribute("data-set-domain");
    render();
    return;
  }

  const copyButton = target.closest("[data-copy-prompt]");
  if (copyButton) {
    const skill = skillsById.get(copyButton.getAttribute("data-copy-prompt"));
    if (skill) {
      copyPrompt(skill);
    }
  }
});

window.addEventListener("hashchange", () => {
  const hash = window.location.hash.replace(/^#/, "");
  if (skillsById.has(hash)) {
    state.selectedId = hash;
    render();
  }
});

const initialHash = window.location.hash.replace(/^#/, "");
state.selectedId = skillsById.has(initialHash) ? initialHash : data.skills[0].id;

render();

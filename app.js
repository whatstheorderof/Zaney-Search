import { inject } from '@vercel/analytics';

import {
  PUZZLES_PER_THEME,
  THEMES,
  dayNumber,
  generatePuzzle,
  normalizeWords,
  puzzleCount,
  themeKeys,
  todayId,
  validatePuzzle,
} from "./data/search-engine.js";

inject();

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const STORAGE = {
  settings: "zaney-search-settings",
  stats: "zaney-search-stats",
};

const MODES = {
  daily: "Daily",
  relax: "Relax",
  timed: "Timed",
  twist: "Zaney Twist",
};

const defaultSettings = {
  mode: "daily",
  theme: "ocean",
};

let settings = loadJson(STORAGE.settings, defaultSettings);
let stats = loadJson(STORAGE.stats, {
  played: 0,
  wins: 0,
  currentStreak: 0,
  bestStreak: 0,
  bonusFound: 0,
  unlocked: {},
  seen: {},
});

let state = null;
let selecting = false;
let noticeTimer = null;
let timer = null;
let latestPuzzleJson = "";

function loadJson(key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key)) };
  } catch {
    return { ...fallback };
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function dailyTheme(dateId = todayId()) {
  const keys = themeKeys();
  return keys[dayNumber(dateId) % keys.length];
}

function buildGameSeed(mode) {
  if (mode === "daily") return todayId();
  return `${mode}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createGame(custom = null) {
  stopTimer();
  const mode = custom ? "custom" : settings.mode;
  const seed = custom?.seed || buildGameSeed(mode);
  const theme = custom?.themeKey || (mode === "daily" ? dailyTheme(seed) : settings.theme);
  const puzzle = generatePuzzle({
    id: custom?.id,
    mode: custom?.twist ? "twist" : mode,
    seed,
    theme,
    custom,
  });

  state = {
    puzzle,
    custom,
    mode,
    selected: [],
    found: new Set(),
    bonusFound: false,
    done: false,
    failed: false,
    startedAt: Date.now(),
    timeLimit: mode === "timed" ? 180 : 0,
  };

  startTimer();
}

function startTimer() {
  stopTimer();
  if (!state?.timeLimit) return;
  timer = setInterval(() => {
    if (!state || state.done) return stopTimer();
    if (secondsLeft() <= 0) {
      state.done = true;
      state.failed = true;
      finishGame();
      render();
    } else {
      renderTimer();
    }
  }, 1000);
}

function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function secondsLeft() {
  if (!state?.timeLimit) return 0;
  return Math.max(0, state.timeLimit - Math.floor((Date.now() - state.startedAt) / 1000));
}

function formatTime(total) {
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function renderTimer() {
  const node = $(".timer-value");
  if (node) node.textContent = formatTime(secondsLeft());
}

function coordKey(cell) {
  return `${cell.row},${cell.col}`;
}

function sameCell(a, b) {
  return a.row === b.row && a.col === b.col;
}

function isAdjacent(a, b) {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col)) <= 1;
}

function samePath(a, b) {
  return a.length === b.length && a.every((cell, index) => sameCell(cell, b[index]));
}

function reversed(path) {
  return [...path].reverse();
}

function pathText(path) {
  return path.map(({ row, col }) => state.puzzle.grid[row][col]).join("");
}

function foundPathKeys() {
  const keys = new Map();
  for (const [wordIndex, entry] of state.puzzle.words.entries()) {
    if (!state.found.has(entry.word)) continue;
    entry.path.forEach((cell) => keys.set(coordKey(cell), wordIndex % 8));
  }
  if (state.bonusFound && state.puzzle.bonus) {
    state.puzzle.bonus.path.forEach((cell) => keys.set(coordKey(cell), 8));
  }
  return keys;
}

function selectedKeys() {
  return new Set(state?.selected.map(coordKey) || []);
}

function addSelection(cell) {
  if (!canSelect() || !selecting) return;
  const current = state.selected;
  const existing = current.findIndex((item) => sameCell(item, cell));
  if (existing >= 0) {
    state.selected = current.slice(0, existing + 1);
    paintSelection();
    return;
  }
  const last = current[current.length - 1];
  if (!last || isAdjacent(last, cell)) {
    state.selected = [...current, cell];
    paintSelection();
  }
}

function paintSelection() {
  const keys = selectedKeys();
  $$("[data-cell]").forEach((node) => {
    node.classList.toggle("selected", keys.has(node.dataset.cell));
  });
}

function finishSelection() {
  if (!state || !state.selected.length) return;
  const path = state.selected;
  const match = findPathMatch(path);

  if (match?.bonus) {
    state.bonusFound = true;
    notify(`Bonus word found: ${match.word.toUpperCase()}`);
  } else if (match) {
    state.found.add(match.word);
    notify(`${match.word.toUpperCase()} found`);
  } else if (path.length >= 4) {
    notify(`${pathText(path).toUpperCase()} is not on this map`);
  }

  state.selected = [];

  if (!state.done && state.found.size === state.puzzle.words.length) {
    state.done = true;
    finishGame();
  }

  render();
}

function canSelect() {
  if (!state || state.failed) return false;
  if (!state.done) return true;
  return Boolean(state.puzzle.bonus && !state.bonusFound);
}

function findPathMatch(path) {
  const entries = [
    ...state.puzzle.words.filter((entry) => !state.found.has(entry.word)),
    ...(state.puzzle.bonus && !state.bonusFound ? [state.puzzle.bonus] : []),
  ];
  return entries.find((entry) => samePath(path, entry.path) || samePath(path, reversed(entry.path)));
}

function finishGame() {
  stopTimer();
  const puzzle = state.puzzle;
  const won = !state.failed && state.found.size === puzzle.words.length;
  const shouldTrack = state.mode === "daily" && !state.custom && !stats.seen[puzzle.id];

  if (won) {
    stats.unlocked[puzzle.themeKey] = true;
    if (state.bonusFound) stats.bonusFound += 1;
  }

  if (shouldTrack) {
    stats.seen[puzzle.id] = won ? "win" : "loss";
    stats.played += 1;
    if (won) {
      stats.wins += 1;
      stats.currentStreak += 1;
      stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
    } else {
      stats.currentStreak = 0;
    }
  }

  saveJson(STORAGE.stats, stats);
}

function shareText() {
  const puzzle = state.puzzle;
  const count = `${state.found.size}/${puzzle.words.length}`;
  const bonus = state.bonusFound ? " + bonus" : "";
  const mode = MODES[state.mode] || "Custom";
  return [
    `Zaney Search ${puzzle.seed}`,
    `${mode} ${puzzle.themeLabel}: ${count}${bonus}`,
    state.done && !state.failed ? "Illustration unlocked." : "Still searching.",
    `${location.origin}${location.pathname}`,
  ].join("\n");
}

async function shareGame() {
  const text = shareText();
  try {
    if (navigator.share) {
      await navigator.share({ title: "Zaney Search", text });
      return;
    }
    await navigator.clipboard.writeText(text);
    notify("Copied share text");
  } catch {
    notify("Share cancelled");
  }
}

function notify(message) {
  clearTimeout(noticeTimer);
  const node = $(".notice");
  if (node) node.textContent = message;
  noticeTimer = setTimeout(() => {
    const latest = $(".notice");
    if (latest) latest.textContent = "";
  }, 1900);
}

function renderTopbar() {
  return `
    <header class="topbar">
      <a class="brand" href="#">
        <span class="brand-word">
          <span>Zaney</span>
          <span>Search</span>
        </span>
        <span class="brand-doodle" aria-hidden="true"></span>
      </a>
      <div class="generator-callout">
        <span>Create endless puzzles!</span>
        <a href="#generator">Puzzle Generator</a>
      </div>
      ${renderModeTabs()}
      <div class="top-stats" aria-label="Player stats">
        <div><strong>${scorePoints().toLocaleString()}</strong><span>Points</span></div>
        <div><strong>${stats.currentStreak}</strong><span>Day Streak</span></div>
        <button class="menu-button" data-action="new" aria-label="New puzzle"><span></span><span></span><span></span></button>
      </div>
    </header>
  `;
}

function scorePoints() {
  return stats.wins * 250 + state.found.size * 35 + (state.bonusFound ? 100 : 0);
}

function renderModeTabs() {
  return `
    <div class="mode-bar" role="toolbar" aria-label="Game modes">
      <button class="mode-chip ${settings.mode === "daily" ? "selected" : ""}" data-mode="daily">
        <span class="mode-icon sun"></span>
        Daily
      </button>
      <button class="mode-chip ${settings.mode === "relax" ? "selected" : ""}" data-mode="relax">
        <span class="mode-icon leaf"></span>
        Relax
      </button>
      <button class="mode-chip ${settings.mode === "timed" ? "selected" : ""}" data-mode="timed">
        <span class="mode-icon clock"></span>
        Timed
      </button>
      <button class="mode-chip twist ${settings.mode === "twist" ? "selected" : ""}" data-mode="twist">
        Twist
      </button>
    </div>
  `;
}

function renderThemeControls() {
  const visibleTheme = settings.mode === "daily" && state?.puzzle ? state.puzzle.themeKey : settings.theme;
  return `
    <div class="tool-row">
      <label>
        <span>Theme</span>
        <select data-setting="theme" ${settings.mode === "daily" ? "disabled" : ""}>
          ${themeKeys()
            .map(
              (key) => `
                <option value="${key}" ${visibleTheme === key ? "selected" : ""}>${THEMES[key].label}</option>
              `,
            )
            .join("")}
        </select>
      </label>
      <span class="catalog-count">${puzzleCount().toLocaleString()} validated puzzles</span>
    </div>
  `;
}

function renderGrid() {
  const found = foundPathKeys();
  const selected = selectedKeys();
  const puzzle = state.puzzle;

  return `
    <div class="grid-wrap">
      <div class="letter-grid" style="--grid-size:${puzzle.size}" aria-label="Word search grid">
        ${puzzle.grid
          .map((row, rowIndex) =>
            row
              .map((letter, colIndex) => {
                const key = `${rowIndex},${colIndex}`;
                return `
                  <button
                    class="cell ${found.has(key) ? `found found-${found.get(key)}` : ""} ${selected.has(key) ? "selected" : ""}"
                    data-cell="${key}"
                    aria-label="${letter.toUpperCase()} row ${rowIndex + 1} column ${colIndex + 1}"
                  >
                    ${letter}
                  </button>
                `;
              })
              .join(""),
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderWordList() {
  return `
    <div class="word-list" aria-label="Words to find">
      ${state.puzzle.words
        .map(
          (entry, index) => `
            <span class="word-chip ${state.found.has(entry.word) ? "found" : ""}">
              <span class="check-dot dot-${index % 8}" aria-hidden="true"></span>
              ${entry.label}
            </span>
          `,
        )
        .join("")}
    </div>
  `;
}

function renderSidePanel() {
  const puzzle = state.puzzle;
  const complete = state.done && !state.failed;
  const timed = state.mode === "timed";
  const bonusLabel = puzzle.bonus
    ? state.bonusFound
      ? puzzle.bonus.label
      : `${puzzle.bonus.word.length} letters, hidden`
    : "None";

  return `
    <aside class="side-panel">
      <section class="words-panel">
        <h2><span></span>Words to Find<span></span></h2>
        ${renderWordList()}
      </section>

      <section class="bonus-box ${state.bonusFound ? "found" : ""}">
        <span><i aria-hidden="true"></i> Bonus word (hidden)</span>
        <strong>${bonusLabel}</strong>
      </section>

      <section class="unlock-box ${complete ? "unlocked" : ""}">
        <div class="unlock-copy">
          <span>${complete ? "Puzzle complete!" : "Complete to unlock"}</span>
          <strong>${puzzle.scene}</strong>
        </div>
        ${renderIllustration(puzzle.themeKey, complete)}
      </section>

      <button class="primary" data-action="share" ${state.found.size || state.done ? "" : "disabled"}>Share your find</button>

      <div class="ad-slot" aria-label="Advertisement">
        <span>Advertisement</span>
        <strong>Reserved for Google AdSense</strong>
      </div>
    </aside>
  `;
}

function renderBoardFooter() {
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  const timeLabel = state.timeLimit ? formatTime(secondsLeft()) : formatTime(elapsed);
  return `
    <footer class="board-footer">
      <div><span>Found</span><strong>${state.found.size}<small>/${state.puzzle.words.length}</small></strong></div>
      <div><span>${state.timeLimit ? "Time Left" : "Time"}</span><strong class="timer-value">${timeLabel}</strong></div>
      <div><span>Best Streak</span><strong>${stats.bestStreak}<small> days</small></strong></div>
      <button class="footer-new" data-action="new"><span aria-hidden="true"></span>New Puzzle</button>
      <button class="gear-button" data-action="share" aria-label="Share">Share</button>
    </footer>
  `;
}

function renderSceneRail(side) {
  const label = state.puzzle.themeLabel;
  return `
    <aside class="scene-rail ${side}" aria-hidden="true">
      ${side === "left" ? `<div class="hanging-sign"><span>${label}</span><i></i></div><div class="crab-art"></div>` : `<div class="lighthouse-art"></div>`}
    </aside>
  `;
}

function renderIllustration(themeKey, unlocked) {
  const locked = unlocked ? "" : "locked";
  const content = {
    ocean: `<circle cx="70" cy="56" r="22"/><path d="M18 108c28-22 52-22 80 0s52 22 80 0"/><path d="M118 83c20-13 36-12 48 3-14 13-30 14-48-3Z"/><path d="M43 96c6-20 15-27 27-22-2 16-11 25-27 22Z"/>`,
    forest: `<path d="M30 114 57 38l27 76Z"/><path d="M76 114 105 28l35 86Z"/><path d="M116 113c7-24 19-34 36-29 0 22-12 32-36 29Z"/><circle cx="48" cy="80" r="5"/>`,
    space: `<circle cx="87" cy="70" r="34"/><circle cx="122" cy="42" r="10"/><path d="M28 112c34-28 83-31 134-8"/><path d="M52 40 66 52 52 64 38 52Z"/>`,
    candy: `<path d="M54 44h76v55H54z"/><path d="m54 44-22 15 22 15M130 44l22 15-22 15"/><circle cx="92" cy="71" r="20"/><path d="M80 59c12 15 22 21 36 23"/>`,
    music: `<path d="M70 34v70"/><path d="M70 38h58v48"/><circle cx="55" cy="106" r="16"/><circle cx="113" cy="88" r="16"/><path d="M28 62c18-19 35-19 53 0"/>`,
    garden: `<path d="M91 112V69"/><circle cx="91" cy="58" r="15"/><circle cx="73" cy="64" r="15"/><circle cx="109" cy="64" r="15"/><path d="M39 114c13-29 33-35 57-18M98 101c19-22 38-22 57 0"/>`,
    city: `<path d="M30 113V58h28v55M72 113V34h34v79M119 113V70h33v43"/><path d="M80 49h8M96 49h8M80 69h8M96 69h8M39 74h8M128 85h8"/>`,
    kitchen: `<path d="M48 95h89l-12 19H60z"/><path d="M69 78c-12-20 4-25-1-43M94 78c-12-20 4-25-1-43M119 78c-12-20 4-25-1-43"/><path d="M37 83h111"/>`,
  }[themeKey];

  return `
    <svg class="theme-art ${locked}" viewBox="0 0 184 132" role="img" aria-label="${unlocked ? "Unlocked scene" : "Locked scene"}">
      <rect x="8" y="8" width="168" height="116" rx="8"></rect>
      <g>${content}</g>
    </svg>
  `;
}

function renderGame() {
  const puzzle = state.puzzle;
  const twistNote = puzzle.twistCount ? `<span>${puzzle.twistCount} twist paths</span>` : "";
  const failed = state.failed ? `<span class="rare-note">Time up</span>` : "";

  return `
    <div class="shell game-shell">
      ${renderTopbar()}
      <main class="game-layout">
        ${renderSceneRail("left")}
        <section class="play-area">
          <div class="game-head">
            <div>
              <h1>${puzzle.themeLabel} search</h1>
              <p>
                <span>${puzzle.seed}</span>
                <span>${state.found.size}/${puzzle.words.length} found</span>
                ${twistNote}
                ${failed}
              </p>
            </div>
            <div class="notice" role="status"></div>
          </div>
          ${renderThemeControls()}
          ${renderGrid()}
          ${renderBoardFooter()}
        </section>
        ${renderSidePanel()}
        ${renderSceneRail("right")}
      </main>
    </div>
  `;
}

function renderGenerator() {
  return `
    <div class="shell">
      ${renderTopbar()}
      <main class="generator-layout">
        <section class="generator-panel">
          <h1>Puzzle generator</h1>
          <form id="generator-form">
            <label>
              <span>Theme name</span>
              <input name="title" autocomplete="off" placeholder="Birthday reef" />
            </label>
            <label>
              <span>Words</span>
              <textarea name="words" rows="7" placeholder="coral, shell, tide, pearl, lagoon, anchor, island, dolphin" required></textarea>
            </label>
            <label>
              <span>Bonus word</span>
              <input name="bonus" autocomplete="off" placeholder="treasure" />
            </label>
            <label class="toggle">
              <input type="checkbox" name="twist" />
              <span>Add Zaney Twist paths</span>
            </label>
            <button class="primary" type="submit">Create puzzle</button>
          </form>
        </section>
        <section class="generator-output">
          <div class="output-status">${puzzleCount().toLocaleString()} built-in finishable puzzles. Custom puzzles are validated before sharing.</div>
          <pre id="puzzle-output"></pre>
          <button data-action="copy-puzzle" disabled>Copy JSON</button>
          <a class="custom-link" href="#" hidden>Play custom puzzle</a>
        </section>
      </main>
    </div>
  `;
}

function isGenerator() {
  return location.hash === "#generator";
}

function parseCustomPuzzle() {
  if (!location.hash.startsWith("#puzzle=")) return null;
  try {
    const payload = JSON.parse(atob(decodeURIComponent(location.hash.replace("#puzzle=", ""))));
    const words = normalizeWords(payload.words || [], 12);
    if (words.length < 6) return null;
    return {
      id: payload.id || `custom-${Date.now()}`,
      seed: payload.seed || "custom",
      title: payload.title || "Custom search",
      themeKey: THEMES[payload.themeKey] ? payload.themeKey : "ocean",
      words,
      bonus: normalizeWords([payload.bonus || ""], 12)[0],
      size: Number(payload.size) || 12,
      twist: Boolean(payload.twist),
    };
  } catch {
    return null;
  }
}

function render() {
  if (isGenerator()) {
    stopTimer();
    $("#app").innerHTML = renderGenerator();
    bindEvents();
    return;
  }

  const custom = parseCustomPuzzle();
  const shouldCreate = !state || (custom ? state.puzzle.id !== custom.id : state.custom || state.mode !== settings.mode);
  if (shouldCreate) createGame(custom);
  $("#app").innerHTML = renderGame();
  bindEvents();
}

function updateSetting(key, value) {
  settings = { ...settings, [key]: value };
  saveJson(STORAGE.settings, settings);
  createGame();
  render();
}

function bindEvents() {
  $$("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => updateSetting("mode", button.dataset.mode));
  });

  $$("[data-setting]").forEach((control) => {
    control.addEventListener("change", () => updateSetting(control.dataset.setting, control.value));
  });

  $$("[data-action='new']").forEach((button) => {
    button.addEventListener("click", () => {
      if (settings.mode === "daily") settings.mode = "relax";
      createGame();
      render();
    });
  });

  $$("[data-action='share']").forEach((button) => button.addEventListener("click", shareGame));

  const grid = $(".letter-grid");
  if (grid) {
    grid.addEventListener("pointerdown", handlePointerDown);
    grid.addEventListener("pointermove", handlePointerMove);
  }

  const form = $("#generator-form");
  if (form) form.addEventListener("submit", handleGenerator);

  const copy = $("[data-action='copy-puzzle']");
  if (copy) copy.addEventListener("click", copyPuzzleJson);
}

function cellFromEvent(event) {
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-cell]");
  if (!target) return null;
  const [row, col] = target.dataset.cell.split(",").map(Number);
  return { row, col };
}

function handlePointerDown(event) {
  const cell = event.target.closest("[data-cell]");
  if (!cell || !canSelect()) return;
  event.preventDefault();
  const [row, col] = cell.dataset.cell.split(",").map(Number);
  selecting = true;
  state.selected = [{ row, col }];
  paintSelection();
}

function handlePointerMove(event) {
  if (!selecting) return;
  const cell = cellFromEvent(event);
  if (cell) addSelection(cell);
}

function handlePointerUp() {
  if (!selecting) return;
  selecting = false;
  finishSelection();
}

function handleGenerator(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const words = normalizeWords(String(form.get("words") || "").split(/[\s,]+/), 12);
  const output = $("#puzzle-output");
  const copy = $("[data-action='copy-puzzle']");
  const link = $(".custom-link");

  if (words.length < 6) {
    output.textContent = "Add at least 6 words, each 4 to 12 letters.";
    return;
  }

  const puzzle = {
    id: `custom-${todayId()}-${words[0]}`,
    seed: `custom-${todayId()}`,
    title: String(form.get("title") || "Custom search").trim(),
    themeKey: settings.theme || "ocean",
    words: words.slice(0, 10),
    bonus: normalizeWords([form.get("bonus") || ""], 12)[0],
    size: 12,
    twist: Boolean(form.get("twist")),
  };

  const generated = generatePuzzle({
    id: puzzle.id,
    mode: puzzle.twist ? "twist" : "custom",
    seed: puzzle.seed,
    theme: puzzle.themeKey,
    custom: puzzle,
  });

  if (!validatePuzzle(generated)) {
    output.textContent = "This set could not be validated. Try shorter words.";
    return;
  }

  latestPuzzleJson = JSON.stringify({ ...puzzle, placedWords: generated.words, bonusPlacement: generated.bonus }, null, 2);
  output.textContent = latestPuzzleJson;
  copy.disabled = false;
  const compact = { ...puzzle };
  link.href = `#puzzle=${encodeURIComponent(btoa(JSON.stringify(compact)))}`;
  link.hidden = false;
}

async function copyPuzzleJson() {
  if (!latestPuzzleJson) return;
  await navigator.clipboard.writeText(latestPuzzleJson);
  $("[data-action='copy-puzzle']").textContent = "Copied";
}

document.addEventListener("pointerup", handlePointerUp);
window.addEventListener("hashchange", () => {
  state = null;
  render();
});

createGame(parseCustomPuzzle());
render();

export const PUZZLES_PER_THEME = 700;

export const THEMES = {
  ocean: {
    label: "Ocean",
    scene: "Underwater reef",
    words: [
      "coral",
      "reef",
      "whale",
      "shell",
      "tide",
      "pearl",
      "lagoon",
      "anchor",
      "island",
      "dolphin",
      "kelp",
      "marina",
      "current",
      "seahorse",
      "grotto",
      "harbor",
      "splash",
      "sailor",
    ],
    bonus: ["treasure", "starfish", "moonpool", "shipwreck"],
  },
  forest: {
    label: "Forest",
    scene: "Lantern woodland",
    words: [
      "moss",
      "cedar",
      "acorn",
      "fern",
      "grove",
      "trail",
      "bark",
      "canopy",
      "thicket",
      "willow",
      "hazel",
      "sprout",
      "meadow",
      "bramble",
      "lichen",
      "timber",
      "orchard",
      "brook",
    ],
    bonus: ["firefly", "evergreen", "wildflower", "sunbeam"],
  },
  space: {
    label: "Space",
    scene: "Cosmic observatory",
    words: [
      "orbit",
      "comet",
      "lunar",
      "rocket",
      "planet",
      "nebula",
      "meteor",
      "galaxy",
      "cosmos",
      "eclipse",
      "launch",
      "starlit",
      "crater",
      "saturn",
      "apollo",
      "signal",
      "module",
      "zenith",
    ],
    bonus: ["stardust", "moonrise", "telescope", "spacesuit"],
  },
  candy: {
    label: "Candy",
    scene: "Sugar parade",
    words: [
      "sweet",
      "fudge",
      "taffy",
      "caramel",
      "bonbon",
      "sherbet",
      "lollipop",
      "sprinkle",
      "toffee",
      "nougat",
      "gummy",
      "cocoa",
      "wafer",
      "icing",
      "truffle",
      "marzipan",
      "sundae",
      "cookie",
    ],
    bonus: ["gumdrop", "jellybean", "peppermint", "shortcake"],
  },
  music: {
    label: "Music",
    scene: "Backstage jam",
    words: [
      "album",
      "audio",
      "banjo",
      "bass",
      "choir",
      "chord",
      "disco",
      "drums",
      "flute",
      "groove",
      "harp",
      "lyric",
      "opera",
      "piano",
      "rhythm",
      "salsa",
      "synth",
      "tempo",
    ],
    bonus: ["encore", "harmony", "soundcheck", "headliner"],
  },
  garden: {
    label: "Garden",
    scene: "Greenhouse bloom",
    words: [
      "basil",
      "bloom",
      "clover",
      "daisy",
      "floral",
      "herbs",
      "petal",
      "pollen",
      "rose",
      "seed",
      "sprout",
      "tulip",
      "violet",
      "water",
      "zinnia",
      "planter",
      "compost",
      "trellis",
    ],
    bonus: ["sunflower", "buttercup", "greenhouse", "ladybird"],
  },
  city: {
    label: "City",
    scene: "Neon street map",
    words: [
      "metro",
      "plaza",
      "tower",
      "bridge",
      "market",
      "avenue",
      "signal",
      "corner",
      "street",
      "subway",
      "ticket",
      "museum",
      "parade",
      "harbor",
      "skylit",
      "window",
      "station",
      "courier",
    ],
    bonus: ["crosswalk", "bookshop", "nightbus", "skyscraper"],
  },
  kitchen: {
    label: "Kitchen",
    scene: "Cosy cafe counter",
    words: [
      "spoon",
      "sugar",
      "toast",
      "apron",
      "baker",
      "butter",
      "citrus",
      "cookie",
      "dinner",
      "flour",
      "garlic",
      "kettle",
      "ladle",
      "pepper",
      "pickle",
      "recipe",
      "simmer",
      "whisk",
    ],
    bonus: ["cupcake", "pancake", "shortbread", "breakfast"],
  },
};

const LETTERS = "etaoinshrdlucmfwypvbgkqjxz";
const DIRECTIONS = [
  [-1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, -1],
];
const CARDINALS = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

export function themeKeys() {
  return Object.keys(THEMES);
}

export function puzzleCount() {
  return themeKeys().length * PUZZLES_PER_THEME;
}

export function hashString(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function todayId(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function dayNumber(dateId = todayId()) {
  return Math.floor(new Date(`${dateId}T00:00:00`).getTime() / 86400000);
}

export function normalizeWords(words, maxLength = 10) {
  const seen = new Set();
  return words
    .map((word) => String(word || "").toLowerCase().replace(/[^a-z]/g, ""))
    .filter((word) => word.length >= 4 && word.length <= maxLength)
    .filter((word) => {
      if (seen.has(word)) return false;
      seen.add(word);
      return true;
    });
}

function rngFrom(seed) {
  let value = hashString(seed) || 1;
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function choose(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

function shuffle(items, rng) {
  return [...items]
    .map((item) => ({ item, score: rng() }))
    .sort((a, b) => a.score - b.score)
    .map(({ item }) => item);
}

function inBounds(size, row, col) {
  return row >= 0 && row < size && col >= 0 && col < size;
}

function straightPath(size, word, rng) {
  const [dr, dc] = choose(rng, DIRECTIONS);
  const row = Math.floor(rng() * size);
  const col = Math.floor(rng() * size);
  const endRow = row + dr * (word.length - 1);
  const endCol = col + dc * (word.length - 1);
  if (!inBounds(size, endRow, endCol)) return null;
  return Array.from({ length: word.length }, (_, index) => ({
    row: row + dr * index,
    col: col + dc * index,
  }));
}

function bentPath(size, word, rng) {
  if (word.length < 5) return straightPath(size, word, rng);
  const first = choose(rng, CARDINALS);
  const secondOptions = CARDINALS.filter(([dr, dc]) => dr !== -first[0] || dc !== -first[1]);
  const second = choose(rng, secondOptions);
  const split = 2 + Math.floor(rng() * Math.max(1, word.length - 3));
  const row = Math.floor(rng() * size);
  const col = Math.floor(rng() * size);
  const path = [];

  for (let index = 0; index < split; index += 1) {
    path.push({ row: row + first[0] * index, col: col + first[1] * index });
  }

  const pivot = path[path.length - 1];
  for (let index = 1; path.length < word.length; index += 1) {
    path.push({ row: pivot.row + second[0] * index, col: pivot.col + second[1] * index });
  }

  const keys = new Set(path.map((cell) => `${cell.row},${cell.col}`));
  if (keys.size !== path.length) return null;
  if (path.some((cell) => !inBounds(size, cell.row, cell.col))) return null;
  return path;
}

function canPlace(grid, word, path) {
  return path.every(({ row, col }, index) => !grid[row][col] || grid[row][col] === word[index]);
}

function writeWord(grid, word, path) {
  path.forEach(({ row, col }, index) => {
    grid[row][col] = word[index];
  });
}

function placeWord(grid, entry, rng, useTwist) {
  for (let attempt = 0; attempt < 900; attempt += 1) {
    const path = useTwist && attempt < 520 ? bentPath(grid.length, entry.word, rng) : straightPath(grid.length, entry.word, rng);
    if (path && canPlace(grid, entry.word, path)) {
      writeWord(grid, entry.word, path);
      return { ...entry, path, twist: path.some((cell, index) => index > 1 && directionChanged(path, index)) };
    }
  }
  return null;
}

function directionChanged(path, index) {
  const prev = path[index - 1];
  const before = path[index - 2];
  const current = path[index];
  return current.row - prev.row !== prev.row - before.row || current.col - prev.col !== prev.col - before.col;
}

function fillGrid(grid, rng) {
  return grid.map((row) =>
    row.map((letter) => letter || LETTERS[Math.floor(Math.pow(rng(), 1.8) * LETTERS.length)]),
  );
}

export function generatePuzzle(options = {}) {
  const keys = themeKeys();
  const mode = options.mode || "daily";
  const seed = String(options.seed || todayId());
  const autoTheme = keys[hashString(seed) % keys.length];
  const themeKey = options.theme && THEMES[options.theme] ? options.theme : autoTheme;
  const theme = THEMES[themeKey];
  const customWords = options.custom?.words ? normalizeWords(options.custom.words, Number(options.custom.size) || 12) : null;
  const size = Math.max(10, Math.min(14, Number(options.custom?.size || options.size || (mode === "timed" ? 13 : 12))));
  const wordCount = Math.max(6, Math.min(10, Number(options.wordCount || (mode === "timed" ? 9 : 8))));
  const rng = rngFrom(`${seed}:${themeKey}:pick`);
  const picked = customWords?.slice(0, 10) || shuffle(normalizeWords(theme.words, size), rng).slice(0, wordCount);
  const bonusWord = normalizeWords([options.custom?.bonus || choose(rng, theme.bonus)], size).find((word) => !picked.includes(word));
  const entries = [
    ...picked.map((word, index) => ({ word, label: word.toUpperCase(), bonus: false, order: index })),
    ...(bonusWord ? [{ word: bonusWord, label: bonusWord.toUpperCase(), bonus: true, order: picked.length }] : []),
  ].sort((a, b) => b.word.length - a.word.length);

  for (let retry = 0; retry < 35; retry += 1) {
    const placeRng = rngFrom(`${seed}:${themeKey}:place:${retry}`);
    const grid = Array.from({ length: size }, () => Array(size).fill(""));
    const placed = [];
    let failed = false;

    for (const entry of entries) {
      const shouldTwist = mode === "twist" && (entry.bonus || entry.order % 3 === 0);
      const placement = placeWord(grid, entry, placeRng, shouldTwist);
      if (!placement) {
        failed = true;
        break;
      }
      placed.push(placement);
    }

    if (!failed) {
      const finalGrid = fillGrid(grid, placeRng);
      const words = placed
        .filter((entry) => !entry.bonus)
        .sort((a, b) => a.order - b.order);
      const bonus = placed.find((entry) => entry.bonus) || null;
      return {
        id: options.id || `${mode}-${themeKey}-${seed}`,
        seed,
        mode,
        themeKey,
        themeLabel: theme.label,
        scene: theme.scene,
        size,
        grid: finalGrid,
        words,
        bonus,
        twistCount: placed.filter((entry) => entry.twist).length,
      };
    }
  }

  throw new Error(`Could not generate finishable puzzle for ${themeKey}:${seed}.`);
}

export function validatePuzzle(puzzle) {
  if (!puzzle || !Array.isArray(puzzle.grid) || !puzzle.grid.length) return false;
  const size = puzzle.grid.length;
  const entries = [...(puzzle.words || []), ...(puzzle.bonus ? [puzzle.bonus] : [])];
  return entries.every((entry) => {
    if (!entry.word || !Array.isArray(entry.path) || entry.path.length !== entry.word.length) return false;
    return entry.path.every(({ row, col }, index) => {
      return inBounds(size, row, col) && puzzle.grid[row][col] === entry.word[index];
    });
  });
}

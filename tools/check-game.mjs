import fs from "node:fs";
import {
  PUZZLES_PER_THEME,
  generatePuzzle,
  puzzleCount,
  themeKeys,
  validatePuzzle,
} from "../data/search-engine.js";

const required = ["index.html", "styles.css", "app.js", "vercel.json", "data/search-engine.js"];
for (const file of required) {
  if (!fs.existsSync(file)) throw new Error(`Missing ${file}.`);
}

let checked = 0;
for (const theme of themeKeys()) {
  for (let index = 0; index < PUZZLES_PER_THEME; index += 1) {
    const seed = `catalog-${theme}-${index}`;
    const puzzle = generatePuzzle({ mode: index % 11 === 0 ? "twist" : "daily", theme, seed });
    if (!validatePuzzle(puzzle)) {
      throw new Error(`Invalid puzzle: ${theme} ${index}`);
    }
    checked += 1;
  }
}

if (checked !== puzzleCount()) {
  throw new Error(`Expected ${puzzleCount()} puzzles, checked ${checked}.`);
}

console.log(`OK: ${checked.toLocaleString()} finishable Zaney Search puzzles validated.`);

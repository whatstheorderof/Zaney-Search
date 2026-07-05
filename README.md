# Zaney Search

Zaney Search is a static, Vercel-ready word-search game.

## What is included

- Daily word-search puzzle
- Relax, Timed, and Zaney Twist modes
- 5,600 generated puzzle slots across illustrated themes
- Validation tooling that checks every advertised puzzle is finishable
- Hidden bonus word in every puzzle
- Shareable results through the native share sheet or clipboard fallback
- Local daily streak and play stats
- Unlock illustration after every completed puzzle
- Generator page at `#generator` for creating and validating custom puzzles
- A quiet ad placement ready for Google AdSense wiring once an AdSense account and publisher id exist

## Local use

Open `index.html` directly, or serve the folder:

```bash
python3 -m http.server 4173
```

## Validation

Run the checker before shipping:

```bash
npm run check
```

The checker generates every built-in puzzle slot and verifies that every target word and bonus word has a valid path in the final grid.

## Generator

Open `#generator`, enter at least six words, optionally add a bonus word, and create a custom puzzle. The generator validates the puzzle before producing JSON or a shareable link.

## Deploying

Push this folder to GitHub, import the repo in Vercel, and use the default static deployment settings.

For Google Ads, add the AdSense script and publisher id after account approval. The app already reserves a non-invasive ad slot.

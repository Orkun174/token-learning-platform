// Prints a Markdown coverage table for the GitHub job summary.
// Usage: node coverage-summary.mjs <label> <path to coverage-summary.json>
import { existsSync, readFileSync } from 'node:fs';

const [label, file] = process.argv.slice(2);
const THRESHOLD = 50;

if (!existsSync(file)) {
  console.log(`### ${label} coverage\n\nNo coverage report was produced (the tests did not run).`);
  process.exit(0);
}

const { total } = JSON.parse(readFileSync(file, 'utf8'));
const rows = ['lines', 'statements', 'functions', 'branches'].map((key) => {
  const { pct, covered, total: all } = total[key];
  const mark = pct >= THRESHOLD ? '✅' : '❌';
  return `| ${key} | ${pct}% | ${covered}/${all} | ${mark} |`;
});

console.log(
  [
    `### ${label} coverage (minimum ${THRESHOLD}%)`,
    '',
    '| Metric | Coverage | Covered | Gate |',
    '|---|---:|---:|:---:|',
    ...rows,
    '',
  ].join('\n'),
);

// Writes the SonarQube static-analysis and technical-debt report (#172).
// Usage: SONAR_HOST_URL=... SONAR_TOKEN=... node sonar-report.mjs <project key> <output folder>
// Output: <folder>/sonar-report.md (also printed) and <folder>/sonar-report.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [projectKey, outDir = 'sonar-report'] = process.argv.slice(2);
const host = process.env.SONAR_HOST_URL ?? 'http://localhost:9000';
const auth = 'Basic ' + Buffer.from(`${process.env.SONAR_TOKEN}:`).toString('base64');

async function api(path) {
  const res = await fetch(`${host}${path}`, { headers: { Authorization: auth } });
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

const METRICS = {
  ncloc: 'Lines of code',
  bugs: 'Bugs',
  vulnerabilities: 'Vulnerabilities',
  security_hotspots: 'Security hotspots',
  code_smells: 'Code smells',
  coverage: 'Coverage (%)',
  duplicated_lines_density: 'Duplicated lines (%)',
  sqale_index: 'Technical debt',
  sqale_debt_ratio: 'Technical debt ratio (%)',
  sqale_rating: 'Maintainability rating',
  reliability_rating: 'Reliability rating',
  security_rating: 'Security rating',
};
const RATING = { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E' };

const formatValue = (metric, value) => {
  if (value === undefined) return '–';
  if (metric.endsWith('_rating')) return RATING[Math.round(Number(value))] ?? value;
  if (metric === 'sqale_index') {
    const minutes = Number(value);
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
  }
  return value;
};

const { component } = await api(
  `/api/measures/component?component=${projectKey}&metricKeys=${Object.keys(METRICS).join(',')}`,
);
const measures = Object.fromEntries(component.measures.map((m) => [m.metric, m.value]));
const { projectStatus } = await api(`/api/qualitygates/project_status?projectKey=${projectKey}`);
const issues = await api(`/api/issues/search?components=${projectKey}&resolved=false&ps=100&s=SEVERITY&asc=false`);

const severityOf = (issue) => issue.impacts?.[0]?.severity ?? issue.severity ?? '';
const qualityOf = (issue) => issue.impacts?.[0]?.softwareQuality ?? issue.type ?? '';
const fileOf = (issue) => issue.component.replace(`${projectKey}:`, '');

const date = new Date().toISOString().slice(0, 10);
const md = [
  `# SonarQube Report – Token Learning Platform`,
  '',
  `- **Date:** ${date}`,
  `- **Commit:** \`${process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'}\``,
  `- **Quality gate:** ${projectStatus.status === 'OK' ? '✅ Passed' : `❌ ${projectStatus.status}`}`,
  '',
  '## Measures',
  '',
  '| Measure | Value |',
  '|---|---:|',
  ...Object.entries(METRICS).map(([key, label]) => `| ${label} | ${formatValue(key, measures[key])} |`),
  '',
  '## Quality gate conditions',
  '',
  '| Metric | Status | Actual | Threshold |',
  '|---|---|---:|---:|',
  ...(projectStatus.conditions ?? []).map(
    (c) => `| ${c.metricKey} | ${c.status} | ${c.actualValue ?? '–'} | ${c.comparator ?? ''} ${c.errorThreshold ?? ''} |`,
  ),
  '',
  `## Open issues (${issues.total})`,
  '',
  issues.total === 0
    ? 'No open issues.'
    : [
        '| Severity | Quality | File | Line | Rule | Message | Effort |',
        '|---|---|---|---:|---|---|---:|',
        ...issues.issues.map(
          (i) =>
            `| ${severityOf(i)} | ${qualityOf(i)} | \`${fileOf(i)}\` | ${i.line ?? ''} | ${i.rule} | ${i.message.replaceAll('|', '\\|')} | ${i.effort ?? ''} |`,
        ),
      ].join('\n'),
  '',
].join('\n');

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'sonar-report.md'), md);
writeFileSync(
  join(outDir, 'sonar-report.json'),
  JSON.stringify({ date, qualityGate: projectStatus, measures, issues: issues.issues }, null, 2),
);
console.log(md);

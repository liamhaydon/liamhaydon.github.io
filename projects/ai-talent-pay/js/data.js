// Shared data layer: loads the raw CSV once, parses it, and exposes helpers.
// Every number on the site is computed here in the browser from data/salaries.csv.

const FAMILIES = ['AI/ML', 'Data Science', 'Data Engineering', 'Analytics'];
const EXP_LABEL = { EN: 'Entry', MI: 'Mid', SE: 'Senior', EX: 'Executive' };
const EXP_ORDER = ['EN', 'MI', 'SE', 'EX'];

// Group 400+ free-text job titles into four role families by keyword.
// Order matters: "ML Data Scientist" counts as AI/ML, "Analytics Engineer" as Data Engineering.
function roleFamily(title) {
  if (/Machine Learning|\bML\b|\bAI\b|Artificial Intelligence|Deep Learning|Computer Vision|NLP|Applied Scientist|Prompt/.test(title)) return 'AI/ML';
  if (/Data Scien/.test(title)) return 'Data Science';
  if (/Data Engineer|Analytics Engineer|Data Architect|Big Data|ETL|Data Platform/.test(title)) return 'Data Engineering';
  if (/Analyst|Analytics|Business Intelligence|\bBI\b/.test(title)) return 'Analytics';
  return 'Other';
}

// CSS custom property -> color string (so canvas / Chart.js follow light & dark mode).
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
function familyColor(fam) {
  return cssVar('--series-' + (FAMILIES.indexOf(fam) + 1));
}

let _cache = null;
async function loadSalaries() {
  if (_cache) return _cache;
  const res = await fetch('data/salaries.csv');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const lines = (await res.text()).trim().split('\n');
  // Columns: work_year,experience_level,employment_type,job_title,salary,salary_currency,
  //          salary_in_usd,employee_residence,remote_ratio,company_location,company_size
  _cache = lines.slice(1).map(line => {
    const v = line.split(',');
    return {
      year: +v[0], exp: v[1], type: v[2], title: v[3], usd: +v[6],
      remote: +v[8], loc: v[9], size: v[10], fam: roleFamily(v[3]),
    };
  });
  return _cache;
}

// The common analysis slice: full-time roles at US-based companies.
function usFullTime(rows, minYear = 2022) {
  return rows.filter(r => r.type === 'FT' && r.loc === 'US' && r.year >= minYear);
}

// Quantile with linear interpolation on a pre-sorted array.
function quantile(sorted, p) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}
function summarize(values) {
  const s = Float64Array.from(values).sort();
  return { n: s.length, p10: quantile(s, .1), p25: quantile(s, .25), median: quantile(s, .5), p75: quantile(s, .75), p90: quantile(s, .9) };
}
function groupBy(rows, keyFn) {
  const m = new Map();
  for (const r of rows) { const k = keyFn(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
}

const fmtK = n => '$' + Math.round(n / 1000) + 'k';
const fmtUSD = n => '$' + Math.round(n).toLocaleString('en-US');
const fmtInt = n => n.toLocaleString('en-US');
const fmtPct = (n, d = 0) => (n * 100).toFixed(d) + '%';

function showStatus(el, err) {
  el.className = 'status error';
  el.innerHTML = location.protocol === 'file:'
    ? 'This page loads <code>data/salaries.csv</code> with <code>fetch()</code>, which browsers block on <code>file://</code>. Run <code>python3 -m http.server</code> in this folder and open <a href="http://localhost:8000">localhost:8000</a>.'
    : 'Could not load the dataset (' + err.message + ').';
}

// Tooltip positioned inside a .chart-box, kept within its bounds.
function makeTooltip(box) {
  const tt = document.createElement('div');
  tt.className = 'tooltip';
  tt.setAttribute('role', 'status');
  box.appendChild(tt);
  return {
    show(html, x, y) {
      tt.innerHTML = html; tt.classList.add('show');
      const bw = box.clientWidth, w = tt.offsetWidth, h = tt.offsetHeight;
      let left = x + 14; if (left + w > bw) left = x - w - 14;
      tt.style.left = Math.max(0, left) + 'px';
      tt.style.top = Math.max(0, y - h / 2) + 'px';
    },
    hide() { tt.classList.remove('show'); },
  };
}

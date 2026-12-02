/* The Price of AI Talent: three live charts drawn from data/salaries.csv.
   1 · range plot in hand-written SVG   2 · ridgeline in HTML5 Canvas   3 · trend in Chart.js
   Every number is computed here in the browser. Colors come from the tokens in style.css. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var FAMILIES = ["AI/ML", "Data Science", "Data Engineering", "Analytics"];
  var FAM_VAR = { "AI/ML": "--cA", "Data Science": "--cB", "Data Engineering": "--cC", "Analytics": "--cD" };
  var EXP = [["EN", "Entry"], ["MI", "Mid"], ["SE", "Senior"], ["EX", "Executive"]];
  var tip = document.getElementById("tip");

  // ---------- helpers ----------
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function el(name, attrs, parent, text) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function k(n) { return "$" + Math.round(n / 1000) + "k"; }
  function int(n) { return n.toLocaleString("en-US"); }
  function pct(n, d) { return (n * 100).toFixed(d || 0) + "%"; }
  function signed(g) { return (g >= 0 ? "+" : "−") + pct(Math.abs(g)); }
  function quantile(s, p) { var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
  function summarize(vals) {
    var s = Float64Array.from(vals).sort();
    return { n: s.length, p10: quantile(s, .1), p25: quantile(s, .25), median: quantile(s, .5), p75: quantile(s, .75), p90: quantile(s, .9) };
  }
  // Group 400+ free-text titles into four role families by keyword (order matters).
  function family(t) {
    if (/Machine Learning|\bML\b|\bAI\b|Artificial Intelligence|Deep Learning|Computer Vision|NLP|Applied Scientist|Prompt/.test(t)) return "AI/ML";
    if (/Data Scien/.test(t)) return "Data Science";
    if (/Data Engineer|Analytics Engineer|Data Architect|Big Data|ETL|Data Platform/.test(t)) return "Data Engineering";
    if (/Analyst|Analytics|Business Intelligence|\bBI\b/.test(t)) return "Analytics";
    return "Other";
  }
  function showTip(card, x, y, html) {
    if (tip.parentNode !== card) card.appendChild(tip);
    tip.innerHTML = html;
    tip.style.left = Math.max(0, Math.min(x + 14, card.clientWidth - 250)) + "px";
    tip.style.top = (y + 14) + "px";
    tip.style.opacity = 1;
  }
  function tipAt(card, evt, html) { var r = card.getBoundingClientRect(); showTip(card, evt.clientX - r.left, evt.clientY - r.top, html); }
  function hideTip() { tip.style.opacity = 0; }
  function table(id, head, rows) {
    document.getElementById(id).innerHTML = "<thead><tr>" + head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + c + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody>";
  }
  function onResize(box, fn) {
    var w = 0;
    new ResizeObserver(function () { if (box.clientWidth !== w) { w = box.clientWidth; fn(); } }).observe(box);
  }

  // ---------- load + parse the CSV ----------
  // Columns: work_year,experience_level,employment_type,job_title,salary,salary_currency,
  //          salary_in_usd,employee_residence,remote_ratio,company_location,company_size
  fetch("ai-talent-pay/data/salaries.csv").then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.text();
  }).then(function (text) {
    var lines = text.trim().split("\n"), us = [];
    for (var i = 1; i < lines.length; i++) {
      var v = lines[i].split(",");
      if (v[2] !== "FT" || v[9] !== "US" || +v[0] < 2022) continue;   // full-time, US companies, 2022+
      var fam = family(v[3]);
      if (fam === "Other") continue;
      us.push({ year: +v[0], exp: v[1], title: v[3], usd: +v[6], remote: +v[8], fam: fam });
    }
    roles(us); remote(us); premium(us);
  }).catch(function (err) {
    var msg = location.protocol === "file:" ? "Open this page through a web server to load the data." : "Could not load the data (" + err.message + ").";
    document.querySelectorAll(".chart .loading").forEach(function (p) { p.textContent = msg; });
  });

  // ---------- 1 · Range plot, hand-written SVG ----------
  function roles(us) {
    var rows = us.filter(function (r) { return r.year >= 2024; });
    var byTitle = {};
    rows.forEach(function (r) { (byTitle[r.title] = byTitle[r.title] || []).push(r); });
    var data = Object.keys(byTitle).filter(function (t) { return byTitle[t].length >= 300; }).map(function (t) {
      var s = summarize(byTitle[t].map(function (r) { return r.usd; }));
      s.title = t; s.fam = byTitle[t][0].fam; return s;
    }).sort(function (a, b) { return b.median - a.median; });
    var overall = summarize(rows.map(function (r) { return r.usd; })).median;
    var lo = Math.floor(Math.min.apply(null, data.map(function (d) { return d.p10; })) / 50000) * 50000;
    var hi = Math.ceil(Math.max.apply(null, data.map(function (d) { return d.p90; })) / 50000) * 50000;
    var card = document.getElementById("roles-card"), box = document.getElementById("roles-chart");

    table("roles-table", ["Job title", "Family", "n", "P10", "P25", "Median", "P75", "P90"], data.map(function (d) {
      return [d.title, d.fam, int(d.n), k(d.p10), k(d.p25), "<b>" + k(d.median) + "</b>", k(d.p75), k(d.p90)];
    }));

    function draw() {
      box.innerHTML = "";
      var W = Math.max(280, box.clientWidth), narrow = W < 640;
      var L = narrow ? 0 : 230, R = narrow ? 50 : 116, rowH = narrow ? 46 : 30, top = 30;
      var H = top + data.length * rowH + 26;
      var x = function (v) { return L + (v - lo) / (hi - lo) * (W - L - R); };
      var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H }, box);
      var surface = css("--bg");

      for (var v = lo; v <= hi; v += (narrow ? 100000 : 50000)) {
        el("line", { x1: x(v), x2: x(v), y1: top - 6, y2: H - 22, stroke: "var(--line)", "stroke-width": 1 }, svg);
        el("text", { x: x(v), y: H - 6, "text-anchor": "middle" }, svg, k(v));
      }
      if (!narrow) el("text", { x: 0, y: 14, class: "colhead" }, svg, "JOB TITLE");
      el("text", { x: W - (narrow ? 0 : 60), y: 14, class: "colhead", "text-anchor": "end" }, svg, "MEDIAN");
      if (!narrow) el("text", { x: W, y: 14, class: "colhead", "text-anchor": "end" }, svg, "N");

      data.forEach(function (d, i) {
        var y0 = top + i * rowH, cy = y0 + rowH - 15, color = "var(" + FAM_VAR[d.fam] + ")";
        var g = el("g", { class: "row", tabindex: 0, "aria-label": d.title + ": median " + k(d.median) + ", middle 50% " + k(d.p25) + " to " + k(d.p75) }, svg);
        el("rect", { class: "hit", x: 0, y: y0, width: W, height: rowH, rx: 6 }, g);
        el("text", { x: narrow ? 0 : 8, y: narrow ? y0 + 14 : cy + 4, class: "lbl" }, g, d.title);
        el("line", { x1: x(d.p10), x2: x(d.p90), y1: cy, y2: cy, stroke: color, "stroke-width": 2, "stroke-linecap": "round", opacity: .45 }, g);
        el("rect", { x: x(d.p25), y: cy - 5, width: x(d.p75) - x(d.p25), height: 10, rx: 5, fill: color, opacity: .3 }, g);
        el("circle", { cx: x(d.median), cy: cy, r: 6, fill: color, stroke: surface, "stroke-width": 2 }, g);
        el("text", { x: W - (narrow ? 0 : 60), y: cy + 4, class: "val", "text-anchor": "end", "font-weight": 600 }, g, k(d.median));
        if (!narrow) el("text", { x: W, y: cy + 4, "text-anchor": "end" }, g, int(d.n));

        var html = "<b>" + d.title + "</b><br>" + d.fam + "<br>Median " + k(d.median) + " (" + (d.median >= overall ? "+" : "") + pct(d.median / overall - 1) + " vs. all)" +
          "<br>Middle 50%: " + k(d.p25) + "–" + k(d.p75) + "<br>10th–90th: " + k(d.p10) + "–" + k(d.p90) + "<br>" + int(d.n) + " responses";
        g.addEventListener("mousemove", function (e) { tipAt(card, e, html); });
        g.addEventListener("mouseleave", hideTip);
        g.addEventListener("focus", function () { showTip(card, box.offsetLeft + x(d.p90), box.offsetTop + cy, html); });
        g.addEventListener("blur", hideTip);
      });
      el("line", { x1: x(overall), x2: x(overall), y1: top - 6, y2: H - 22, stroke: "var(--muted)", "stroke-dasharray": "3 3" }, svg);
      el("text", { x: x(overall) + 4, y: top - 10 }, svg, "All " + k(overall));
    }
    onResize(box, draw);
  }

  // ---------- 2 · Ridgeline, HTML5 Canvas ----------
  function remote(us) {
    var BIN = 10000, MAX = 400000, NB = MAX / BIN;
    var rows = us.filter(function (r) { return r.year >= 2024 && r.remote !== 50; });
    var levels = EXP.map(function (e) {
      var out = { name: e[1] };
      [0, 100].forEach(function (g) {
        var vals = rows.filter(function (r) { return r.exp === e[0] && r.remote === g; }).map(function (r) { return r.usd; });
        var counts = new Array(NB).fill(0);
        vals.forEach(function (v) { counts[Math.min(NB - 1, Math.floor(v / BIN))]++; });
        var s = summarize(vals); s.counts = counts; s.share = counts.map(function (c) { return c / vals.length; });
        out[g] = s;
      });
      out.gap = out[100].median / out[0].median - 1;
      return out;
    });
    var peak = Math.max.apply(null, levels.reduce(function (a, l) { return a.concat(l[0].share, l[100].share); }, []));

    table("remote-table", ["Level", "On-site n", "On-site median", "Remote n", "Remote median", "Gap"], levels.map(function (l) {
      return [l.name, int(l[0].n), k(l[0].median), int(l[100].n), k(l[100].median), signed(l.gap)];
    }));

    var card = document.getElementById("remote-card"), box = document.getElementById("remote-chart");
    box.innerHTML = "";
    var canvas = document.createElement("canvas"); box.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var M = { left: 92, right: 8, top: 24, bottom: 30 }, W = 0, H = 0, hover = -1;
    var xOf = function (v) { return M.left + v / MAX * (W - M.left - M.right); };
    var rowH = function () { return (H - M.top - M.bottom) / levels.length; };

    function size() {
      var dpr = window.devicePixelRatio || 1;
      W = box.clientWidth; H = W < 560 ? 540 : 500;
      M.left = W < 560 ? 4 : 92;   // phones: labels go above each row, curves get the full width
      canvas.style.height = H + "px";
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }
    function curve(share, base, amp) {
      ctx.beginPath(); ctx.moveTo(xOf(0), base);
      share.forEach(function (s, i) { var y = base - s / peak * amp; ctx.lineTo(xOf(i * BIN), y); ctx.lineTo(xOf((i + 1) * BIN), y); });
      ctx.lineTo(xOf(MAX), base);
    }
    function draw() {
      var C = { on: css("--muted"), rem: css("--cE"), line: css("--line"), text: css("--text"), muted: css("--muted"), bg: css("--bg"), soft: css("--soft"), sans: css("--sans") };
      var narrow = W < 560, step = narrow ? 200000 : 50000, rh = rowH(), amp = rh * (narrow ? .6 : .8), bottom = H - M.bottom;
      ctx.clearRect(0, 0, W, H);
      if (hover >= 0) { ctx.fillStyle = C.soft; ctx.fillRect(xOf(hover * BIN), M.top - 8, xOf(BIN) - xOf(0), bottom - M.top + 8); }
      ctx.font = "12px " + C.sans; ctx.textBaseline = "top";
      for (var v = 0; v <= MAX; v += step) {
        ctx.strokeStyle = C.line; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(Math.round(xOf(v)) + .5, M.top - 8); ctx.lineTo(Math.round(xOf(v)) + .5, bottom); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.textAlign = v === MAX ? "right" : v === 0 && narrow ? "left" : "center";
        ctx.fillText(v === MAX ? "$400k+" : k(v), xOf(v) + (v === MAX ? 4 : 0), bottom + 9);
      }
      levels.forEach(function (l, i) {
        var base = M.top + (i + 1) * rh;
        ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(M.left, base + .5); ctx.lineTo(W - M.right, base + .5); ctx.stroke();
        curve(l[0].share, base, amp); ctx.closePath();
        ctx.globalAlpha = .28; ctx.fillStyle = C.on; ctx.fill(); ctx.globalAlpha = 1;
        curve(l[100].share, base, amp); ctx.lineJoin = "round";
        ctx.strokeStyle = C.bg; ctx.lineWidth = 4; ctx.stroke();
        ctx.strokeStyle = C.rem; ctx.lineWidth = 2; ctx.stroke();
        [[0, C.on], [100, C.rem]].forEach(function (p) {
          var mx = xOf(l[p[0]].median);
          ctx.strokeStyle = p[1]; ctx.lineWidth = 2.5; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(mx, base - 2); ctx.lineTo(mx, base + 7); ctx.stroke(); ctx.lineCap = "butt";
        });
        ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
        var gapTxt = narrow ? k(l[0].median) + " on-site · " + k(l[100].median) + " remote (" + signed(l.gap) + ")" : "On-site " + k(l[0].median) + "  ·  Remote " + k(l[100].median) + "  (" + signed(l.gap) + ")";
        if (narrow) {
          ctx.fillStyle = C.text; ctx.font = "600 13px " + C.sans; ctx.fillText(l.name, 0, base - rh + 20);
          ctx.fillStyle = C.muted; ctx.font = "12px " + C.sans; ctx.fillText(gapTxt, 0, base - rh + 35);
        } else {
          ctx.fillStyle = C.text; ctx.font = "600 14px " + C.sans; ctx.fillText(l.name, 0, base - 8);
          ctx.fillStyle = C.muted; ctx.font = "12px " + C.sans; ctx.fillText("n = " + int(l[0].n + l[100].n), 0, base + 8);
          ctx.textAlign = "right"; ctx.fillText(gapTxt, W - M.right, base - rh + 16);
        }
        ctx.textBaseline = "top";
      });
    }
    canvas.addEventListener("mousemove", function (e) {
      var r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      var bin = Math.floor((mx - M.left) / (W - M.left - M.right) * NB), row = Math.floor((my - M.top) / rowH());
      if (bin < 0 || bin >= NB || row < 0 || row >= levels.length) { hover = -1; hideTip(); draw(); return; }
      hover = bin; draw();
      var l = levels[row], lo = bin * BIN;
      tipAt(card, e, "<b>" + l.name + " · " + (bin === NB - 1 ? "$390k and up" : k(lo) + "–" + k(lo + BIN)) + "</b><br>" +
        "On-site: " + pct(l[0].share[bin], 1) + " (" + int(l[0].counts[bin]) + ")<br>Remote: " + pct(l[100].share[bin], 1) + " (" + int(l[100].counts[bin]) + ")");
    });
    canvas.addEventListener("mouseleave", function () { hover = -1; hideTip(); draw(); });
    onResize(box, size);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
  }

  // ---------- 3 · Trend, Chart.js ----------
  function premium(us) {
    var YEARS = [2022, 2023, 2024, 2025], S = {};
    YEARS.forEach(function (y) {
      var yr = us.filter(function (r) { return r.year === y; });
      FAMILIES.forEach(function (f) {
        var vals = yr.filter(function (r) { return r.fam === f; }).map(function (r) { return r.usd; });
        var s = summarize(vals); s.share = vals.length / yr.length;
        (S[f] = S[f] || {})[y] = s;
      });
    });
    table("premium-table", ["Family"].concat(YEARS.map(function (y) { return y + " median"; }), YEARS.map(function (y) { return y + " n"; })),
      FAMILIES.map(function (f) {
        return [f].concat(YEARS.map(function (y) { return k(S[f][y].median); }), YEARS.map(function (y) { return int(S[f][y].n); }));
      }));

    var metric = "median";
    var fmt = function (v) { return metric === "median" ? k(v) : pct(v); };
    var dataFor = function (f) { return YEARS.map(function (y) { return metric === "median" ? S[f][y].median : S[f][y].share; }); };
    // Plugin: write each series' name at the end of its line, nudged apart so labels never overlap.
    var narrow = function () { return document.getElementById("premium-chart").clientWidth < 500; };
    var endLabels = { id: "endLabels", afterDatasetsDraw: function (chart) {
      if (narrow()) return;   // phones: the legend above names the lines
      var c = chart.ctx, pts = chart.data.datasets.map(function (ds, i) {
        var p = chart.getDatasetMeta(i).data[YEARS.length - 1]; return { label: ds.label, x: p.x, y: p.y };
      }).sort(function (a, b) { return a.y - b.y; });
      for (var i = 1; i < pts.length; i++) pts[i].y = Math.max(pts[i].y, pts[i - 1].y + 16);
      c.save(); c.font = "600 12px " + css("--sans"); c.textBaseline = "middle"; c.fillStyle = css("--text");
      pts.forEach(function (p) { c.fillText(p.label, p.x + 10, p.y); });
      c.restore();
    } };
    var chart;
    function build() {
      if (chart) chart.destroy();
      Chart.defaults.font.family = css("--sans"); Chart.defaults.color = css("--muted");
      chart = new Chart(document.getElementById("premium-canvas"), {
        type: "line",
        data: { labels: YEARS, datasets: FAMILIES.map(function (f) {
          var c = css(FAM_VAR[f]);
          return { label: f, data: dataFor(f), borderColor: c, backgroundColor: c, borderWidth: 2, pointRadius: 4, pointHoverRadius: 6, pointBorderColor: css("--bg"), pointBorderWidth: 2 };
        }) },
        options: {
          maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
          layout: { padding: { right: narrow() ? 4 : 124, top: 6 } },
          scales: {
            x: { grid: { display: false }, border: { color: css("--line") } },
            y: { grid: { color: css("--line") }, border: { display: false }, ticks: { callback: function (v) { return fmt(v); }, maxTicksLimit: 6 } }
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: css("--ink"), titleColor: css("--gold"), bodyColor: "#f4f2ec", padding: 10, boxPadding: 4, usePointStyle: true,
              itemSort: function (a, b) { return b.raw - a.raw; },
              callbacks: { label: function (c) { return " " + c.dataset.label + ": " + fmt(c.raw) + "  (n = " + int(S[c.dataset.label][c.label].n) + ")"; } }
            }
          }
        },
        plugins: [endLabels]
      });
    }
    build();
    var wasNarrow = narrow();
    new ResizeObserver(function () { if (narrow() !== wasNarrow) { wasNarrow = narrow(); build(); } }).observe(document.getElementById("premium-chart"));
    document.querySelectorAll("#premium-card .d-toggle button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        metric = btn.dataset.metric;
        document.querySelectorAll("#premium-card .d-toggle button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
        document.getElementById("premium-cap").textContent = (metric === "median" ? "Median salary" : "Share of survey responses") +
          " by role family · US companies, full-time, 2022–2025. Hover a year to compare.";
        chart.data.datasets.forEach(function (ds) { ds.data = dataFor(ds.label); });
        chart.update();
      });
    });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", build);
  }
})();

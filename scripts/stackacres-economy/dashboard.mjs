// One self-contained HTML page for a report from lib/stackacres-economy/run.ts. No network, no server.

/** Daily balances are thinned to at most this many points per run so the file stays small. */
const MAX_POINTS = 240;

function slim(report) {
  const results = report.results.map(({ daily, ...r }) => {
    const step = Math.max(1, Math.ceil(daily.length / MAX_POINTS));
    const series = daily.filter((_, i) => i % step === 0 || i === daily.length - 1).map((d) => [d.farmDay, d.cash, d.cash + d.invested]);
    return { ...r, series };
  });
  return { ...report, results };
}

export function dashboardHtml(report) {
  const data = JSON.stringify(slim(report)).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>StackAcres economy</title>
<style>${CSS}</style></head>
<body><main>
<h1>StackAcres economy</h1>
<p class="note">A model, not a measurement. Prices and rules come from the game's code; player behaviour is assumed (see the last section). All money is Gold. A farm day is 15 real minutes.</p>
<div id="overridden"></div>
<div class="filters">
  <label>Scenario <select id="f-profile"></select></label>
  <label>Farm days <select id="f-days"></select></label>
  <label>Starting Gold <select id="f-gold"></select></label>
</div>
<section id="summary"></section>
<section id="wealth"></section>
<section id="flows"></section>
<section id="passive"></section>
<section id="milestones"></section>
<section id="investments"></section>
<section id="crops"></section>
<section id="animals"></section>
<section id="professions"></section>
<section id="businesses"></section>
<section id="town"></section>
<section id="machines"></section>
<section id="assumptions"></section>
</main>
<div id="tip" hidden></div>
<script type="application/json" id="data">${data}</script>
<script>${APP}</script>
</body></html>`;
}

const CSS = `
:root{color-scheme:light;--surface:#ffffff;--ink:#191919;--ink2:#666666;--line:#e4e4e4;--s1:#257de0;--s2:#f47230;--quiet:#c9c9c9}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--line:#333333;--s1:#338ced;--s2:#e76624;--quiet:#4a4a4a}}
body{margin:0;background:var(--surface);color:var(--ink);font:14px/1.45 system-ui,sans-serif}
main{max-width:920px;margin:0 auto;padding:20px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:32px 0 4px}
.note{color:var(--ink2);margin:0 0 10px}
.filters{position:sticky;top:0;background:var(--surface);padding:8px 0;border-bottom:1px solid var(--line);display:flex;gap:16px;flex-wrap:wrap;z-index:2}
select{font:inherit;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:3px 6px}
section{overflow-x:auto}
svg{display:block;width:100%;min-width:640px;height:auto;overflow:visible}
svg text{fill:var(--ink2);font-size:11px}
svg text.v{fill:var(--ink)}
.legend{display:flex;gap:14px;color:var(--ink2);margin:4px 0}
.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:4px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
th:first-child,td:first-child{text-align:left}
table.basis td:last-child,table.basis th:last-child{text-align:left;white-space:normal;min-width:220px}
th{cursor:pointer;color:var(--ink2);font-weight:600}
details{margin:8px 0}summary{cursor:pointer;color:var(--ink2)}
#tip{position:fixed;pointer-events:none;background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:6px 8px;box-shadow:0 2px 8px #0003;z-index:5;white-space:pre}
`;

// Plain browser script. Kept free of backticks and ${} so it survives the template above.
const APP = String.raw`
var D = JSON.parse(document.getElementById("data").textContent);
var $ = function (id) { return document.getElementById(id); };
var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
var fmt = function (n) { return n === null || n === undefined ? "never" : Math.round(n * 10) / 10 === Math.round(n) ? Math.round(n).toLocaleString("en-US") : (Math.round(n * 10) / 10).toLocaleString("en-US"); };
var names = {}; D.profiles.forEach(function (p) { names[p.id] = p.label; });
var mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / Math.max(1, a.length); };

function table(cols, rows) {
  return '<div class="scroll"><table><thead><tr>' + cols.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") +
    "</tr></thead><tbody>" + rows.map(function (r) {
      return "<tr>" + r.map(function (v) { return "<td>" + (typeof v === "number" ? fmt(v) : esc(v === null ? "never" : v)) + "</td>"; }).join("") + "</tr>";
    }).join("") + "</tbody></table></div>";
}

// Horizontal bars. parts: [{key,color}], rows: [{label, values:[..]}]. Negative totals draw left of zero.
function bars(rows, parts, unit) {
  var lab = 210, w = 900, h = 24, right = 90;
  var lo = Math.min(0, Math.min.apply(null, rows.map(function (r) { return r.values.reduce(function (a, v) { return a + Math.min(0, v); }, 0); })));
  var hi = Math.max(1, Math.max.apply(null, rows.map(function (r) { return r.values.reduce(function (a, v) { return a + Math.max(0, v); }, 0); })));
  var x = function (v) { return lab + (v - lo) / (hi - lo) * (w - lab - right); };
  var out = '<svg viewBox="0 0 ' + w + " " + (rows.length * h + 4) + '" role="img">';
  rows.forEach(function (r, i) {
    var y = i * h + 4, pos = 0, neg = 0;
    out += '<text x="' + (lab - 8) + '" y="' + (y + 13) + '" text-anchor="end">' + esc(r.label) + "</text>";
    r.values.forEach(function (v, j) {
      if (!v) return;
      var from = v > 0 ? pos : neg + v, len = Math.max(1, x(from + Math.abs(v)) - x(from) - 2);
      if (v > 0) pos += v; else neg += v;
      out += '<rect x="' + x(from) + '" y="' + y + '" width="' + len + '" height="16" rx="3" fill="' + parts[j].color + '" data-tip="' +
        esc(r.label + "\n" + parts[j].key + ": " + fmt(v) + " " + unit) + '"></rect>';
    });
    var total = r.values.reduce(function (a, b) { return a + b; }, 0);
    out += '<text class="v" x="' + (x(pos) + 6) + '" y="' + (y + 13) + '">' + fmt(total) + "</text>";
  });
  out += '<line x1="' + x(0) + '" x2="' + x(0) + '" y1="0" y2="' + (rows.length * h + 4) + '" stroke="var(--line)"/></svg>';
  var legend = parts.length > 1 ? '<div class="legend">' + parts.map(function (p) { return '<span><i style="background:' + p.color + '"></i>' + esc(p.key) + "</span>"; }).join("") + "</div>" : "";
  return legend + out;
}

// Lines. series: [{label, color, width, points:[[x,y]]}]
function lines(series, xLabel, yLabel) {
  var w = 900, h = 320, l = 70, b = 34, t = 10, r = 20;
  var all = [].concat.apply([], series.map(function (s) { return s.points; }));
  var xs = all.map(function (p) { return p[0]; }), ys = all.map(function (p) { return p[1]; });
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs.concat([x0 + 1]));
  var y0 = Math.min(0, Math.min.apply(null, ys)), y1 = Math.max(1, Math.max.apply(null, ys));
  var px = function (v) { return l + (v - x0) / (x1 - x0) * (w - l - r); };
  var py = function (v) { return h - b - (v - y0) / (y1 - y0) * (h - b - t); };
  var out = '<svg viewBox="0 0 ' + w + " " + h + '" role="img">';
  for (var i = 0; i <= 4; i++) {
    var v = y0 + (y1 - y0) * i / 4, xv = x0 + (x1 - x0) * i / 4;
    out += '<line x1="' + l + '" x2="' + (w - r) + '" y1="' + py(v) + '" y2="' + py(v) + '" stroke="var(--line)"/>';
    out += '<text x="' + (l - 6) + '" y="' + (py(v) + 4) + '" text-anchor="end">' + fmt(Math.round(v)) + "</text>";
    out += '<text x="' + px(xv) + '" y="' + (h - b + 14) + '" text-anchor="middle">' + fmt(Math.round(xv)) + "</text>";
  }
  out += '<text x="' + ((w + l) / 2) + '" y="' + (h - 4) + '" text-anchor="middle">' + esc(xLabel) + "</text>";
  out += '<text x="0" y="0" transform="translate(10,' + (h / 2) + ') rotate(-90)" text-anchor="middle">' + esc(yLabel) + "</text>";
  series.forEach(function (s) {
    out += '<polyline fill="none" stroke="' + s.color + '" stroke-width="' + s.width + '" points="' +
      s.points.map(function (p) { return px(p[0]) + "," + py(p[1]); }).join(" ") + '"/>';
    s.points.forEach(function (p) {
      out += '<circle cx="' + px(p[0]) + '" cy="' + py(p[1]) + '" r="6" fill="transparent" data-tip="' +
        esc(s.label + "\n" + xLabel + " " + fmt(p[0]) + "\n" + yLabel + " " + fmt(p[1])) + '"></circle>';
    });
  });
  return out + "</svg>";
}

function section(id, title, note, body) { $(id).innerHTML = "<h2>" + esc(title) + '</h2><p class="note">' + esc(note) + "</p>" + body; }

function render() {
  var pid = $("f-profile").value, days = Number($("f-days").value);
  var start = Number($("f-gold").value);
  var at = D.results.filter(function (r) { return r.farmDays === days && r.startGold === start; });
  var ids = D.profiles.map(function (p) { return p.id; });
  var of = function (id) { return at.filter(function (r) { return r.profile === id; }); };

  section("summary", "End of " + days + " farm days", "Mean of the seeds. Wealth is Gold plus what was spent on lasting purchases, at cost; it is not what could be sold back.",
    table(["Scenario", "Real days", "End Gold", "Lowest", "Highest", "Wealth", "Passive share %"],
      D.summary.filter(function (s) { return s.farmDays === days && s.startGold === start; }).map(function (s) {
        return [names[s.profile], s.realDays, s.endGold, s.endGoldLow, s.endGoldHigh, s.wealth, Math.round(s.passiveShare * 100)];
      })));

  var series = ids.filter(function (id) { return id !== pid; }).concat([pid]).map(function (id) {
    var r = of(id)[0];
    return { label: names[id], color: id === pid ? "var(--s1)" : "var(--quiet)", width: id === pid ? 2.5 : 1.2,
      points: r.series.map(function (d) { return [d[0], d[2]]; }) };
  });
  section("wealth", "Wealth over time", names[pid] + " in blue, the other scenarios in grey. First seed.", lines(series, "farm day", "wealth (Gold)"));

  var runs = of(pid);
  var avg = function (key) {
    var keys = Object.keys(runs[0][key]);
    return keys.map(function (k) { return { label: k, values: [Math.round(mean(runs.map(function (r) { return r[key][k]; })))] }; })
      .filter(function (r) { return r.values[0] > 0; }).sort(function (a, b) { return b.values[0] - a.values[0]; });
  };
  section("flows", "Where Gold comes from and goes: " + names[pid], "Totals over the run. Income is Gold paid out; spending includes purchases.",
    "<h3>Income</h3>" + bars(avg("income"), [{ key: "income", color: "var(--s1)" }], "Gold") +
    "<h3>Spending</h3>" + bars(avg("sinks"), [{ key: "spent", color: "var(--s2)" }], "Gold"));

  section("passive", "Active and passive income", "Passive means it arrives without the player working for it: businesses, rent and the like.",
    bars(ids.map(function (id) {
      var g = of(id);
      return { label: names[id], values: [Math.round(mean(g.map(function (r) { return r.activeIncome; }))), Math.round(mean(g.map(function (r) { return r.passiveIncome; })))] };
    }), [{ key: "active", color: "var(--s1)" }, { key: "passive", color: "var(--s2)" }], "Gold"));

  var marks = [1000, 10000, 100000, 1000000];
  section("milestones", "Milestones", "Farm day on which that much Gold was first held (first seed), and what was bought when.",
    table(["Scenario"].concat(marks.map(function (m) { return fmt(m) + " Gold"; })), ids.map(function (id) {
      var r = of(id)[0];
      return [names[id]].concat(marks.map(function (m) { return r.reached[m] ? r.reached[m].farmDay : null; }));
    })) + "<details><summary>Purchases made by " + esc(names[pid]) + "</summary>" +
    table(["Purchase", "Cost", "Farm day", "Real day"], runs[0].bought.map(function (b) { return [b.purchase, b.cost, b.farmDay, b.realDay]; })) + "</details>");

  var inv = D.investments.filter(function (i) { return i.paybackDays !== null; }).sort(function (a, b) { return a.paybackDays - b.paybackDays; });
  var pick = $("f-inv") ? $("f-inv").value : inv[0].investment;
  var chosen = D.investments.filter(function (i) { return i.investment === pick; })[0];
  var span = Math.max(30, Math.ceil((chosen.paybackDays || 30) * 2));
  var curve = []; for (var d = 0; d <= span; d += Math.max(1, Math.ceil(span / 60))) curve.push([d, Math.round(chosen.netPerDay * d - chosen.cost)]);
  section("investments", "Investments", "Per real day with two 15-minute visits and ten batches of each recipe. Payback is cost divided by daily net. A year figure is that net times 365, not compounded.",
    bars(inv.map(function (i) { return { label: i.investment, values: [i.paybackDays] }; }), [{ key: "payback", color: "var(--s1)" }], "real days") +
    '<p><label>Recovery curve for <select id="f-inv">' + D.investments.map(function (i) {
      return "<option" + (i.investment === pick ? " selected" : "") + ">" + esc(i.investment) + "</option>";
    }).join("") + "</select></label></p>" + lines([{ label: pick, color: "var(--s1)", width: 2, points: curve }], "real day", "Gold recovered less cost") +
    table(["Investment", "Cost", "Net per day", "Payback days", "Yearly return %", "Basis"], D.investments.map(function (i) {
      return [i.investment, i.cost, i.netPerDay, i.paybackDays, i.annualRoi === null ? null : Math.round(i.annualRoi * 100), i.basis];
    })).replace("<table>", '<table class="basis">'));
  $("f-inv").onchange = render;

  var crops = D.crops.slice().sort(function (a, b) { return b.profitPerBedDayHand - a.profitPerBedDayHand; });
  section("crops", "Crops", "Profit per bed per growing day when watered by hand: after seed, sold raw, outdoors, no weather losses. Sprinklers give up to 2 fewer produce but no chores.",
    bars(crops.map(function (c) { return { label: c.crop, values: [Math.round(c.profitPerBedDayHand * 10) / 10] }; }), [{ key: "watered by hand", color: "var(--s1)" }], "Gold per bed per day") +
    table(["Crop", "Seed", "Sells", "Days", "Yield by hand", "Yield sprinkled", "Profit by hand", "Profit sprinkled", "Planting window"], crops.map(function (c) {
      return [c.crop, c.seed, c.sell, c.growDays, c.yieldHandWatered, c.yieldSprinkled, c.profitHand, c.profitSprinkled, c.plantingWindow];
    })));

  section("animals", "Animals", "One batch, fed every time the animal gets hungry. Rented stock pays its entry price again each batch.",
    table(["Animal", "Entry", "Batch minutes", "Feeds", "Feed cost", "Revenue", "Profit per batch", "Per day, 2 visits"], D.animals.map(function (a) {
      return [a.label, a.entry, a.cycleMinutes, a.feeds, a.feedCost, a.revenue, a.profit, a.perDayTwoSessions];
    })) +
    "<p>A bought animal retires after a set number of batches, so it earns the same however it is played. Only the time differs. The last column is its whole life after feed and its price.</p>" +
    table(["Bought to keep", "Price", "Played as", "Real days until it retires", "Batches", "Gold over its life"], D.lifetimes.map(function (l) {
      return [l.label, l.price, l.routine, Math.round(l.realDays), Math.round(l.batches), Math.round(l.net)];
    })));

  section("professions", "Active earnings", "Gold per minute of play. Actions per farm day are capped by energy or paid orders.",
    bars(D.professions.map(function (p) { return { label: p.profession + ", " + p.skill, values: [Math.round(p.goldPerActiveMinute)] }; }), [{ key: "rate", color: "var(--s1)" }], "Gold per active minute") +
    table(["Profession", "Skill", "Gold per action", "Per active minute", "Per farm day", "Upfront"], D.professions.map(function (p) {
      return [p.profession, p.skill, p.goldPerAction, p.goldPerActiveMinute, p.goldPerFarmDay, p.upfront];
    })));

  section("businesses", "Businesses", "Per real day. Kitchen supply is either bought from the Market (delivery) or grown, charged at what it would have sold for.",
    "<h3>Market</h3>" + table(["Shelves", "Takings", "Wages", "Left over"], D.market.map(function (m) { return [m.label, m.takings, m.wages, m.pay]; })) +
    "<h3>Best dish per kitchen</h3>" + table(["Kitchen", "Supply", "Dish", "Served", "Paid", "Inputs", "Net"], D.kitchens.map(function (k) {
      return [k.venue, k.supply, k.dishes.join(", "), k.served, k.pay, k.ingredientCost, k.net];
    })));

  section("town", "The town", "Repairs only take Gold; none pays it back, but the shelter's first one opens city homes. Influence takes a share off shovels and feed.",
    "<h3>Repairs</h3>" + table(["Place", "Stage", "Gold", "Gold so far", "Materials worth", "Also needs", "Gives"], D.repairs.map(function (r) { return [r.label, r.stage, r.gold, r.goldSoFar, r.materialValue, r.needs, r.gives]; })).replace("<table>", '<table class="basis">') +
    "<h3>Influence</h3>" + table(["Tier", "Influence", "Discount %", "Board orders to reach it", "Feed saved a real day, full herd"], D.influence.map(function (i) { return [i.tier, i.influence, i.discountPercent, Math.round(i.orders), Math.round(i.feedSavedPerDay)]; })) +
    "<h3>The town truck, for Market owners</h3><p>A full truck pays a quarter more than the goods sell for. It comes every third farm day. The last column is the most it can add, with every truck met and filled.</p>" + table(["Farm", "Beds and animals", "Goods worth", "Bonus for filling it", "Influence", "Bonus an hour of play, at most"], D.trucks.map(function (t) { return [t.farm, t.plots, Math.round(t.goodsWorth), Math.round(t.bonus), Math.round(t.influence), Math.round(t.bonusPerHour)]; })) +
    "<h3>Supply Board orders</h3>" + table(["Good", "Asked for", "Counts for", "Pays", "Sells in town for", "Extra", "Influence"], D.orders.map(function (o) { return [o.item, o.quantity, o.countsFor, o.pays, o.sells, o.extra, o.influence]; })));

  section("machines", "Machines and recipes", "Added value is what the batch sells for less what its inputs would sell for unmade.",
    table(["Machine", "Cost with materials", "Best recipe", "Added per batch", "Batches to pay back"], D.machines.map(function (m) {
      return [m.label, m.cost, m.bestRecipe || "none", m.addedPerBatch, m.batchesToPayBack];
    })) + table(["Recipe", "Inputs", "Inputs raw", "Made", "Added", "Supply Board", "Seconds"], D.recipes.map(function (r) { return [r.recipe, r.inputs, r.rawValue, r.madeValue, r.added, r.boardPerBatch === null ? "not ordered" : r.boardPerBatch, r.seconds]; })));

  var a = D.assumptions;
  section("assumptions", "Assumptions", "Change them in lib/stackacres-economy/assumptions.ts and profiles.ts, then regenerate. Starting Gold this run: " + D.options.startGold.map(fmt).join(", ") + ". Seeds: " + D.options.seeds.join(", ") + ".",
    table(["Assumption", "Value"], [["Minutes played per farm day", a.minutesPerFarmDay], ["Seconds per action", JSON.stringify(a.seconds)], ["Supply Board orders filled each visit", a.supplyOrdersPerVisit], ["Sprinkler layout efficiency", a.layoutEfficiency]]) +
    table(["Scenario", "Minutes a real day", "Visits", "Skill"], D.profiles.map(function (p) { return [p.label, p.minutesPerDay, p.sessions, p.skill]; })));
}

var options = function (el, items) { el.innerHTML = items.map(function (i) { return '<option value="' + i[0] + '">' + esc(i[1]) + "</option>"; }).join(""); };
options($("f-profile"), D.profiles.map(function (p) { return [p.id, p.label]; }));
options($("f-days"), D.options.days.map(function (d) { return [d, d]; }));
options($("f-gold"), D.options.startGold.map(function (g) { return [g, g.toLocaleString("en-US")]; }));
$("f-days").value = D.options.days.indexOf(100) >= 0 ? 100 : D.options.days[D.options.days.length - 1];
$("f-profile").onchange = $("f-days").onchange = $("f-gold").onchange = render;
if (D.overridden.length) $("overridden").innerHTML = "<p><strong>Hypothetical prices, not the game's:</strong> " + D.overridden.map(function (o) {
  return esc(o.name) + " " + fmt(o.listed) + " changed to " + fmt(o.value);
}).join("; ") + "</p>";
document.addEventListener("click", function (e) {
  if (e.target.tagName !== "TH") return;
  var th = e.target, body = th.closest("table").tBodies[0], i = th.cellIndex, dir = th.dataset.dir === "1" ? -1 : 1;
  th.dataset.dir = dir;
  Array.prototype.slice.call(body.rows).sort(function (a, b) {
    var x = a.cells[i].textContent.replace(/,/g, ""), y = b.cells[i].textContent.replace(/,/g, "");
    return dir * (isNaN(x) || isNaN(y) ? x.localeCompare(y) : x - y);
  }).forEach(function (r) { body.appendChild(r); });
});
document.addEventListener("mousemove", function (e) {
  var tip = $("tip"), t = e.target.getAttribute && e.target.getAttribute("data-tip");
  tip.hidden = !t;
  if (!t) return;
  tip.textContent = t;
  tip.style.left = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8) + "px";
  tip.style.top = (e.clientY + 12) + "px";
});
render();
`;

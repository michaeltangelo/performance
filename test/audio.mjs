// End-to-end check of the audio player. It needs no database: every page is opened with ?emu=off.
//
//   node test/serve.mjs 8931                          (in the repo folder; python's http.server will not do: no Range requests)
//   node test/audio.mjs                               (screenshots go to $OUT, default ./shots, prefixed a-)
//   BROWSER=webkit node test/audio.mjs                (the closest thing here to an iPhone)
//
// The song is a click track the test writes itself: mono, 8 kHz, 8-bit, 616 counts at 215 BPM from 0.5 s, a higher
// beep on count 1 of every 8-count. The page gets it through the local-only `window.__audio` override.
// Playwright is borrowed from another checkout: PLAYWRIGHT_FROM (default ~/code/natangelo-hub/).
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const require = createRequire(process.env.PLAYWRIGHT_FROM || process.env.HOME + "/code/natangelo-hub/");

const PORT = process.env.PORT || 8931;
const OUT = process.env.OUT || "shots";
const base = `http://127.0.0.1:${PORT}/`;
mkdirSync("shots", { recursive: true });
mkdirSync(OUT, { recursive: true });

/* ---------- the click track ---------- */
const BPM = 215, COUNTS = 616, START = 0.5, RATE = 8000, BEAT = 60 / BPM;
const url = "shots/click.wav";
{
  const n = Math.ceil((START + COUNTS * BEAT + 0.3) * RATE), pcm = Buffer.alloc(n, 128);
  for (let c = 0; c < COUNTS; c++) {
    const hz = c % 8 === 0 ? 1600 : 800, from = Math.round((START + c * BEAT) * RATE);
    for (let i = 0; i < 0.05 * RATE && from + i < n; i++) pcm[from + i] = 128 + Math.round(90 * Math.sin(2 * Math.PI * hz * i / RATE) * (1 - i / (0.05 * RATE)));
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + n, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE, 28); h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34); h.write("data", 36); h.writeUInt32LE(n, 40);
  writeFileSync(url, Buffer.concat([h, pcm]));
}
const eights = Array.from({ length: COUNTS / 8 + 1 }, (_, k) => +(START + k * 8 * BEAT).toFixed(4));
const EIGHT = 8 * BEAT;

let failed = 0, passed = 0;
const errors = [];
const ok = (cond, what) => { console.log((cond ? "  ok   " : "  FAIL ") + what); cond ? passed++ : failed++; };
const step = name => console.log("\n" + name);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const KIND = process.env.BROWSER || "chromium";
const browser = await require("playwright")[KIND].launch(KIND === "chromium" ? { args: ["--autoplay-policy=no-user-gesture-required"] } : {});
async function phone(name, { width = 390, height = 844, audio, ctx: shared, init, route } = {}) {
  const ctx = shared || await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: width < 900, isMobile: width < 900 });
  const page = await ctx.newPage();
  if (audio) await page.addInitScript(a => { window.__audio = a; }, audio);
  if (init) await page.addInitScript(init);
  if (route) await page.route(route, r => r.abort());
  const wavs = [];
  page.on("request", r => { if (r.url().endsWith("click.wav")) wavs.push(r.url()); });
  page.on("pageerror", e => errors.push(`${name}: ${e.message}`));
  page.on("console", m => { if (m.type() === "error" && !route && name !== "missing") errors.push(`${name}: ${m.text()}`); });
  await page.goto(`${base}?emu=off`);
  await page.waitForSelector(".cell");
  return { name, ctx, page, wavs };
}
async function until(p, fn, arg, ms = 6000) {
  const t = Date.now();
  try { await p.page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }); return Date.now() - t; } catch { return -1; }
}
// with a card open, scroll its line to the middle of the screen first, so the shot shows the block, the playhead and the card
const shot = async (p, file) => {
  await p.page.evaluate(() => { const o = document.querySelector(".drop.open"); if (o) o.closest(".line").scrollIntoView({ block: "center" }); });
  await sleep(120);
  return p.page.screenshot({ path: `${OUT}/a-${file}.png` });
};
const now = p => p.page.evaluate(() => A.el.currentTime);
const rows = p => p.page.evaluate(() => model.rows.map(r => ({ i: r.i, mode: r.Mode, n: r.n, as: r.as, ae: r.ae, s: r.s, e: r.e, sec: r.Section, line: r.line, lineName: r.lineName })));
const click = (p, sel) => p.page.click(sel);
const cellSel = i => `.cell[data-i="${i}"]`;
const open = async (p, i) => { if (await p.page.getAttribute(cellSel(i), "aria-expanded") !== "true") await click(p, cellSel(i)); await p.page.waitForSelector(".drop.open .ap:not([hidden])"); await sleep(260); };
const ap = (p, a) => `.drop.open .ap [data-ap="${a}"]`;
const near = (x, y, tol) => Math.abs(x - y) <= tol;
const noSideScroll = p => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
// the stretch of row i the way the brief defines it, worked out here from the page's rows and the beat map
function stretch(R, i, E) {
  let a = i, b = i;
  if (R[i].mode !== "All Skate") { while (R[a - 1] && R[a - 1].mode === R[i].mode) a--; while (R[b + 1] && R[b + 1].mode === R[i].mode) b++; }
  const c0 = R.slice(0, a).reduce((s, r) => s + r.n, 0), c1 = R.slice(0, b + 1).reduce((s, r) => s + r.n, 0);
  return { a, b, t0: E[c0 / 8], t1: E[Math.min(c1 / 8, E.length - 1)], lead: E[c0 / 8 - 1] ?? 0 };
}

/* ---------- no audio configured ---------- */
step("Without a song the page is as before");
const none = await phone("none");
ok(await none.page.isHidden("#ply"), "no player bar");
ok(await none.page.evaluate(() => A.el === null && !document.body.classList.contains("has-ply")), "no Audio object, no extra padding");
await click(none, cellSel(1));
await none.page.waitForSelector(".drop.open .card");
ok(await none.page.$(".ap") === null, "no practice row in the card");
ok(await none.page.evaluate(() => !document.querySelector(".cell.now, [data-ap]")), "no playhead, no audio buttons");
ok(none.wavs.length === 0, "no request for a song");
await none.ctx.close();

/* ---------- with the beat map ---------- */
step("With a song and a beat map (390 px)");
const m = await phone("map", { audio: { url, eights } });
ok(await until(m, () => A.blob !== ""), "the song is fetched into a blob in the background");
ok(await m.page.evaluate(async () => (await caches.keys()).includes("performance-audio") && !!(await (await caches.open("performance-audio")).match(AUDIO.url))), "and kept in the Cache API");
ok(await m.page.isVisible("#ply") && await m.page.textContent("#ply-time") === "0:00 / 2:52", "player bar shows 0:00 / 2:52 (the Sheet's length until the file reports its own)");
const R = await rows(m);
ok(R.reduce((s, r) => s + r.n, 0) === COUNTS, `the Sheet adds up to ${COUNTS} counts`);
ok(R.every((r, k) => near(r.as, eights[R.slice(0, k).reduce((s, x) => s + x.n, 0) / 8], 0.001)), "every row starts at its beat-map time");
ok(R.slice(0, -1).every((r, k) => near(r.ae, R[k + 1].as, 0.001)), "and ends where the next one starts");
ok(await m.page.$$eval("#ply button", bs => bs.filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)), "bar buttons are at least 44 px");
ok(await m.page.$eval("#ply-s", e => e.getBoundingClientRect().height) >= 24, "the scrub line is at least 24 px to touch");
ok(await m.page.evaluate(() => Math.abs(document.querySelector("#ply").getBoundingClientRect().bottom - innerHeight) < 1), "the bar sits on the bottom edge");
await shot(m, "bar-idle-390");

// pick blocks from the page's own rows
const solo = R.filter(r => r.mode !== "All Skate").map(r => ({ r, s: stretch(R, r.i, eights) })).filter(x => x.r.i < R.length - 1 && x.s.a === x.r.i);  // first rows of stretches: the open card follows the music to a stretch's first row
const short = solo.reduce((a, b) => b.s.t1 - b.s.t0 < a.s.t1 - a.s.t0 ? b : a);
const other = solo.find(x => x.s.a !== short.s.a && x.s.t0 > 5 && x.s.t0 < 60);
const S = short.s, O = other.s;
console.log(`  (short block: row ${short.r.i} ${short.r.mode}, ${S.t0.toFixed(2)}-${S.t1.toFixed(2)} s; other: row ${other.r.i} ${other.r.mode}, from ${O.t0.toFixed(2)} s)`);

step("Tapping a block while paused");
await click(m, cellSel(short.r.i));
await m.page.waitForSelector(".drop.open .ap:not([hidden])");
await sleep(300);
ok(await m.page.getAttribute(cellSel(short.r.i), "aria-expanded") === "true", "the card opens");
ok(await m.page.evaluate(() => A.el.paused && A.el.currentTime === 0), "and the music stays paused at the start");
ok(await m.page.textContent(ap(m, "play")) === "Play" && await m.page.getAttribute(ap(m, "loop"), "aria-pressed") === "false", "the card has Play, Loop (off), Lead-in and Speed");
ok(await m.page.$eval(".drop.open .ap", e => [...e.querySelectorAll("button")].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)), "card buttons are at least 44 px");
ok(await m.page.$eval(".drop.open .card", e => e.scrollWidth <= e.clientWidth), "nothing in the card overflows");
await shot(m, "card-390");

step("Play, jump, loop");
await click(m, ap(m, "play"));
ok(await until(m, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b && !A.el.paused, [S.t0, S.t0 + 1.5]) >= 0, "Play starts near the stretch start");
await sleep(900);
ok(await m.page.textContent(ap(m, "play")) === "Pause" && await m.page.$eval(ap(m, "play"), b => getComputedStyle(b.children[0]).display === "none" && getComputedStyle(b.children[1]).display !== "none"), "the card's button now says Pause, with the pause icon");
ok(await m.page.evaluate(() => (b => getComputedStyle(b.children[0]).display === "none" && getComputedStyle(b.children[1]).display !== "none")(document.querySelector(".ply-go"))), "and the bar shows the pause icon");
ok(await m.page.evaluate(i => document.querySelector(".cell.now")?.dataset.i == i, short.r.i), "the playhead is in the block being played");
const pv = await m.page.evaluate(() => +document.querySelector(".cell.now").style.getPropertyValue("--p"));
ok(pv > 0 && pv < 1, `the playhead variable is between 0 and 1 (${pv})`);
await shot(m, "playing-390");
await click(m, cellSel(other.r.i));
ok(await until(m, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b, [O.t0, O.t0 + 1.5]) >= 0 && !(await m.page.evaluate(() => A.el.paused)), "tapping another block while playing jumps to it and keeps playing");
ok(await m.page.getAttribute(cellSel(other.r.i), "aria-expanded") === "true", "and opens its card");
await click(m, cellSel(short.r.i));
await m.page.waitForSelector(".drop.open .ap:not([hidden])");
ok(await until(m, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b, [S.t0, S.t0 + 1.5]) >= 0, "back on the short block");
const open1 = await m.page.evaluate(() => document.querySelectorAll(".cell.now").length);
ok(open1 === 1, "only one block has a playhead");
await click(m, ap(m, "loop"));
ok(await m.page.getAttribute(ap(m, "loop"), "aria-pressed") === "true" && await m.page.isVisible(".lp"), "Loop is on, and the bar shows the loop badge");
{
  const len = S.t1 - S.t0, seen = [];
  const until_ = Date.now() + (len + 2.5) * 1000;
  while (Date.now() < until_) { seen.push(await now(m)); await sleep(120); }
  ok(seen.every(t => t >= S.t0 - 0.1 && t <= S.t1 + 0.4), `currentTime stayed inside ${S.t0.toFixed(2)}-${S.t1.toFixed(2)} for ${(len + 2.5).toFixed(1)} s (min ${Math.min(...seen).toFixed(2)}, max ${Math.max(...seen).toFixed(2)})`);
  ok(seen.some((t, k) => k && t < seen[k - 1] - 0.5), "and it wrapped back at least once");
}
await shot(m, "loop-390");

step("Speed");
await click(m, ap(m, "slower")); await click(m, ap(m, "slower"));
ok(await m.page.evaluate(() => A.el.playbackRate) === 0.9, "the card's minus twice sets playbackRate 0.9");
ok(await m.page.textContent("#ply-rate") === "90%" && await m.page.textContent(".drop.open .ap-spd .stp b") === "90%", "the bar chip and the card both say 90%");
ok(await m.page.evaluate(() => A.el.preservesPitch === true), "pitch is kept");
await click(m, "#ply-rate");
ok(await m.page.textContent("#ply-rate") === "85%" && await m.page.textContent(".drop.open .ap-spd .stp b") === "85%", "the bar chip steps down to 85% and the card follows");
await click(m, ap(m, "faster"));
ok(await m.page.evaluate(() => A.el.playbackRate) === 0.9, "plus goes back to 0.9");
for (let k = 0; k < 9; k++) await click(m, "#ply-rate");  // 85 80 75 70 65 60 55 50 100
ok(await m.page.evaluate(() => A.el.playbackRate) === 1 && await m.page.textContent("#ply-rate") === "100%", "the chip wraps from 50% to 100%");
ok(await m.page.$eval(ap(m, "faster"), b => b.disabled), "plus is disabled at 100%");

step("Lead-in");
await click(m, ap(m, "loop"));  // loop off
ok(await m.page.getAttribute(ap(m, "loop"), "aria-pressed") === "false" && await m.page.isHidden(".lp"), "Loop off hides the badge");
await click(m, ".ply-go");
ok(await m.page.evaluate(() => A.el.paused), "the bar's button pauses");
await click(m, ap(m, "lead"));
ok(await m.page.getAttribute(ap(m, "lead"), "aria-pressed") === "true", "Lead-in is on");
await click(m, ap(m, "play"));
ok(await until(m, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b && !A.el.paused, [S.lead, S.lead + 1.5]) >= 0, `Play starts one 8-count early (${S.lead.toFixed(2)} s, ${EIGHT.toFixed(2)} s before)`);
await click(m, ap(m, "loop"));
await sleep(300);
{
  const seen = [], until_ = Date.now() + (S.t1 - S.lead + 2) * 1000;
  while (Date.now() < until_) { seen.push(await now(m)); await sleep(120); }
  ok(seen.every(t => t >= S.lead - 0.1 && t <= S.t1 + 0.4) && seen.some((t, k) => k && t < seen[k - 1] - 0.5), "with lead-in each repeat wraps to the lead-in point");
}
await click(m, ap(m, "loop")); await click(m, ap(m, "lead"));
await click(m, ".ply-go");

step("A stretch of several rows: Solo Jazz 2");
const sj = R.filter(r => r.mode === "Solo Jazz 2");
if (sj.length < 2) ok(false, "the Sheet has Solo Jazz 2 rows");
else {
  const SJ = stretch(R, sj[0].i, eights);
  ok(SJ.a === sj[0].i && SJ.b === sj[sj.length - 1].i, `Solo Jazz 2 is rows ${SJ.a}-${SJ.b}, one stretch`);
  for (const r of sj) {
    await click(m, cellSel(r.i));
    await m.page.waitForSelector(".drop.open .ap:not([hidden])");
    await sleep(260);
    await click(m, ap(m, "loop"));
    ok(await m.page.evaluate(([a, b]) => A.loop && A.loop.a === a && A.loop.b === b, [SJ.a, SJ.b]) && near(await now(m), SJ.t0, 0.05), `row ${r.i}: Loop arms all ${sj.length} rows and puts the playhead at their start`);
    await click(m, ap(m, "loop"));
    await click(m, cellSel(r.i));  // close
  }
  await click(m, cellSel(sj[1].i));
  await m.page.waitForSelector(".drop.open .ap:not([hidden])");
  await sleep(260);
  await click(m, ap(m, "loop"));
  await click(m, ".ply-go");  // Play with a card open starts its row, so move the playhead once it plays
  await m.page.evaluate(t => { A.el.currentTime = t; }, SJ.t1 - 1.2);
  ok(await until(m, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b, [SJ.t0, SJ.t0 + 3]) >= 0 && await m.page.evaluate(() => !A.el.paused), "at the end of the third row it wraps to the start of the first");
  await m.page.evaluate(t => { A.el.currentTime = t; }, SJ.t0 + 0.3);
  await until(m, i => cell === i, sj[0].i);
  await click(m, cellSel(sj[1].i));
  ok(await until(m, ([i, t]) => cell === i && !A.el.paused && A.el.currentTime >= t - 0.05 && A.el.currentTime < t + 1.5, [sj[1].i, sj[1].as]) >= 0 && await m.page.evaluate(() => !!A.loop),
    "while it plays, a tap on a middle row plays from that row and the loop stays on");

  step("Scrubbing");
  const box = await m.page.$eval("#ply-s", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; });
  const D = await m.page.evaluate(() => dur());
  const mid = (SJ.t0 + SJ.t1) / 2;
  await m.page.mouse.move(box.x + box.w * mid / D, box.y); await m.page.mouse.down(); await m.page.mouse.up();
  ok(await m.page.evaluate(() => !!A.loop) && near(await now(m), mid, 1.2), "scrubbing inside the loop keeps it");
  await shot(m, "loop-sj2-390");
  await m.page.mouse.move(box.x + box.w * 0.9, box.y); await m.page.mouse.down();
  ok(await m.page.$eval("#ply-s", e => e.classList.contains("drag")), "pressing the scrub line starts a drag");
  await m.page.mouse.move(box.x + box.w * 0.92, box.y, { steps: 3 }); await m.page.mouse.up();
  ok(await m.page.evaluate(() => A.loop === null) && await m.page.isHidden(".lp"), "scrubbing out of the loop turns it off");
  ok(near(await now(m), D * 0.92, 2), "and the song is where the finger left it");
  ok(await m.page.getAttribute(ap(m, "loop"), "aria-pressed") === "false", "the card's Loop shows off");
}

step("Growing and shrinking a loop on the map: a half-phrase block with its neighbours");
{
  // Solo Jazz 1: the tenor half of Chorus 3 · A1, with the band half before it and Chorus 3 · A2 after it
  const x = R.find(r => r.mode === "Solo Jazz 1") || R.find(r => r.mode !== "All Skate" && r.i > 0 && r.i < R.length - 1 && stretch(R, r.i, eights).a === r.i && stretch(R, r.i, eights).b === r.i);
  const i = x.i, loopIs = (a, b) => m.page.evaluate(([a, b]) => !!A.loop && A.loop.a === a && A.loop.b === b, [a, b]);
  const inl = () => m.page.$$eval(".cell.inl", cs => cs.map(c => +c.dataset.i));
  const arrow = k => `.lh [data-edge="${k}"]`, dis = k => m.page.$eval(arrow(k), b => b.disabled);
  const cardTop = () => m.page.$eval(".drop.open", e => Math.round(e.getBoundingClientRect().top));
  console.log(`  (row ${i}: ${x.sec}, ${x.mode})`);
  await m.page.evaluate(() => A.el.pause());
  if (await m.page.getAttribute(cellSel(i), "aria-expanded") !== "true") await click(m, cellSel(i));
  await m.page.waitForSelector(".drop.open .ap:not([hidden])"); await sleep(300);
  ok(await m.page.evaluate(() => !document.body.classList.contains("looping") && [...document.querySelectorAll(".lh")].every(h => h.hidden)), "with no loop: no handles, no room above the lines");
  ok(await m.page.evaluate(() => !document.querySelector(".drop.open .ap").textContent.includes("Start")), "the card has no loop text");
  const top0 = await cardTop();
  await click(m, ap(m, "loop"));
  ok(await loopIs(i, i) && await m.page.evaluate(() => document.body.classList.contains("looping")), "Loop arms the block alone");
  ok(Math.abs(await cardTop() - top0) <= 1, "the open card stays where it was on the screen when the room for the handles appears");
  ok(await m.page.isVisible(".lh[data-k=a]") && await m.page.isVisible(".lh[data-k=b]") && JSON.stringify(await inl()) === JSON.stringify([i]), "both handles show, the block is in the loop");
  ok(await m.page.evaluate(() => getComputedStyle(document.querySelector(`.cell:not(.inl):not([aria-expanded="true"])`)).opacity === "0.35"), "blocks outside the loop are dimmed");
  ok(await dis("a+") && await dis("b-") && !(await dis("a-")) && !(await dis("b+")), "one block: only the outward arrows work");
  await sleep(1000);  // after the nudge
  ok(await m.page.$$eval(".lh button", bs => bs.every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth; })), "handle arrows are 44 px and on screen");
  ok(await m.page.evaluate(i => { const c = document.querySelector(`.cell[data-i="${i}"]`).getBoundingClientRect(); return [...document.querySelectorAll(".lh")].every(h => h.getBoundingClientRect().bottom <= c.top + 0.5); }, i), "the handles sit above the blocks, never on them");
  ok(await m.page.isVisible("#ply-s u"), "the scrub line shows the loop's span");
  await click(m, arrow("a-"));
  ok(await loopIs(i - 1, i) && JSON.stringify(await inl()) === JSON.stringify([i - 1, i]), "the start handle's ‹ takes in the block before");
  ok(await m.page.evaluate(() => A.el.paused), "and makes no sound");
  await click(m, arrow("b+"));
  ok(await loopIs(i - 1, i + 1), "the end handle's › takes in the block after");
  ok(await m.page.getAttribute(cellSel(i), "aria-expanded") === "true" && await m.page.getAttribute(ap(m, "loop"), "aria-pressed") === "true", "the card stays open with Loop on");
  ok(await m.page.evaluate(([a, b]) => { const segs = [...document.querySelectorAll(".lseg:not(.lead)")], lines = new Set(); for (let k = a; k <= b; k++) lines.add(document.querySelector(`.cell[data-i="${k}"]`).closest(".bar"));
    return segs.length === lines.size && segs.filter(e => e.classList.contains("a")).length === 1 && segs.filter(e => e.classList.contains("b")).length === 1; }, [i - 1, i + 1]), "one bracket per line the loop covers, closed only at its two ends");
  if (R[i - 2] && R[i - 2].line !== R[i - 1].line) {
    await click(m, arrow("a-"));
    ok(await loopIs(i - 2, i + 1) && await m.page.$$eval(".lseg:not(.lead)", e => e.length) === 2 && await m.page.evaluate(() => document.querySelector(".lseg.a").closest(".bar") !== document.querySelector(".lseg.b").closest(".bar")),
      "‹ again crosses into the line above: the bracket runs over both lines, the start handle moves up there");
    await shot(m, "loop-2lines-390");
    await click(m, arrow("a+"));
  }
  ok(await noSideScroll(m), "nothing scrolls sideways");
  await shot(m, "loop-range-390");
  const t0 = R[i - 1].as, t1 = R[i + 1].ae;
  await click(m, ap(m, "play"));
  ok(await until(m, ([a, b]) => !A.el.paused && A.el.currentTime >= a && A.el.currentTime < b, [t0, t0 + 1.5]) >= 0, "the card's Play plays the whole loop from its start");
  await m.page.evaluate(t => { A.el.currentTime = t; }, t1 - 0.8);
  ok(await until(m, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b, [t0, t0 + 2]) >= 0, "and wraps from the end of the block after to the start of the block before");
  await m.page.evaluate(() => A.el.pause());
  await m.page.evaluate(t => { A.el.currentTime = t; }, t0 + 0.5);
  await click(m, arrow("a+"));
  ok(await loopIs(i, i + 1) && near(await now(m), R[i].as, 0.05), "start › past the playhead moves the playhead to the new start");
  ok(await m.page.getAttribute(cellSel(i), "aria-expanded") === "true", "the card stays on its block");
  // drag the end handle back onto the tapped block's own right edge
  const from = await m.page.$eval(".lh[data-k=b]", h => { const r = h.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const to = await m.page.$eval(cellSel(i), c => { const r = c.getBoundingClientRect(); return { x: r.right - 2, y: r.top + r.height / 2 }; });
  await m.page.mouse.move(from.x, from.y); await m.page.mouse.down();
  await m.page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  ok(await m.page.evaluate(() => !!A.drag && document.querySelector(".lh[data-k=b]").classList.contains("drag")), "dragging the end handle previews the new range");
  await m.page.mouse.move(to.x, to.y, { steps: 6 }); await m.page.mouse.up();
  ok(await loopIs(i, i), "dropping it on the block's own right edge shrinks the loop back to that block");
  ok(await m.page.evaluate(() => A.drag === null && !document.querySelector(".lh.drag")), "and the drag is over");
  ok(await m.page.getAttribute(cellSel(i), "aria-expanded") === "true", "a drag doesn't close the open card");
  await click(m, arrow("a-")); await click(m, arrow("b+"));
  await click(m, cellSel(i - 1));  // another block in the loop
  await m.page.waitForSelector(".drop.open .ap:not([hidden])"); await sleep(260);
  ok(await loopIs(i - 1, i + 1) && await m.page.getAttribute(ap(m, "loop"), "aria-pressed") === "true", "any block in the loop shows Loop on in its card");
  const top1 = await cardTop();
  await click(m, ap(m, "loop"));
  ok(await m.page.evaluate(() => A.loop === null && !document.body.classList.contains("looping")) && (await inl()).length === 0 && await m.page.isHidden("#ply-s u"), "Loop off clears the bracket, the handles, the dimming and the span");
  ok(Math.abs(await cardTop() - top1) <= 1, "and the open card stays put when the room above the lines goes");
  await click(m, ".ply-go");  // playing again, as the next step expects
}

step("Taps on the bar and outside");
await m.page.waitForSelector(".drop.open");
await click(m, "#ply-rate"); await click(m, ".ply-t"); await click(m, ".ply-go"); await click(m, ".ply-go");
ok(await m.page.$eval(".drop.open", () => true).catch(() => false), "taps on the bar leave the open card open");
await click(m, ap(m, "lead")); await click(m, ap(m, "lead"));
ok(await m.page.$eval(".drop.open", () => true).catch(() => false), "so do taps on the card's own buttons");
await click(m, "h1");
ok(await m.page.$eval(".drop.open", () => true).catch(() => false) === false, "(control: a tap on the title does close it)");
ok(await m.page.evaluate(() => A.el.paused === false), "closing a card does not stop the music");
await click(m, ".ply-go");
await m.page.waitForFunction(() => A.el.paused);

/* ---------- the open card follows the music ---------- */
step("While the music plays, the open card is the section that plays");
{
  const fo = await phone("follow", { audio: { url, eights } });
  await until(fo, () => A.blob !== "");
  await fo.page.evaluate(() => { window.__sv = 0; const o = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (...a) { __sv++; return o.apply(this, a); }; });
  const RR = await rows(fo);
  const sameI = RR.findIndex((r, i) => i >= 1 && RR[i + 1] && r.line === RR[i + 1].line);
  const crossI = RR.findIndex((r, i) => i >= 3 && RR[i + 1] && r.line !== RR[i + 1].line);
  console.log(`  (same-line pair: rows ${sameI},${sameI + 1}; line change after row ${crossI})`);
  const seekTo = t => fo.page.evaluate(t => { A.el.currentTime = t; }, t);
  const cellNow = () => fo.page.evaluate(() => cell);
  const openCount = () => fo.page.$$eval(".drop.open", e => e.filter(d => d.closest(".line")).length);
  const isPlaying = () => fo.page.evaluate(() => !A.el.paused);
  const label = () => fo.page.textContent(".drop.open .ap [data-ap=play] span");

  // 1. Play on the bar with no card open opens the card of the row that plays
  ok(await openCount() === 0 && await cellNow() === null, "no card is open to begin with");
  await seekTo(RR[sameI].as + 0.3);
  await click(fo, ".ply-go");
  ok(await until(fo, i => cell === i && !!document.querySelector(".drop.open .ap:not([hidden])"), sameI) >= 0, `bar Play with none open opens the card of the playing row (${sameI})`);
  await sleep(300);
  ok(await fo.page.getAttribute(cellSel(sameI), "aria-expanded") === "true" && await openCount() === 1, "and only that card is open");
  ok(await label() === "Pause", "its Play button reads Pause (8)");

  // 2. follows across rows, in a line and across lines
  await seekTo(RR[sameI].ae - 0.35);
  ok(await until(fo, i => cell === i, sameI + 1, 3000) >= 0, `the card moves on to the next row (${sameI + 1}) by itself, in the same line`);
  ok(await fo.page.getAttribute(cellSel(sameI), "aria-expanded") === "false" && await openCount() === 1, "the old card closes");
  ok(await fo.page.evaluate(() => hi === (model.rows[cell].Mode === ALL ? null : model.rows[cell].Mode)), "and the colour highlight follows it");
  ok(await label() === "Pause", "the Play button on the new card reads Pause");
  await seekTo(RR[crossI].ae - 0.35);
  ok(await until(fo, i => cell === i, crossI, 3000) >= 0, "seeking on to a row elsewhere moves the card there");
  await seekTo(RR[crossI].ae - 0.35);
  await sleep(100);
  ok(await until(fo, i => cell === i, crossI + 1, 3000) >= 0 && await fo.page.evaluate(([a, b]) => model.rows[a].line !== model.rows[b].line, [crossI, crossI + 1]), `and across a line change (${crossI} to ${crossI + 1})`);
  ok(await isPlaying(), "the music kept playing");

  // 4. closing the card: tapping its block, then tapping outside
  const c = await cellNow(), t0 = await now(fo);
  await click(fo, cellSel(c)); await sleep(250);
  ok(await openCount() === 0 && await isPlaying() && await now(fo) >= t0 && await now(fo) < t0 + 1.5, "tapping the playing block only closes its card: the music plays on, nothing restarts");
  await seekTo(RR[c].ae - 0.2); await sleep(900);
  ok(await openCount() === 0 && await cellNow() === null, "it stays closed when the music reaches the next row (following stopped)");
  ok(await until(fo, () => cell === null, null, 100) >= 0 && await fo.page.evaluate(() => A.fol === false), "the page knows it stopped following");

  // 3. tapping a block while it plays jumps there and follows again; tapping outside then closes
  await click(fo, cellSel(S.a));
  ok(await until(fo, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b, [S.t0, S.t0 + 1.5]) >= 0 && await cellNow() === S.a && await isPlaying(), "tapping a block while playing jumps to it, opens its card, keeps playing");
  await seekTo(RR[S.a].ae - 0.3);
  ok(await until(fo, i => cell === i, S.a + 1, 3000) >= 0, "and the card follows from there again");
  await click(fo, "h1"); await sleep(250);
  ok(await openCount() === 0 && await isPlaying(), "a tap outside closes the card (the page's own listener) and the music plays on");
  await seekTo(RR[S.a + 1].ae - 0.2); await sleep(900);
  ok(await openCount() === 0, "it stays closed when the music reaches the next row");
  await click(fo, cellSel(O.a));
  ok(await until(fo, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b, [O.t0, O.t0 + 1.5]) >= 0 && await cellNow() === O.a, "a tap on a block jumps and follows again after the outside tap, too");
  await seekTo(RR[O.a].ae - 0.3);
  ok(await until(fo, i => cell === i, O.a + 1, 3000) >= 0, "and it follows");

  // 5. paused: nothing follows, taps open cards and never move or start the music
  await click(fo, ".ply-go");
  await fo.page.waitForFunction(() => A.el.paused);
  const tp = await now(fo);
  await click(fo, cellSel(O.a)); await sleep(150);
  await click(fo, cellSel(S.a)); await sleep(300);
  ok(await cellNow() === S.a && await fo.page.getAttribute(cellSel(S.a), "aria-expanded") === "true", "paused: tapping blocks opens their cards");
  ok(!(await isPlaying()) && await now(fo) === tp, "and never moves or starts the music");
  await seekTo(RR[crossI].as + 0.2); await sleep(700);
  ok(await cellNow() === S.a, "paused: moving the playhead does not move the card");
  await click(fo, ".ply-go");
  ok(await until(fo, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b, [RR[S.a].as - 3, RR[S.a].as + 1.5], 3000) >= 0 && await cellNow() === S.a, "paused with a card open: Play starts that card's row, not where the music stopped");
  await click(fo, ".ply-go");
  await fo.page.waitForFunction(() => A.el.paused);
  await seekTo(RR[crossI].as + 0.2);
  await click(fo, cellSel(S.a)); await sleep(250);
  ok(await openCount() === 0, "(a card closed while paused)");
  await click(fo, ".ply-go");
  ok(await until(fo, i => cell === i, crossI, 3000) >= 0, "pressing Play again opens the card of the playing row");
  await click(fo, ".ply-go");
  await fo.page.waitForFunction(() => A.el.paused);

  // 6. typing in a field of the open card, or in a description editor: the card stays
  await click(fo, ".ply-go");
  await seekTo(RR[sameI].as + 0.4);
  await until(fo, i => cell === i, sameI, 3000);
  await sleep(300);
  await fo.page.evaluate(() => { const i = document.createElement("input"); i.id = "typing"; document.querySelector(".drop.open .card").appendChild(i); i.focus(); });
  await seekTo(RR[sameI + 1].as + 0.3); await sleep(700);
  ok(await cellNow() === sameI, "a focused field in the open card keeps the card where it is");
  await fo.page.evaluate(() => document.querySelector("#typing").blur());
  ok(await until(fo, i => cell === i, sameI + 1, 3000) >= 0, "and it catches up when the field loses focus");
  await fo.page.evaluate(() => { const f = document.createElement("form"); f.className = "d-edit"; f.innerHTML = "<textarea id='typing2'></textarea>"; document.querySelector(".line").appendChild(f); document.querySelector("#typing2").focus(); });
  await seekTo(RR[sameI + 1].ae + 0.3); await sleep(700);
  ok(await cellNow() === sameI + 1, "a focused description editor keeps the card where it is");
  await fo.page.evaluate(() => { document.querySelector("#typing2").blur(); document.querySelector(".d-edit").remove(); document.querySelector("#typing")?.remove(); });
  ok(await until(fo, i => cell === i, sameI + 2, 3000) >= 0, "and it catches up when the editor loses focus");
  await click(fo, ".ply-go");
  await fo.page.waitForFunction(() => A.el.paused);

  // 7. scrolling: the new line comes into view if the old one was on screen
  const lineTop = i => fo.page.evaluate(i => document.querySelector(`.line[data-l="${model.rows[i].line}"]`).getBoundingClientRect().top, i);
  const lineBox = i => fo.page.evaluate(i => { const r = document.querySelector(`.line[data-l="${model.rows[i].line}"]`).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, ply: document.querySelector("#ply").getBoundingClientRect().top }; }, i);
  await click(fo, cellSel(crossI)); await sleep(300);
  await fo.page.evaluate(async i => { const t = document.querySelector(`.line[data-l="${model.rows[i].line}"]`).getBoundingClientRect().top; scrollBy(0, t - innerHeight * 0.55); __sv = 0; }, crossI);
  await sleep(150);
  await click(fo, ".ply-go");
  await seekTo(RR[crossI].ae - 0.4);
  ok(await until(fo, i => cell === i, crossI + 1, 3000) >= 0, "(a card follows into the next line, which starts below the fold)");
  await sleep(900);
  const bx = await lineBox(crossI + 1);
  ok(await fo.page.evaluate(() => __sv) === 1 && bx.top >= 0 && bx.bottom <= bx.ply + 1, `the new line is scrolled into view, clear of the player bar (line ${Math.round(bx.top)}-${Math.round(bx.bottom)}, bar at ${Math.round(bx.ply)})`);
  await click(fo, ".ply-go");
  await fo.page.waitForFunction(() => A.el.paused);
  // scrolled away: the old line is off screen, so the page stays where the dancer put it
  await fo.page.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); __sv = 0; });
  await sleep(200);
  const away = await fo.page.evaluate(i => { const r = document.querySelector(`.line[data-l="${model.rows[i].line}"]`).getBoundingClientRect(); return r.bottom <= 0 || r.top >= innerHeight; }, crossI + 1);
  ok(away, "(the line with the card is off screen)");
  const fy = await fo.page.evaluate(() => document.querySelector("footer").getBoundingClientRect().top);
  await click(fo, ".ply-go");
  await seekTo(RR[crossI + 1].ae - 0.4);
  const moved = await until(fo, i => cell === i, crossI + 2, 3000) >= 0;
  await sleep(900);
  ok(moved && await fo.page.evaluate(() => __sv) === 0 && near(await fo.page.evaluate(() => document.querySelector("footer").getBoundingClientRect().top), fy, 2), "the card moved on but the page did not scroll");
  // no card open and the next line partly visible: it comes into view
  await click(fo, ".ply-go");
  await fo.page.waitForFunction(() => A.el.paused);
  await click(fo, "h1"); await sleep(300);
  const y = RR.findIndex((r, i) => i > crossI + 3 && RR[i - 1].line !== r.line);
  await fo.page.evaluate(i => { const t = document.querySelector(`.line[data-l="${model.rows[i].line}"]`).getBoundingClientRect().top; scrollBy(0, t - (innerHeight - 50)); __sv = 0; }, y);
  await sleep(150);
  await seekTo(RR[y].as + 0.3);
  await click(fo, ".ply-go");
  ok(await until(fo, i => cell === i, y, 3000) >= 0, "(Play with no card open, the playing line half on screen)");
  await sleep(900);
  const by = await lineBox(y);
  ok(await fo.page.evaluate(() => __sv) === 1 && by.top >= 0 && by.bottom <= by.ply + 1, `the line scrolls fully into view (line ${Math.round(by.top)}-${Math.round(by.bottom)}, bar at ${Math.round(by.ply)})`);
  await click(fo, ".ply-go");
  await fo.page.waitForFunction(() => A.el.paused);

  // 8. loop, speed and lead-in show on whichever card is open
  const SJr = RR.filter(r => r.mode === "Solo Jazz 2");
  if (SJr.length >= 3) {
    const SJ = stretch(RR, SJr[0].i, eights);
    await fo.page.evaluate(() => window.scrollTo(0, 0));
    await click(fo, cellSel(SJ.a)); await fo.page.waitForSelector(".drop.open .ap:not([hidden])"); await sleep(300);
    await click(fo, ap(fo, "loop")); await click(fo, ap(fo, "slower")); await click(fo, ap(fo, "slower")); await click(fo, ap(fo, "lead"));
    await click(fo, ap(fo, "play"));
    for (const r of SJr.slice(1)) {
      await seekTo(r.as + 0.4);
      await until(fo, i => cell === i, r.i, 3000);
      await sleep(150);
      ok(await fo.page.getAttribute(ap(fo, "loop"), "aria-pressed") === "true" && await fo.page.getAttribute(ap(fo, "lead"), "aria-pressed") === "true" && await fo.page.textContent(".drop.open .ap-spd .stp b") === "90%" && await label() === "Pause",
        `Solo Jazz 2 row ${r.i}: its card shows Loop on, Lead-in on, 90%, Pause`);
    }
    await click(fo, ap(fo, "loop")); await click(fo, ap(fo, "lead")); await click(fo, ap(fo, "faster")); await click(fo, ap(fo, "faster"));
    await click(fo, ".ply-go");
    await fo.page.waitForFunction(() => A.el.paused);
  } else ok(false, "the Sheet has three Solo Jazz 2 rows");

  // 3. lead-in: the card stays on the stretch, not on the row before it, through the lead-in (and through each loop)
  step("The card stays on the stretch during its lead-in");
  ok(S.a > 0, `(the short stretch starts at row ${S.a}, after row ${S.a - 1})`);
  await fo.page.evaluate(() => window.scrollTo(0, 0));
  await click(fo, cellSel(S.a)); await fo.page.waitForSelector(".drop.open .ap:not([hidden])"); await sleep(300);
  await click(fo, ap(fo, "lead")); await click(fo, ap(fo, "loop"));
  await fo.page.evaluate(([a, t0]) => {
    window.__log = []; window.__lead = { n: 0, bad: 0 };
    let last; const f = () => { if (cell !== last) { last = cell; __log.push(cell); }
      if (!A.el.paused && A.el.currentTime < t0 - 0.15 && A.el.currentTime > t0 - 2) { __lead.n++; if (cell !== a) __lead.bad++; }
      requestAnimationFrame(f); }; f();
  }, [S.a, S.t0]);
  await click(fo, ap(fo, "play"));
  await sleep((S.t1 - S.lead) * 1000 * 2 + 1500);
  const lg = await fo.page.evaluate(() => ({ log: __log, lead: __lead }));
  ok(lg.lead.n > 20 && lg.lead.bad === 0, `during the lead-in the card is on the stretch's first row (${lg.lead.n} frames checked, ${lg.lead.bad} elsewhere)`);
  ok(!lg.log.includes(S.a - 1), "the previous row's card never flashed up, on the first play or on a repeat");
  await click(fo, ap(fo, "loop")); await click(fo, ap(fo, "lead"));
  await click(fo, ".ply-go");
  await fo.ctx.close();
}

/* ---------- a followed card on a late line, clear of the bar ---------- */
for (const width of [390, 320]) {
  step(`A followed card on Chorus 4 at ${width} px`);
  const v = await phone("late" + width, { width, height: 700, audio: { url, eights } });
  await until(v, () => A.blob !== "");
  const RV = await rows(v);
  const c4 = RV.find(r => r.lineName === "Chorus 4");
  if (!c4) { ok(false, "the Sheet has a Chorus 4"); await v.ctx.close(); continue; }
  const prev = c4.i - 1;
  await click(v, cellSel(prev)); await v.page.waitForSelector(".drop.open .ap:not([hidden])"); await sleep(300);
  await v.page.evaluate(i => { const t = document.querySelector(`.line[data-l="${model.rows[i].line}"]`).getBoundingClientRect().top; scrollBy(0, t - innerHeight * 0.5); }, prev);
  await sleep(150);
  await click(v, ".ply-go");
  await v.page.evaluate(t => { A.el.currentTime = t; }, RV[prev].ae - 0.5);
  ok(await until(v, i => cell === i, c4.i, 4000) >= 0, "the card follows the music into Chorus 4");
  await sleep(1100);
  const q = await v.page.evaluate(i => { const r = document.querySelector(`.line[data-l="${model.rows[i].line}"]`).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, ply: document.querySelector("#ply").getBoundingClientRect().top, sx: document.documentElement.scrollWidth <= innerWidth }; }, c4.i);
  ok(q.top >= 0 && q.bottom <= q.ply + 1 && q.sx, `the line sits between the top of the screen and the player bar (${Math.round(q.top)}-${Math.round(q.bottom)} of ${Math.round(q.ply)}), no sideways scroll`);
  await v.page.screenshot({ path: `${OUT}/a-followed-chorus4-${width}.png` });
  await v.ctx.close();
}

step("Same page, offline, the song comes from the cache");
const m2 = await phone("offline", { ctx: m.ctx, audio: { url, eights }, route: "**/click.wav" });
ok(await until(m2, () => A.blob !== "") >= 0, "the cached copy becomes a blob with the song request blocked");
ok(m2.wavs.length >= 0 && await m2.page.evaluate(() => A.el.src.startsWith("blob:")), "and is the player's source");
await m2.page.click(cellSel(short.r.i));
await m2.page.waitForSelector(".drop.open .ap:not([hidden])");
await sleep(260);
await m2.page.click(ap(m2, "play"));
ok(await until(m2, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b && !A.el.paused, [S.t0, S.t0 + 1.5]) >= 0, "it plays from there");
await m2.page.close();
await m.ctx.close();

/* ---------- the Sheet's times ---------- */
step("Without a beat map: the Sheet's Start and End");
const f = await phone("sheet", { audio: { url, eights: [] } });
const RF = await rows(f);
ok(RF.every(r => near(r.as, r.s, 0.001) && near(r.ae, r.e, 0.001)), "every row uses its Start and End");
const pick = RF.find(r => r.mode !== "All Skate" && r.s > 20 && r.s < 80);
await f.page.click(cellSel(pick.i));
await f.page.waitForSelector(".drop.open .ap:not([hidden])");
await f.page.click(ap(f, "lead"));
await f.page.click(ap(f, "play"));
const go = await f.page.evaluate(() => { const w = win(span(cell)); return w.go; });
ok(near(go, Math.max(0, await f.page.evaluate(i => model.rows[i].as, pick.i) - EIGHT), 0.3), `lead-in is 8 * 60 / BPM before (${go.toFixed(2)} s)`);
ok(await until(f, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b && !A.el.paused, [go, go + 1.5]) >= 0, "Play starts there");
await f.ctx.close();

step("No Cache API: it streams");
const st = await phone("stream", { audio: { url, eights }, init: () => { Object.defineProperty(window, "caches", { get: () => undefined }); } });
await sleep(600);
ok(await st.page.evaluate(() => A.blob === "" && !A.el.src), "no blob, no source yet");
await st.page.click(cellSel(short.r.i));
await st.page.waitForSelector(".drop.open .ap:not([hidden])");
await sleep(260);
await st.page.click(ap(st, "play"));
ok(await until(st, ([a, b]) => A.el.currentTime >= a && A.el.currentTime < b && !A.el.paused, [S.t0, S.t0 + 2]) >= 0 && await st.page.evaluate(() => A.el.src.endsWith("click.wav")), "Play streams the file and starts near the stretch");
await st.ctx.close();

step("A cached copy that will not play: it streams instead");
const fb = await phone("fallback", { audio: { url, eights }, init: () => { Object.defineProperty(window, "caches", { get: () => undefined }); } });
await fb.page.evaluate(() => { A.el.preload = "none"; A.blob = URL.createObjectURL(new Blob(["junk"], { type: "audio/wav" })); A.el.src = A.blob; });
await fb.page.click(cellSel(short.r.i));
await fb.page.waitForSelector(".drop.open .ap:not([hidden])");
await sleep(260);
await fb.page.click(ap(fb, "play"));
// currentTime shows the start at once, before anything plays: wait for the switch to the file and for time to move on
ok(await until(fb, ([a, b]) => A.blob === "" && A.el.src.endsWith("click.wav") && !A.el.paused && A.el.currentTime > a + 0.2 && A.el.currentTime < b, [S.t0, S.t0 + 4], 9000) >= 0, "Play falls back to the file and plays on from the stretch's start");
ok(!/Can't/.test(await fb.page.textContent("#ply-time")), "with no error on the bar");
await fb.ctx.close();

step("The screen stays on while it plays");
const wk = await phone("awake", { audio: { url, eights }, init: () => {
  window.__wl = { on: 0, off: 0 };
  Object.defineProperty(navigator, "wakeLock", { get: () => ({ request: async () => { __wl.on++; const l = new EventTarget(); l.release = async () => { __wl.off++; l.dispatchEvent(new Event("release")); }; return l; } }) });
} });
await wk.page.click(".ply-go");
ok(await until(wk, () => __wl.on === 1 && __wl.off === 0 && !A.el.paused) >= 0, "playing asks to keep the screen on");
await wk.page.click(".ply-go");
ok(await until(wk, () => __wl.off === 1 && A.el.paused && A.wl === null) >= 0, "pausing lets it sleep again");
await wk.ctx.close();

step("A song that is not there");
const bad = await phone("missing", { audio: { url: "shots/nope.wav", eights }, route: undefined });
await bad.page.click(cellSel(short.r.i));
await bad.page.waitForSelector(".drop.open .ap:not([hidden])");
await bad.page.click(ap(bad, "play"));
ok(await until(bad, () => /Can't/.test(document.querySelector("#ply-time").textContent)) >= 0, "the bar says so");
ok(await bad.page.isVisible(cellSel(short.r.i)) && await bad.page.getAttribute(cellSel(short.r.i), "aria-expanded") === "true", "and the map still works");
await bad.ctx.close();

/* ---------- other sizes ---------- */
for (const width of [320, 390, 1280]) {
  step(`Looks at ${width} px`);
  const v = await phone("w" + width, { width, height: width < 900 ? 700 : 800, audio: { url, eights } });
  await until(v, () => A.blob !== "");
  ok(await noSideScroll(v), "no sideways scroll");
  if (width !== 390) await shot(v, `bar-idle-${width}`);
  await v.page.click(cellSel(short.r.i));
  await v.page.waitForSelector(".drop.open .ap:not([hidden])");
  await sleep(300);
  await v.page.click(ap(v, "loop"));  // with Loop on, so the handles are measured too
  await sleep(1000);  // after the handles' nudge
  ok(await v.page.$eval(".drop.open .ap", e => { const w = e.getBoundingClientRect().width; return [...e.querySelectorAll("button")].filter(b => b.offsetParent).every(b => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.width >= 44 && r.right <= e.getBoundingClientRect().right + 0.5; }) && w > 0; }), "card buttons are 44 px and inside the card");
  ok(await v.page.$eval(".drop.open .ap", e => [...e.querySelectorAll("button")].every(b => b.scrollWidth <= b.clientWidth + 1)), "no button text is clipped");
  ok(await v.page.$$eval(".lh:not([hidden]) button", bs => bs.length === 4 && bs.every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth; })) && await noSideScroll(v), "both loop handles are 44 px and on screen");
  await shot(v, `loop-${width}`);
  await v.page.click(ap(v, "loop"));  // off again
  await v.page.click(ap(v, "play"));
  await until(v, () => !A.el.paused && A.el.currentTime > 0);
  await v.page.click(ap(v, "loop"));
  await v.page.click(ap(v, "slower"));
  await sleep(700);
  if (width !== 390) { await shot(v, `playing-loop-${width}`); }
  else await shot(v, "playing-loop-390");
  await v.page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await sleep(200);
  ok(await v.page.evaluate(() => { const f = document.querySelector("footer").getBoundingClientRect(), b = document.querySelector("#ply").getBoundingClientRect(); return f.bottom <= b.top + 1; }), "the footer scrolls clear of the bar");
  if (width === 320) await shot(v, "footer-320");
  await v.ctx.close();
}

await browser.close();
if (errors.length) { console.log("\npage errors:"); [...new Set(errors)].forEach(e => console.log("  " + e)); }
ok(errors.length === 0, "no page errors");
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

// End-to-end check of the live session features against the local database emulator.
//
//   firebase emulators:start --only database --project demo-performance     (port 9000, needs Java)
//   python3 -m http.server 8931 --bind 127.0.0.1                            (in the repo folder)
//   node test/live.mjs                                                      (screenshots go to $OUT, default ./shots)
//   BROWSER=webkit node test/live.mjs                                       (the closest thing here to an iPhone)
//
// Playwright is borrowed from another checkout: PLAYWRIGHT_FROM (default ~/code/natangelo-hub/).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(process.env.PLAYWRIGHT_FROM || process.env.HOME + "/code/natangelo-hub/");

const PORT = process.env.PORT || 8931, EMU = process.env.EMU || 9000;
const OUT = process.env.OUT || "shots";
const NS = "demo-performance-default-rtdb";
const page0 = `http://127.0.0.1:${PORT}/`;
const live = page0 + `?emu=${EMU}`;
const rest = (path, init) => fetch(`http://127.0.0.1:${EMU}/${path}.json?ns=${NS}`, init);
const owner = { headers: { Authorization: "Bearer owner" } };
mkdirSync(OUT, { recursive: true });

let failed = 0;
const errors = [];
const ok = (cond, what) => { console.log((cond ? "  ok   " : "  FAIL ") + what); if (!cond) failed++; };
const step = name => console.log("\n" + name);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await require("playwright")[process.env.BROWSER || "chromium"].launch();
async function phone(name, { width = 390, height = 844, init, url = live, block } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: width < 900, isMobile: width < 900 });
  await ctx.addInitScript(() => { navigator.vibrate = p => { (window.__buzz = window.__buzz || []).push(p); return true; }; });
  if (init) await ctx.addInitScript(init);
  if (block) await ctx.route(block, r => r.abort());
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(`${name}: ${e.message}`));
  page.on("console", m => { if (m.type() === "error" && !block) errors.push(`${name}: ${m.text()}`); });
  await page.goto(url);
  return { name, ctx, page };
}
// Wait for something to become true in the page; gives back how long it took, or -1.
async function until(p, fn, arg, ms = 4000) {
  const t = Date.now();
  try { await p.page.waitForFunction(fn, arg, { timeout: ms, polling: 50 }); return Date.now() - t; } catch { return -1; }
}
const cellSel = mode => `.cell[data-mode="${mode}"]`;
const who = (p, mode) => p.page.$eval(cellSel(mode), el => el.title.split(" · ").pop());
const whoIs = (p, mode, names, ms) => until(p, ([s, n]) => document.querySelector(s)?.title.split(" · ").pop() === n, [cellSel(mode), names], ms);
const label = (p, mode) => p.page.$eval(cellSel(mode) + " .lab", el => el.textContent);
const shot = (p, file, opts = {}) => p.page.screenshot({ path: `${OUT}/${file}.png`, ...opts });
const noSideScroll = p => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
// The whole join flow: name, avatar (a given one, or none = "Surprise me"), then the "you're in" moment.
async function enterName(p, name, avatar) {
  await p.page.fill("#j-in", name);
  await p.page.click("#j-next");
  if (avatar) await p.page.click(`.pick[data-av="${avatar}"]`);
  await p.page.click("#j-go");
  await p.page.click("#j-close");
  await p.page.waitForSelector("#join", { state: "hidden" });
}
const avatarOf = (p, sel) => p.page.$eval(sel, el => el.querySelector("[data-av]")?.dataset.av ?? (el.querySelector(".av.init") ? "initial" : null));
const AVATARS = ["durian", "rambutan", "mangosteen", "nasi-lemak", "teh-tarik", "ketupat", "bunga-raya", "tiger", "orangutan", "hornbill", "kancil", "tapir"];
const stepOf = p => p.page.$$eval("#join [data-step]", els => els.find(e => !e.hidden)?.dataset.step ?? null);
async function openBlock(p, mode) {
  if (await p.page.$eval(cellSel(mode), el => el.getAttribute("aria-expanded")) !== "true") await p.page.click(cellSel(mode));
  await p.page.waitForSelector(".line .drop.open .card");
}
const cardButton = p => p.page.locator(".line .drop.open [data-claim]");
const timerSecs = p => p.page.$eval("#t-left", el => { const m = /^(\d+):(\d\d)$/.exec(el.textContent); return m ? +m[1] * 60 + +m[2] : -1; });

await rest("", { method: "DELETE", ...owner });

/* ---------- names and claiming ---------- */
step("Join flow: new person");
const ana = await phone("ana");
await ana.page.waitForSelector(".cell");
ok(await ana.page.isVisible("#join") && await stepOf(ana) === "hello", "first visit opens the welcome card");
ok(await ana.page.$$eval("#j-parade .av", e => e.length) === 5, "with a row of avatars");
ok(await ana.page.evaluate(() => document.activeElement.id) === "j-in", "the name field is focused");
await sleep(500);
await shot(ana, "01-greeting");
await ana.page.click("#j-next");
ok(await stepOf(ana) === "hello" && await ana.page.getAttribute("#j-in", "aria-invalid") === "true", "an empty name is not accepted");
await ana.page.fill("#j-in", "Ana");
await ana.page.press("#j-in", "Enter");
ok(await stepOf(ana) === "avatar", "Enter goes on to the avatars");
ok(await ana.page.textContent("#j-ah") === "Hi, Ana!", "greets by name");
ok(await ana.page.$$eval("#j-picks .pick", e => e.map(x => x.dataset.av).join()) === AVATARS.join(), "twelve avatars, in order");
ok(await ana.page.$$eval("#j-picks .pick", e => e.every(x => x.getBoundingClientRect().width >= 48 && x.getBoundingClientRect().height >= 48)), "each is a big tap target");
ok(await ana.page.$$eval('#j-picks [aria-checked="true"]', e => e.length) === 0 && await ana.page.textContent("#j-go") === "Surprise me", "none is picked; the button says Surprise me");
await ana.page.click('.pick[data-av="durian"]');
ok(await ana.page.getAttribute('.pick[data-av="durian"]', "aria-checked") === "true" && await ana.page.textContent("#j-go") === "That's me", "tapping one rings it");
await sleep(250);
await shot(ana, "02-avatars");
await ana.page.click('.pick[data-av="hornbill"]');
ok(await ana.page.$$eval('#j-picks [aria-checked="true"]', e => e.length) === 1, "only one at a time");
await ana.page.click('.pick[data-av="durian"]');
await ana.page.click("#j-go");
ok(await stepOf(ana) === "done" && await ana.page.textContent("#j-dh") === "You're in, Ana!", "then \"You're in, Ana!\"");
await sleep(600);
await shot(ana, "03-youre-in");
ok(await ana.page.waitForSelector("#join", { state: "hidden", timeout: 4000 }).then(() => true, () => false), "which closes by itself");
ok(await ana.page.textContent("#me-name") === "Ana" && await avatarOf(ana, "#me-av") === "durian", "the name and avatar show in the header");
ok(await ana.page.evaluate(() => localStorage.getItem("performance:name")) === "Ana" && await ana.page.evaluate(() => localStorage.getItem("performance:avatar")) === "durian", "and are remembered on the phone");
ok((await (await rest("live/people/ana/avatar", owner)).json()) === "durian", "the avatar is stored at people/ana/avatar");
await ana.page.reload();
await ana.page.waitForSelector(".cell");
await sleep(400);
ok(await ana.page.isHidden("#join") && await avatarOf(ana, "#me-av") === "durian", "reopening on the same phone skips the flow");

step("Join flow: returning person on a second phone");
const anaB = await phone("anaB");
await anaB.page.waitForSelector(".cell");
await until(anaB, () => Object.keys(JSON.parse(localStorage.getItem("performance:live") || "{}").people || {}).includes("ana"));
await anaB.page.fill("#j-in", "  ana ");
await anaB.page.click("#j-next");
ok(await anaB.page.textContent("#j-ah") === "Welcome back, Ana!", "a name already in the database is welcomed back");
ok(await anaB.page.getAttribute('.pick[data-av="durian"]', "aria-checked") === "true" && await anaB.page.textContent("#j-go") === "That's me", "with their avatar preselected");
await sleep(250);
await shot(anaB, "04-welcome-back");
await anaB.page.click("#j-go");
await anaB.page.click("#j-close");
ok(await anaB.page.textContent("#me-name") === "Ana" && await avatarOf(anaB, "#me-av") === "durian", "same person, same avatar");
ok(Object.keys((await (await rest("live/people", owner)).json())).join() === "ana", "still one person record");

step("Join flow: skip to random");
const rand = await phone("rand");
await rand.page.waitForSelector(".cell");
await rand.page.fill("#j-in", "Ben");
await rand.page.click("#j-next");
ok(await rand.page.textContent("#j-ah") === "Hi, Ben!", "a new name is not welcomed back");
await rand.page.click("#j-go");
const randAv = await rand.page.waitForSelector("#j-me [data-av]").then(el => el.getAttribute("data-av"));
ok(AVATARS.includes(randAv), `\"Surprise me\" gives a random avatar (${randAv})`);
await rand.page.click("#j-close");
ok((await (await rest("live/people/ben/avatar", owner)).json()) === randAv && await avatarOf(rand, "#me-av") === randAv, "and it is stored and shown");
await rand.ctx.close();
await rest("live/people/ben", { method: "DELETE", ...owner });

step("Join flow: change name or avatar");
await ana.page.click("#me");
ok(await stepOf(ana) === "hello" && await ana.page.inputValue("#j-in") === "Ana" && await ana.page.isHidden("#j-parade"), "tapping your name reopens it with your name filled in");
await ana.page.click("#j-next");
ok(await ana.page.getAttribute('.pick[data-av="durian"]', "aria-checked") === "true", "your avatar is preselected");
await ana.page.click('.pick[data-av="orangutan"]');
await ana.page.click("#j-go");
ok(await ana.page.textContent("#j-dh") === "Looking good, Ana!", "a change gets its own moment");
await ana.page.click("#j-close");
ok(await avatarOf(ana, "#me-av") === "orangutan", "the header shows the new avatar");
ok(await until(anaB, () => document.querySelector("#me-av [data-av]")?.dataset.av === "orangutan") >= 0, "and so does her other phone");
ok((await (await rest("live/people/ana/avatar", owner)).json()) === "orangutan", "stored as orangutan");
await ana.page.click("#me-av");
ok(await ana.page.isVisible("#join"), "tapping the avatar opens it too");
await ana.page.click("#j-skip");
ok(await ana.page.isHidden("#join") && await ana.page.textContent("#me-name") === "Ana", "Cancel leaves everything as it was");
await anaB.ctx.close();

step("Join flow at 320 and 390 px");
for (const [w, h] of [[320, 640], [390, 844]]) {
  const sm = await phone("flow" + w, { width: w, height: h });
  await sm.page.waitForSelector(".cell");
  await sleep(400);
  const fits = async what => ok(await sm.page.$eval("#join", d => { const r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && d.scrollWidth <= d.clientWidth; }) && await noSideScroll(sm), `${w}px: ${what} fits the width`);
  await fits("the welcome card");
  await shot(sm, `19-flow-${w}-1-hello`);
  await sm.page.fill("#j-in", "Wei");
  await sm.page.click("#j-next");
  await sm.page.click('.pick[data-av="tiger"]');
  await fits("the avatar grid");
  ok(await sm.page.$eval("#j-go", b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), `${w}px: the button is on screen without scrolling`);
  await sleep(250);
  await shot(sm, `19-flow-${w}-2-avatars`);
  await sm.page.click("#j-go");
  await sleep(500);
  await fits("the done card");
  await shot(sm, `19-flow-${w}-3-in`);
  await sm.ctx.close();
}
await rest("live/people/wei", { method: "DELETE", ...owner });

step("Just looking, then joining");
const ben = await phone("ben");
await ben.page.waitForSelector(".cell");
await ben.page.click("#j-skip");
ok(!(await ben.page.isVisible("#join")) && await ben.page.textContent("#me-name") === "Add name", "\"Just looking\" closes the prompt");
await openBlock(ben, "Spotlight 1");
await shot(ben, "02-card-join");
await cardButton(ben).click();
ok(await ben.page.isVisible("#join") && await stepOf(ben) === "hello", "Join without a name opens the welcome card");
await enterName(ben, "Ben");
ok(await whoIs(ben, "Spotlight 1", "Ben") >= 0, "and then joins the group");
const seen = await whoIs(ana, "Spotlight 1", "Ben");
ok(seen >= 0 && seen < 1500, `the other phone sees it (${seen} ms)`);
ok(await ben.page.$eval(cellSel("Spotlight 1"), el => el.classList.contains("mine")), "own block is marked");
ok(!(await ana.page.$eval(cellSel("Spotlight 1"), el => el.classList.contains("mine"))), "someone else's is not");

step("Sharing a group, leaving, the Spotlights list");
await openBlock(ana, "Spotlight 1");
await cardButton(ana).click();
ok(await whoIs(ben, "Spotlight 1", "Ben & Ana") >= 0, "two people share a group, in the order they joined");
ok(await cardButton(ana).textContent() === "Leave", "the button turns into Leave");
await shot(ana, "03-card-joined");
await cardButton(ana).click();
ok(await whoIs(ben, "Spotlight 1", "Ben") >= 0, "leaving shows on the other phone");
ok(await ana.page.isVisible(".line .drop.open .card"), "the card stays open after Join and Leave");
await ana.page.click("h1");
ok(await until(ana, () => !document.querySelector(".drop.open") && !document.querySelector('.cell[aria-expanded="true"]')) >= 0, "a tap outside the card closes it");
await ana.page.click('.group[data-mode="Spotlight 3"] .g-head');
await ana.page.click('.group[data-mode="Spotlight 3"] .drop.open [data-claim]');
ok(await whoIs(ben, "Spotlight 3", "Ana") >= 0, "joining from the Spotlights list works too");
await ana.page.click('.group[data-mode="Solo Jazz 2"] .g-head');
await ana.page.click('.group[data-mode="Solo Jazz 2"] .drop.open [data-claim]');
ok(await whoIs(ben, "Solo Jazz 2", "Ana") >= 0, "one person can be in several groups");
ok(await ana.page.locator('.cell[data-mode="All Skate"]').first().evaluate(el => { el.click(); return !document.querySelector(".line .drop.open [data-claim]"); }), "All Skate has no Join");
await ana.page.locator('.cell[data-mode="All Skate"]').first().click();
await ana.page.waitForTimeout(350);
await shot(ana, "04-dancer-page", { fullPage: true });

step("Same name on two phones");
const ana2 = await phone("ana2");
await ana2.page.waitForSelector(".cell");
await enterName(ana2, "  ana ");
ok(await until(ana2, s => document.querySelector(s)?.classList.contains("mine"), cellSel("Spotlight 3")) >= 0, "typing the same name is the same person");
ok(await ana2.page.textContent("#me-name") === "Ana" && await who(ana, "Spotlight 3") === "Ana", "and keeps the spelling the first phone used");
ok(await avatarOf(ana2, "#me-av") === "orangutan", "and the avatar");
await openBlock(ana2, "Solo Jazz 2");
await cardButton(ana2).click();
ok(await whoIs(ana, "Solo Jazz 2", "Solo Jazz 2") >= 0, "leaving on one phone shows on the other");
const names = await (await rest("live/people", owner)).json();
ok(Object.keys(names).sort().join() === "ana,ben" && Object.keys(names.ana.conns).length === 2, "one person record with two connections");

/* ---------- admin ---------- */
step("Admin link");
const boss = await phone("admin", { url: live + "#admin=emu" });
await boss.page.waitForSelector(".cell");
await boss.page.click("#j-skip");
ok(await until(boss, () => !document.querySelector("#admin").hidden) >= 0, "the admin link shows the admin tools");
ok(!boss.page.url().includes("admin"), "and the code is stripped from the address");
ok(await boss.page.isVisible("#edit"), "admin sees Edit sheet");
ok(!(await ana.page.isVisible("#edit")) && !(await ana.page.isVisible("#admin")), "dancers see neither");
const nope = await phone("wrong", { url: live + "#admin=nope" });
await nope.page.waitForSelector(".cell");
ok(await nope.page.isHidden("#admin") && await nope.page.isHidden("#edit"), "a wrong code does nothing");
await nope.ctx.close();
await boss.page.reload();
await boss.page.waitForSelector(".cell");
ok(await until(boss, () => !document.querySelector("#admin").hidden) >= 0, "admin is remembered after a reload");

step("People and presence");
await boss.page.click('[data-tool="people"]');
const rowOf = name => `#plist .p-row:has(.p-name:text-is("${name}"))`;
ok(await until(boss, () => document.querySelectorAll("#plist .p-row:not(.off)").length === 2) >= 0, "two people online (Ana on two phones counts once)");
ok(await boss.page.textContent("#n-on") === "2", "the People pill counts them");
ok((await boss.page.textContent(rowOf("Ana") + " .p-in")).trim() === "S3", "each person's groups are listed");
await boss.page.waitForTimeout(300);
await shot(boss, "05-admin-people");
await ben.ctx.close();
ok(await until(boss, () => [...document.querySelectorAll("#plist .p-row.off .p-name")].some(e => e.textContent === "Ben"), null, 8000) >= 0, "closing a phone shows the person offline");
ok(await who(boss, "Spotlight 1") === "Ben", "their claims stay");

step("Lock");
await boss.page.click("#lock");
await openBlock(ana, "Spotlight 2");
ok(await until(ana, () => !!document.querySelector(".line .drop.open .locked") && !document.querySelector(".line .drop.open [data-claim]")) >= 0, "locked: dancers lose Join / Leave");
await ana.page.waitForTimeout(350);
await shot(ana, "06-locked");
ok(await boss.page.textContent("#lock") === "Locked", "the pill says Locked");

step("Admin adds and removes names");
await boss.page.click('[data-tool="people"]');
await openBlock(boss, "Spotlight 2");
await boss.page.fill(".line .drop.open .add input", "Grandma Lee");
await boss.page.press(".line .drop.open .add input", "Enter");
ok(await whoIs(ana, "Spotlight 2", "Grandma Lee") >= 0, "a typed name appears for everyone, even while locked");
ok(await until(ana, () => !!document.querySelector(".line .drop.open .chip")) >= 0 && await avatarOf(ana, '.line .drop.open .chip:has-text("Grandma Lee")') === "initial", "an admin-added name has no avatar: a gray initial circle");
ok(await rest("live/people/grandma-lee", owner).then(r => r.json()).then(v => v && v.avatar === undefined), "and nothing is stored for it");
await boss.page.click('[data-tool="people"]');
ok(await avatarOf(boss, rowOf("Grandma Lee")) === "initial" && await avatarOf(boss, rowOf("Ana")) === "orangutan", "the admin's people list shows both kinds");
await boss.page.click('[data-tool="people"]');
await boss.page.type(".line .drop.open .add input", "Uncle");
await rest("live/claims/spotlight-2/zed", { method: "PUT", body: "5" });  // someone else changes the group while the admin types
await until(boss, () => document.querySelectorAll(".line .drop.open .chip").length === 2);
ok(await boss.page.inputValue(".line .drop.open .add input") === "Uncle" && await boss.page.evaluate(() => document.activeElement.name === "n"), "a live update doesn't interrupt the admin's typing");
await boss.page.fill(".line .drop.open .add input", "");
await boss.page.waitForTimeout(300);
await shot(boss, "07-admin-card");
await boss.page.click('.line .drop.open .chip[data-rm="zed"]');
await boss.page.click('.line .drop.open .chip[data-rm="grandma-lee"]');
ok(await whoIs(ana, "Spotlight 2", "Spotlight 2") >= 0, "removing a name from a group works");
await boss.page.click("#lock");
ok(await until(ana, () => !!document.querySelector(".line .drop.open [data-claim]")) >= 0, "unlocked: Join is back");
await boss.page.click(cellSel("Spotlight 2"));
await boss.page.click('[data-tool="people"]');
await boss.page.click(rowOf("Ben") + " [data-kick]");
ok(await who(boss, "Spotlight 1") === "Ben", "removing a person takes a second tap");
await boss.page.click(rowOf("Ben") + " [data-kick]");
ok(await whoIs(ana, "Spotlight 1", "Spotlight 1") >= 0 && await boss.page.locator(rowOf("Ben")).count() === 0, "then the person and their claims are gone");
await boss.page.click(rowOf("Ana") + " [data-kick]");
await boss.page.click(rowOf("Ana") + " [data-kick]");
ok(await whoIs(ana, "Spotlight 3", "Spotlight 3") >= 0, "removing someone online drops their claims");
ok(await until(boss, () => [...document.querySelectorAll("#plist .p-row:not(.off) .p-name")].some(e => e.textContent === "Ana")) >= 0, "and they stay listed as online");

step("Admin turns an All Skate block into a new group");
const at = i => `.cell[data-i="${i}"]`;
const modeAt = (p, i) => p.page.$eval(at(i), el => el.dataset.mode || "");
const colorAt = (p, i) => p.page.$eval(at(i), el => el.style.getPropertyValue("--c"));
const openAt = async (p, i) => { if (await p.page.$eval(at(i), el => el.getAttribute("aria-expanded")) !== "true") await p.page.click(at(i)); await p.page.waitForSelector(".line .drop.open .card"); };
await openBlock(ana, "Spotlight 3");
await cardButton(ana).click();
ok(await whoIs(boss, "Spotlight 3", "Ana") >= 0, "Ana is in Spotlight 3 (Chorus 1 · A3)");
const s3color = await colorAt(ana, 4);
await openAt(ana, 3);
ok(await ana.page.locator(".line .drop.open [data-morph]").count() === 0, "a dancer can't change an All Skate block");
await openAt(boss, 3);
ok(await boss.page.locator(".line .drop.open [data-morph]").count() === 2, "the admin sees New Spotlight and New Solo Jazz on an All Skate block");
await boss.page.waitForTimeout(300);
await boss.page.$eval(".line .drop.open", el => el.scrollIntoView({ block: "center" }));
await shot(boss, "23-admin-all-skate");
await boss.page.click('.line .drop.open [data-morph="Spotlight"]');
ok(await until(ana, () => document.querySelector('.cell[data-i="3"]').dataset.mode === "Spotlight 3") >= 0, "Chorus 1 · Bridge becomes Spotlight 3 on every phone");
ok(await modeAt(ana, 4) === "Spotlight 4" && await modeAt(ana, 9) === "Spotlight 8", "the later Spotlights are numbered up, in song order");
ok(await whoIs(ana, "Spotlight 4", "Ana") >= 0, "Ana stays with her block, now Spotlight 4");
ok(await colorAt(ana, 4) === s3color && await colorAt(ana, 3) !== s3color, "and it keeps its color; the new group has its own");
ok(await ana.page.$$eval(".group", els => els.map(e => e.dataset.mode).join()) === "Spotlight 1,Spotlight 2,Spotlight 3,Spotlight 4,Spotlight 5,Spotlight 6,Spotlight 7,Spotlight 8,Solo Jazz 1,Solo Jazz 2", "the Spotlights list has it, in order");
ok(await rest("live/modes").then(r => r.json()).then(v => v && v["row-chorus-1-bridge"] === "Spotlight"), "stored under modes/<row>");
ok(await boss.page.locator(".line .drop.open [data-claim]").count() === 1, "its card stays open, with Join");
await openAt(ana, 3);
await cardButton(ana).click();
ok(await until(ana, () => document.querySelector('.cell[data-i="3"]').title.endsWith("Ana")) >= 0 && await rest("live/claims/row-chorus-1-bridge/ana").then(r => r.json()) != null, "a dancer joins the new group");
await ana.page.waitForTimeout(350);
await shot(ana, "24-new-group");
await openAt(boss, 11);
await boss.page.click('.line .drop.open [data-morph="Solo Jazz"]');
ok(await until(ana, () => document.querySelector('.cell[data-i="11"]').dataset.mode === "Solo Jazz 1") >= 0 && await modeAt(ana, 12) === "Solo Jazz 2" && await modeAt(ana, 14) === "Solo Jazz 3", "a new Solo Jazz numbers the Solo Jazz groups on their own");
await openAt(boss, 3);
await boss.page.click(".line .drop.open [data-unmorph]");
ok(await modeAt(boss, 3) === "Spotlight 3", "Back to All Skate takes a second tap");
await boss.page.waitForTimeout(300);
await shot(boss, "25-admin-back");
await boss.page.click(".line .drop.open [data-unmorph]");
ok(await until(ana, () => !document.querySelector('.cell[data-i="3"]').dataset.mode.startsWith("Spot") || document.querySelector('.cell[data-i="3"]').dataset.mode === "All Skate") >= 0, "then it is All Skate again");
ok(await modeAt(ana, 4) === "Spotlight 3" && await whoIs(ana, "Spotlight 3", "Ana") >= 0, "the numbers go back, Ana still in her block");
ok(await rest("live/claims/row-chorus-1-bridge").then(r => r.json()) === null, "and the removed group's names are gone");
await openAt(boss, 11);
await boss.page.click(".line .drop.open [data-unmorph]");
await boss.page.click(".line .drop.open [data-unmorph]");
ok(await rest("live/modes").then(r => r.json()) === null, "nothing left under modes");
await openBlock(ana, "Spotlight 3");
await cardButton(ana).click();
ok(await whoIs(ana, "Spotlight 3", "Spotlight 3") >= 0, "Ana leaves");
await boss.page.click(at(11));

step("Line descriptions");
const descOf = (p, line) => p.page.$eval(`.line[data-l="${line}"] .desc`, el => el.textContent.trim());
ok(await ana.page.$$eval(".desc", els => els.every(e => !e.textContent.trim())), "dancers see no descriptions until one is written");
ok(await boss.page.$$eval(".line .d-btn.empty", els => els.length) > 0, "the admin sees \"Add a description\" on each line");
await boss.page.click('.line[data-l="1"] [data-desc]');
ok(await boss.page.evaluate(() => document.activeElement.name === "d"), "tapping it opens an editor with the cursor in it");
await boss.page.type('.line[data-l="1"] textarea', "Swingouts in the A sections, ");
await rest("live/notes/chorus-2", { method: "PUT", body: JSON.stringify("Piano: stay small") });  // another admin edits a different line meanwhile
ok(await until(boss, () => document.querySelector('.line[data-l="3"] .desc').textContent.includes("Piano")) >= 0, "a live update arrives while typing");
ok(await boss.page.inputValue('.line[data-l="1"] textarea') === "Swingouts in the A sections, " && await boss.page.evaluate(() => document.activeElement.name === "d"), "and doesn't interrupt it");
await boss.page.type('.line[data-l="1"] textarea', "freeze on the bridge");
await shot(boss, "20-desc-editing");
await boss.page.press('.line[data-l="1"] textarea', "Enter");
const saved = await until(ana, () => document.querySelector('.line[data-l="1"] .desc').textContent === "Swingouts in the A sections, freeze on the bridge");
ok(saved >= 0, `Enter saves it and every phone shows it (${saved} ms)`);
ok(await descOf(ana, 3) === "Piano: stay small" && await boss.page.locator(".d-edit").count() === 0, "the editor closes");
await boss.page.click('.line[data-l="3"] [data-desc]');
ok(await boss.page.inputValue('.line[data-l="3"] textarea') === "Piano: stay small", "editing starts from the current text");
await boss.page.fill('.line[data-l="3"] textarea', "Cancelled edit");
await boss.page.click('.line[data-l="3"] [data-dcancel]');
ok(await descOf(boss, 3) === "Piano: stay small", "Cancel keeps the old text");
await boss.page.click('.line[data-l="3"] [data-desc]');
await boss.page.fill('.line[data-l="3"] textarea', "   ");
await boss.page.click('.line[data-l="3"] .d-edit [type=submit]');
ok(await until(ana, () => !document.querySelector('.line[data-l="3"] .desc').textContent) >= 0, "saving it empty removes it for everyone");
await ana.page.evaluate(() => scrollTo(0, 0));
await shot(ana, "21-desc-dancer");
await boss.page.evaluate(() => scrollTo(0, 0));
await shot(boss, "22-desc-admin");

step("Group notes");
const gn = ".line .drop.open .gn";
const cleo = await phone("cleo");
await enterName(cleo, "Cleo", "tiger");
await openBlock(ana, "Spotlight 2");
ok(await ana.page.locator(gn + " [data-desc]").count() === 0 && await ana.page.$eval(gn, el => !el.textContent.trim()), "outside the group: no notes and nothing to edit");
await cardButton(ana).click();
ok(await until(ana, s => document.querySelector(s + " .d-btn.empty")?.textContent === "Add notes for your group", gn) >= 0, "after joining: \"Add notes for your group\"");
await ana.page.click(gn + " [data-desc]");
ok(await ana.page.evaluate(() => document.activeElement.name === "d"), "tapping it opens an editor with the cursor in it");
await ana.page.type(gn + " textarea", "Start low, stay low");
await ana.page.press(gn + " textarea", "Enter");
await ana.page.type(gn + " textarea", "Big finish on 8");
ok(await ana.page.inputValue(gn + " textarea") === "Start low, stay low\nBig finish on 8", "Enter starts a new line instead of saving");
await ana.page.waitForTimeout(250);
await ana.page.$eval(".line .drop.open", el => el.scrollIntoView({ block: "center" }));
await shot(ana, "24-group-notes-editing");
await ana.page.click(gn + " [type=submit]");
ok(await rest("live/gnotes/spotlight-2").then(r => r.json()) === "Start low, stay low\nBig finish on 8", "Save stores it under gnotes/<group>");
await openBlock(cleo, "Spotlight 2");
ok(await until(cleo, s => document.querySelector(s + " p")?.innerText === "Start low, stay low\nBig finish on 8", gn) >= 0, "another dancer reads it, line breaks kept");
ok(await cleo.page.locator(gn + " [data-desc]").count() === 0, "but can't edit it");
await cleo.page.waitForTimeout(250);
await cleo.page.$eval(".line .drop.open", el => el.scrollIntoView({ block: "center" }));
await shot(cleo, "25-group-notes-reader");
await openBlock(boss, "Spotlight 2");
ok(await until(boss, s => !!document.querySelector(s + " [data-desc]:not(.empty)"), gn) >= 0, "the admin can edit it too");
await cleo.ctx.close();
await openBlock(ana, "Spotlight 2");
await cardButton(ana).click();
ok(await until(ana, s => !document.querySelector(s + " [data-desc]") && !!document.querySelector(s + " p"), gn) >= 0, "after leaving: read only");
await rest("live/gnotes", { method: "DELETE", ...owner });
await ana.page.click(cellSel("Spotlight 2"));
await boss.page.click(cellSel("Spotlight 2"));

step("Rename");
await ana2.ctx.close();
await openBlock(ana, "Spotlight 4");
await cardButton(ana).click();
await whoIs(boss, "Spotlight 4", "Ana");
await ana.page.click("#me");
await enterName(ana, "Anna Tan");
ok(await whoIs(boss, "Spotlight 4", "Anna Tan") >= 0, "a changed name keeps its claims");
ok(await until(boss, () => ![...document.querySelectorAll("#plist .p-name")].some(e => e.textContent === "Ana")) >= 0, "and the old name is gone");

step("Big groups");
await openBlock(boss, "Spotlight 6");
for (const n of ["Natasha Lim", "Michael", "Ken Wong", "Alex", "Yvonne", "Hana"]) {
  await boss.page.fill(".line .drop.open .add input", n);
  await boss.page.press(".line .drop.open .add input", "Enter");
}
ok(await whoIs(ana, "Spotlight 6", "Natasha Lim, Michael, Ken Wong, Alex, Yvonne, Hana") >= 0, "six names in one group");
const big = await label(ana, "Spotlight 6");
ok(/^Natasha.* \+\d$/.test(big), `the block shortens to "${big}"`);
await boss.page.click(cellSel("Spotlight 6"));
await boss.page.click('[data-tool="people"]');
await boss.page.waitForTimeout(350);
await shot(boss, "08-admin-page", { fullPage: true });
await shot(ana, "09-dancer-names", { fullPage: true });

/* ---------- timer ---------- */
step("Timer");
// A phone whose clock is seven minutes fast.
const late = await phone("late", { init: () => {
  const Real = Date, off = 7 * 60 * 1000;
  globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + off); } static now() { return Real.now() + off; } };
} });
await late.page.waitForSelector(".cell");
await late.page.click("#j-skip");
ok(await ana.page.isHidden("#timer"), "no timer bar until one is started");
await boss.page.click('[data-tool="timer"]');
await boss.page.waitForTimeout(300);
await shot(boss, "10-admin-timer");
await boss.page.click('[data-min="3"]');
const started = await until(ana, () => !document.querySelector("#timer").hidden);
ok(started >= 0 && started < 1500, `everyone sees the timer (${started} ms)`);
const [a, l, b] = await Promise.all([timerSecs(ana), timerSecs(late), timerSecs(boss)]);
ok(a >= 177 && a <= 180 && Math.abs(a - b) <= 1, `it counts down from 3:00 (dancer ${a}s, admin ${b}s)`);
ok(Math.abs(a - l) <= 1, `a phone with the wrong clock agrees (${l}s)`);
ok(await ana.page.$eval("#timer", el => getComputedStyle(el).position === "sticky") && await ana.page.isHidden("#t-admin"), "pinned, with no controls for dancers");
await ana.page.evaluate(() => scrollTo(0, 600));
await ana.page.waitForTimeout(200);
ok(await ana.page.$eval("#timer", el => el.getBoundingClientRect().top === 0), "it stays at the top when scrolling");
await shot(ana, "11-timer-dancer");
await shot(boss, "12-timer-admin");
await boss.page.click("#t-add");
ok(await until(ana, () => { const m = /^(\d+):(\d\d)$/.exec(document.querySelector("#t-left").textContent); return m && +m[1] * 60 + +m[2] > 230; }) >= 0, "+1 min adds a minute");
const buzzes = p => p.page.evaluate(() => (window.__buzz || []).length);
let before = await buzzes(ana);
await boss.page.click('[data-tool="timer"]');
await boss.page.fill("#msg-form input", "  Back to   the circle  ");
await boss.page.press("#msg-form input", "Enter");
ok(await until(ana, () => document.querySelector("#t-msg-text").textContent === "Back to the circle") >= 0, "a message shows under the countdown on every phone");
ok(await until(ana, () => document.querySelector("#t-msg").classList.contains("ping")) >= 0 && await buzzes(ana) === before + 1, "it flashes and buzzes once");
ok(await ana.page.isHidden("#t-unmsg") && await boss.page.isVisible("#t-unmsg"), "only the admin can remove it");
await shot(ana, "11b-message-dancer");
await shot(boss, "12b-message-admin");
before = await buzzes(ana);
ok(await boss.page.textContent("#t-stop") === "End", "the admin's button says End while it runs");
await boss.page.click("#t-stop");
ok(await until(ana, () => document.querySelector("#timer").classList.contains("done")) >= 0 && await ana.page.textContent("#t-left") === "Time's up", "End makes it \"Time's up\" for everyone now");
ok(await until(late, () => document.querySelector("#timer").classList.contains("done")) >= 0, "on the wrong-clock phone too");
await sleep(400);
ok(await buzzes(ana) === before + 1 && await ana.page.isVisible("#t-msg"), "the phone buzzes, and the message stays");
await shot(ana, "11c-ended-early");
await boss.page.click("#t-stop");
ok(await until(ana, () => document.querySelector(".timer-in").hidden && !document.querySelector("#timer").hidden) >= 0, "Clear removes the timer; the message stays on its own");
await shot(ana, "11d-message-alone");
await boss.page.click("#t-unmsg");
ok(await until(ana, () => document.querySelector("#timer").hidden) >= 0, "removing the message hides the bar for everyone");
before = await buzzes(ana);
await boss.page.click('[data-tool="timer"]');
await boss.page.fill("#custom input", "0.1");
await boss.page.press("#custom input", "Enter");
ok(await until(ana, () => /^0:0[1-6]$/.test(document.querySelector("#t-left").textContent)) >= 0, "a custom length starts");
ok(await until(ana, () => document.querySelector("#timer").classList.contains("done"), null, 9000) >= 0 && await ana.page.textContent("#t-left") === "Time's up", "it ends on \"Time's up\"");
ok(await until(late, () => document.querySelector("#timer").classList.contains("done"), null, 2000) >= 0, "on the wrong-clock phone too");
await sleep(600);
ok(await buzzes(ana) === before + 1, "the phone buzzes once");
await shot(ana, "13-times-up");
await shot(boss, "14-times-up-admin");
await boss.page.click("#t-add");
ok(await until(ana, () => /^(1:00|0:5\d)$/.test(document.querySelector("#t-left").textContent)) >= 0, "+1 min after the end starts a fresh minute");
await boss.page.click("#t-stop");
await late.ctx.close();

/* ---------- clear, offline, live off ---------- */
step("Clear everything");
await boss.page.click('[data-tool="people"]');
await boss.page.click("#clear");
ok(await who(boss, "Spotlight 6") !== "Spotlight 6" && await boss.page.textContent("#clear") === "Tap again to clear", "clearing asks for a second tap");
await shot(boss, "15-clear-armed");
await boss.page.click("#clear");
ok(await whoIs(ana, "Spotlight 6", "Spotlight 6") >= 0 && await whoIs(ana, "Spotlight 4", "Spotlight 4") >= 0, "then every claim is gone");
ok(await until(boss, () => document.querySelectorAll("#plist .p-row").length === 1 && !document.querySelector("#plist .p-row.off")) >= 0, "and only people who are online remain");
await ana.page.evaluate(() => scrollTo(0, 0));

step("Database unreachable");
const cut = await phone("cut", { block: "**/firebasejs/**" });
await cut.page.waitForSelector(".cell");
await cut.page.click("#j-skip");
ok(await until(cut, () => document.querySelector("#net").textContent === "Names offline") >= 0, "a blocked SDK leaves the map with a quiet status line");
await openBlock(cut, "Spotlight 1");
ok(await cardButton(cut).isDisabled(), "and Join is disabled");
await cut.page.evaluate(() => scrollTo(0, 1e5));
await cut.page.waitForTimeout(200);
await shot(cut, "16-offline");
await cut.ctx.close();

step("Live switched off (DB_URL empty)");
for (const [w, h] of [[390, 844], [320, 640], [1280, 800]]) {
  const off = await phone("off" + w, { width: w, height: h, url: page0 + "?emu=off" });
  await off.page.waitForSelector(".cell");
  await off.page.waitForTimeout(400);
  ok(await off.page.isHidden("#join") && await off.page.isHidden("#me") && await off.page.isHidden("#admin") && await off.page.isHidden("#timer"), `${w}px: no prompt, name, admin or timer`);
  ok(await off.page.evaluate(() => !document.querySelector("[data-claim]") && !Object.keys(window).some(k => /firebase/i.test(k)) && !performance.getEntriesByType("resource").some(r => /firebasejs/.test(r.name))), `${w}px: no Join buttons, and the SDK is never fetched`);
  ok(await noSideScroll(off), `${w}px: nothing scrolls sideways`);
  await shot(off, `17-live-off-${w}`, { fullPage: true });
  await off.ctx.close();
}

step("Other widths, live on");
await boss.ctx.close();
await ana.ctx.close();
await rest("live", { method: "PUT", ...owner, body: JSON.stringify({
  people: Object.fromEntries(["Natasha", "Michael", "Ken Wong", "Alex", "Yvonne", "Hana", "Bob The Builder", "Mamak Pro 321", "Wei"].map((n, i) => [n.toLowerCase().replace(/ /g, "-"), { name: n, ...(n === "Mamak Pro 321" ? {} : { avatar: AVATARS[(i * 5) % 12] }) }])),
  claims: { "spotlight-1": { wei: 1 }, "spotlight-3": { "bob-the-builder": 1 }, "spotlight-4": { "mamak-pro-321": 1 }, "spotlight-5": { natasha: 1, michael: 2 },
    "spotlight-6": { natasha: 1, michael: 2, "ken-wong": 3, alex: 4, yvonne: 5, hana: 6 }, "spotlight-7": { natasha: 1, michael: 2, "ken-wong": 3, alex: 4, yvonne: 5, hana: 6 }, "solo-jazz-2": { wei: 1, alex: 2 } },
  timer: { end: Date.now() + 9 * 60000 + 30000, len: 600000 },
}) });
for (const [w, h] of [[320, 640], [390, 844], [1280, 800]]) {
  for (const role of ["dancer", "admin"]) {
    const p = await phone(role + w, { width: w, height: h, url: live + (role === "admin" ? "#admin=emu" : "") });
    await p.page.waitForSelector(".cell");
    await enterName(p, "Wei");
    await openBlock(p, "Spotlight 6");
    if (role === "admin") { await p.page.click('[data-tool="people"]'); }
    await p.page.click('.group[data-mode="Solo Jazz 2"] .g-head');
    await p.page.waitForTimeout(450);
    ok(await noSideScroll(p), `${w}px ${role}: nothing scrolls sideways`);
    ok(await p.page.$$eval(".cell[data-labels] .lab", els => els.every(e => e.scrollWidth <= e.parentElement.clientWidth)), `${w}px ${role}: every label fits its block`);
    await shot(p, `18-${role}-${w}`, { fullPage: true });
    await p.ctx.close();
  }
}
await rest("live", { method: "DELETE", ...owner });

/* ---------- rules ---------- */
step("Database rules");
const put = (path, body) => rest(path, { method: "PUT", body: JSON.stringify(body) }).then(r => r.status);
ok(await put("live/people/x", { name: "X" }) === 200, "a name can be written");
ok(await put("live/people/x", { name: 5 }) !== 200, "a name must be text");
ok(await put("live/people/x", { name: "x".repeat(41) }) !== 200, "and at most 40 characters");
ok(await put("live/people/x", { name: "X", role: "admin" }) !== 200, "no extra fields on a person");
ok(await put("live/people/x", { name: "X", avatar: "durian" }) === 200, "an avatar can be written");
ok(await put("live/people/x", { name: "X", avatar: 5 }) !== 200 && await put("live/people/x", { name: "X", avatar: "z".repeat(21) }) !== 200 && await put("live/people/x", { name: "X", avatar: "z".repeat(20) }) === 200, "it is text of at most 20 characters");
ok(await put("live/people/" + "y".repeat(61), { name: "Y" }) !== 200, "ids are at most 60 characters");
ok(await put("live/claims/spotlight-1/x", "soon") !== 200 && await put("live/claims/spotlight-1/x", 5) === 200, "a claim is a number");
ok(await put("live/timer", { end: 1 }) !== 200 && await put("live/timer", { end: 1, len: 60000 }) === 200, "a timer needs an end and a length");
ok(await put("live/msg", { text: "Hi" }) !== 200 && await put("live/msg", { text: "", at: 1 }) !== 200 && await put("live/msg", { text: "x".repeat(141), at: 1 }) !== 200, "a message needs text of 1 to 140 characters and a time");
ok(await put("live/msg", { text: "Hi", at: 1 }) === 200, "a message can be written");
ok(await put("live/locked", "yes") !== 200 && await put("live/locked", true) === 200, "the lock is true or false");
ok(await put("live/modes/row-intro", 5) !== 200 && await put("live/modes/row-intro", "") !== 200 && await put("live/modes/row-intro", "Spotlight") === 200, "an added group is a kind name");
ok(await put("live/notes/chorus-1", "Swingouts") === 200, "a line description can be written");
ok(await put("live/notes/chorus-1", 5) !== 200 && await put("live/notes/chorus-1", "") !== 200 && await put("live/notes/chorus-1", "x".repeat(281)) !== 200, "it is text of 1 to 280 characters");
ok(await put("live/gnotes/spotlight-2", "Start low\nBig finish") === 200, "a group's notes can be written");
ok(await put("live/gnotes/spotlight-2", 5) !== 200 && await put("live/gnotes/spotlight-2", "") !== 200 && await put("live/gnotes/spotlight-2", "x".repeat(1001)) !== 200, "they are text of 1 to 1000 characters");
ok(await put("live/junk", 1) !== 200, "nothing else under /live");
ok(await put("other", 1) !== 200 && (await rest("other")).status !== 200 && (await rest("")).status !== 200, "nothing outside /live can be read or written");
ok((await rest("live")).status === 200, "/live is readable");
await rest("", { method: "DELETE", ...owner });

await browser.close();
if (errors.length) { console.log("\nPage errors:\n  " + [...new Set(errors)].join("\n  ")); failed++; }
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);

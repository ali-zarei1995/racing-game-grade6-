import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformWithEsbuild } from "vite";
const { code } = await transformWithEsbuild(
  readFileSync("src/questions.ts", "utf8"),
  "questions.ts",
  { loader: "ts" },
);
const { bank, grade, draw } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
for (let t = 0; t < 100; t++) {
  const a = draw();
  assert.equal(new Set(a.map((o) => o.id)).size, 20);
  assert.deepEqual(
    [0, 1, 2].map((l) => a.filter((o) => bank[o.id].lesson === l).length),
    [7, 7, 6],
  );
  assert.equal(a.filter((o) => bank[o.id].type === 5).length, 3);
}
const quick = process.argv.includes("--resume");
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
const ctx = await browser.newContext({
    viewport: { width: 740, height: 460 },
    hasTouch: true,
  }),
  p = await ctx.newPage(),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 200));
});
p.setDefaultTimeout(45000);
const click = (s) => p.locator(s).first().click(),
  get = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem("race6-progress")));
try {
  await ctx.setOffline(true);
  await p.goto("file://" + process.cwd() + "/dist/index.html");
  await click(".start");
  await p.waitForSelector("form");
  console.log("file offline ok");
  await ctx.setOffline(false);
  await p.goto("http://localhost:4190/");
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForSelector(".home");
  console.log("cached reload", await p.evaluate(() => navigator.onLine));
  await click('[aria-label="تنظیمات"]');
  if (quick) {
    for (const link of await p.locator(".downloads a").all()) {
      const dl = p.waitForEvent("download");
      await link.click();
      const d = await dl;
      assert.equal(
        readFileSync(await d.path())
          .subarray(0, 2)
          .toString(),
        "PK",
      );
      console.log("offline ZIP", d.suggestedFilename());
    }
  } else await p.locator("input[type=checkbox]").last().check();
  await click(".modal .primary");
  await click(".start");
  await click("form button");
  await p.waitForSelector(".error");
  await p.fill("[name=first]", "آزمایش");
  await p.fill("[name=last]", "آفلاین");
  await click("form button");
  await p.waitForSelector("canvas");
  await p.keyboard.down("ArrowRight");
  await p.waitForTimeout(850);
  await p.keyboard.up("ArrowRight");
  await p.keyboard.press("Escape");
  await p.waitForSelector(".modal");
  console.log("pause", (await get()).m);
  await click(".modal .primary");
  await p.locator(".controls button").first().tap();
  let expected = [],
    short = 0,
    car = 0;
  for (let n = 0; n < 20; n++) {
    if (quick) {
      await p.waitForSelector(".game canvas");
      await p.keyboard.press("Escape");
      await p.waitForSelector(".modal");
      await p.evaluate(() => {
        const r = JSON.parse(localStorage.getItem("race6-progress"));
        const i = r.scores.length,
          base = [0, 3, 7, 10, 14, 17].filter((x) => x <= i).pop();
        r.m.d = (i - base + 1) * 210 - 3;
        r.m.v = 17;
        localStorage.setItem("race6-progress", JSON.stringify(r));
      });
      await p.reload();
      await click(".start");
    }
    await p.keyboard.down("ArrowUp");
    await p.waitForSelector(".question");
    await p.keyboard.up("ArrowUp");
    const run = await get(),
      entry = run.deck[n],
      q = bank[entry.id];
    assert.equal(run.car, car);
    let answer;
    if (q.type === 5) {
      answer = ["بلبل و قمری", "تفکر", "سم و اژدها"][q.lesson];
      short++;
      await p.fill(".modal input", answer);
      await click("form button");
    } else {
      answer = q.key.split("|")[n % 5 === 0 ? 1 : 0];
      await p
        .locator(".choices button")
        .nth(entry.options.indexOf(answer))
        .click();
    }
    expected.push(grade(q, answer));
    await p.waitForSelector(".feedback");
    assert.deepEqual((await get()).scores, expected);
    console.log(n + 1, run.m.drive.toFixed(2), run.m.points, car, errors);
    await click(".modal .primary");
    if ([3, 7, 10, 14, 17].includes(n + 1)) {
      car++;
      await p.getByText("خودروی جدید آزاد شد!").waitFor();
      await click(".modal button:not(.primary)");
      await p.locator(".cars button").nth(car).click();
      await click(".modal .primary");
      await click(".modal .primary");
    }
  }
  assert.equal(short, 3);
  await p.waitForSelector(".certificate");
  const dl = p.waitForEvent("download");
  await click("a.button");
  await (await dl).saveAs("/tmp/grade.png");
  await p.pdf({ path: "/tmp/print.pdf", format: "A4" });
  await p.reload();
  await p.getByText("آخرین کارنامه").click();
  await p.waitForSelector(".certificate");
  console.log("report", await get(), errors);
  assert.equal(errors.length, 0);
} finally {
  console.log("errors", errors);
  await browser.close();
}

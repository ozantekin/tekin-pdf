/** Yazı kutusunu boyutlandırma, paragraf, birleştirme ve "neden düzenlenemiyor" (sentetik belgeler). */
import { expect, test, type Page } from "@playwright/test";
import * as mupdf from "mupdf";

const P = ["Bu sozlesme taraflar arasinda asagida yazili kosullarla ve karsilikli", "anlasma ile duzenlenmis olup imzalandigi tarihten itibaren gecerli", "sayilir. Taraflar bu kosullara uymayi pesinen kabul ve taahhut", "ederler."];
const line = (s: string, x: number, y: number) => `BT /F1 11 Tf 1 0 0 1 ${x} ${842 - y} Tm (${s}) Tj ET\n`;
const PARA = P.map((s, i) => line(s, 60, 100 + i * 20)).join("");
const LIST = line("Kisa baslik", 60, 300) + line("Ikinci satir", 60, 330);
const SKEW = "q 0.8 0.6 -0.6 0.8 0 0 cm BT /F1 60 Tf 1 0 0 1 300 150 Tm 0.7 g (FILIGRAN) Tj ET Q\n";

function pdf(content: string): Buffer {
  const d = new mupdf.PDFDocument();
  const res = d.addObject({ Font: { F1: d.addSimpleFont(new mupdf.Font("Helvetica"), "Latin") } });
  d.insertPage(-1, d.addPage([0, 0, 595, 842], 0, res, content));
  return Buffer.from(d.saveToBuffer("").asUint8Array().slice());
}
const pageLines = (bytes: Buffer): string[] =>
  new mupdf.PDFDocument(new Uint8Array(bytes)).loadPage(0).toStructuredText("").asText().split("\n").map((s) => s.trim()).filter(Boolean);

async function open(page: Page, content: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { localStorage.setItem("siddik.tour", "1"); });
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Aç/ }).first().click();
  await (await chooser).setFiles({ name: "kutu.pdf", mimeType: "application/pdf", buffer: pdf(content) });
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  return errors;
}
async function save(page: Page): Promise<Buffer> {
  const wait = page.waitForEvent("download");
  await page.getByTestId("savebtn").click();
  const stream = await (await wait).createReadStream();
  const parts: Buffer[] = [];
  for await (const c of stream) parts.push(c as Buffer);
  return Buffer.concat(parts);
}
const editor = (page: Page) => page.getByTestId("text-editor");
/** Ekranda görünen satır sayısı. */
const rows = (page: Page) => editor(page).evaluate((el: HTMLTextAreaElement) => Math.round(el.scrollHeight / parseFloat(getComputedStyle(el).lineHeight)));
async function dragHandle(page: Page, id: string, dx: number) {
  const b = (await page.getByTestId(id).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

test("açık aralıklı paragraf tek kutudur; daraltıp genişletince ekran ile PDF aynı bölünür", async ({ page }) => {
  const errors = await open(page, PARA);
  await expect(page.getByTestId("block")).toHaveCount(1);
  await page.getByTestId("block").click();
  await expect(editor(page)).toHaveValue(P.join(" "));
  const before = await rows(page);
  const w0 = (await editor(page).boundingBox())!.width;

  await dragHandle(page, "thandle-e", -w0 * 0.45);
  await expect.poll(async () => (await editor(page).boundingBox())!.width).toBeLessThan(w0 * 0.7);
  await expect.poll(() => rows(page)).toBeGreaterThan(before);
  await expect(editor(page)).toBeFocused(); // sürükleme kutuyu kapatmaz
  const narrow = await rows(page);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(editor(page)).toHaveCount(0);
  const saved = await save(page);
  expect(pageLines(saved).length).toBe(narrow);
  expect(pageLines(saved).join(" ")).toBe(P.join(" "));

  // yeniden tıklayınca yine tek kutu; sol köşeden genişletince satır azalır
  await expect(page.getByTestId("block")).toHaveCount(1);
  await page.getByTestId("block").click();
  await expect(editor(page)).toHaveValue(P.join(" "));
  await dragHandle(page, "thandle-se", 250); // çok satırlı kutuda köşe tutamaçları görünür
  await expect.poll(() => rows(page)).toBeLessThan(narrow);
  const wide = await rows(page);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(editor(page)).toHaveCount(0);
  expect(pageLines(await save(page)).length).toBe(wide);

  await page.getByTitle("Geri Al").click();
  await expect(async () => expect(pageLines(await save(page)).length).toBe(narrow)).toPass();
  await page.getByTitle("Yinele").click();
  await expect(async () => expect(pageLines(await save(page)).length).toBe(wide)).toPass();
  expect(errors).toEqual([]);
});

test("yeni yazı eklerken de kutu daraltılır", async ({ page }) => {
  const errors = await open(page, LIST);
  await page.getByRole("button", { name: "Metin Ekle" }).click();
  await page.locator(".page").click({ position: { x: 80, y: 500 } });
  await editor(page).fill("bir iki uc dort bes alti yedi sekiz dokuz on on bir on iki");
  const w0 = (await editor(page).boundingBox())!.width;
  await dragHandle(page, "thandle-e", -w0 / 2);
  await expect.poll(() => rows(page)).toBeGreaterThan(1);
  const n = await rows(page);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(editor(page)).toHaveCount(0);
  expect(pageLines(await save(page)).length).toBe(2 + n);
  expect(errors).toEqual([]);
});

test("Shift ile seçilen yazılar birlikte düzenlenir; alttaki satır eklenebilir", async ({ page }) => {
  const errors = await open(page, LIST);
  const blocks = page.getByTestId("block");
  await expect(blocks).toHaveCount(2);
  await blocks.nth(0).click({ modifiers: ["Shift"] });
  await blocks.nth(1).click({ modifiers: ["Shift"] });
  await page.getByTestId("edit-together").click();
  await expect(editor(page)).toHaveValue("Kisa baslik\nIkinci satir");
  await page.keyboard.press("Escape");
  await blocks.nth(0).click();
  await page.getByTestId("join-below").click();
  await expect(editor(page)).toHaveValue("Kisa baslik Ikinci satir");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(editor(page)).toHaveCount(0);
  const out = pageLines(await save(page)).join(" ");
  expect(out).toBe("Kisa baslik Ikinci satir");
  expect(errors).toEqual([]);
});

test("düzenlenemeyen filigrana tıklayınca nedeni yazar", async ({ page }) => {
  const errors = await open(page, LIST + SKEW);
  const found = new mupdf.PDFDocument(new Uint8Array(pdf(LIST + SKEW))).loadPage(0).search("FILIGRAN");
  const q = found[found.length - 1][0];
  const box = (await page.locator(".page").boundingBox())!;
  const z = box.width / 595;
  await page.locator(".page").click({ position: { x: ((q[0] + q[6]) / 2) * z, y: ((q[1] + q[7]) / 2) * z } });
  await expect(page.getByText(/filigran; belge bozulmasın/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("yazı kutusu sürüklenerek taşınır", async ({ page }) => {
  const errors = await open(page, LIST);
  await page.getByTestId("block").first().click();
  await dragHandle(page, "thandle-move", 150);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(editor(page)).toHaveCount(0);
  const st = new mupdf.PDFDocument(new Uint8Array(await save(page))).loadPage(0).toStructuredText("");
  const j = JSON.parse(st.asJSON()) as { blocks: { lines: { text: string; bbox: { x: number } }[] }[] };
  const moved = j.blocks.flatMap((b) => b.lines).find((l) => l.text.includes("Kisa"))!;
  expect(moved.bbox.x).toBeGreaterThan(120);
  expect(errors).toEqual([]);
});

test("bul ve tümünü değiştir tek adımda geri alınır", async ({ page }) => {
  const errors = await open(page, LIST);
  await page.getByTitle("Bul…", { exact: true }).click();
  await page.getByPlaceholder("Belgede ara").fill("SATİR"); // Türkçe kuralla büyük harfle de bulur
  await page.getByTestId("replace-toggle").click();
  await page.getByTestId("replace-input").fill("paragraf");
  await page.getByTestId("replace-all").click();
  await expect(page.getByText("1 yer değiştirildi.", { exact: false })).toBeVisible();
  expect(pageLines(await save(page)).join(" ")).toContain("Ikinci paragraf");
  await page.getByTitle("Geri Al").click();
  await expect(async () => expect(pageLines(await save(page)).join(" ")).toContain("Ikinci satir")).toPass();
  await expect(page.getByTitle("Geri Al")).toBeDisabled();
  expect(errors).toEqual([]);
});

test("sayfa yazısı kopyalanır ve sayfa resim olarak kaydedilir", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const errors = await open(page, LIST);
  await page.getByRole("button", { name: "Görüntüle" }).click();
  await page.getByTestId("copy-text").click();
  await expect(page.getByText(/yazısı kopyalandı/)).toBeVisible();
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Ikinci satir");
  const wait = page.waitForEvent("download");
  await page.getByTestId("page-image").click();
  const d = await wait;
  expect(d.suggestedFilename()).toBe("kutu-sayfa-1.png");
  const parts: Buffer[] = [];
  for await (const c of await d.createReadStream()) parts.push(c as Buffer);
  expect(Buffer.concat(parts).subarray(1, 4).toString()).toBe("PNG");
  expect(errors).toEqual([]);
});

test("resimlerden PDF yapılır", async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem("siddik.tour", "1"); });
  await page.goto("/");
  const png = (w: number, h: number) => {
    const p = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
    p.clear(128);
    return Buffer.from(p.asPNG());
  };
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("welcome-images").click();
  await (await chooser).setFiles([{ name: "tarla.png", mimeType: "image/png", buffer: png(300, 200) }, { name: "b.png", mimeType: "image/png", buffer: png(200, 300) }]);
  await expect(page.getByTestId("doc-title")).toContainText("tarla.pdf •");
  const doc = new mupdf.PDFDocument(new Uint8Array(await save(page)));
  expect(doc.countPages()).toBe(2);
  expect(doc.loadPage(0).getBounds()).toEqual([0, 0, 842, 595]);
  expect(doc.loadPage(1).getBounds()).toEqual([0, 0, 595, 842]);
});

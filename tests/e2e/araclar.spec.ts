/** Sayfa araçları, seçme, hizalama, bölme, akış, dışa aktarma ve karşılaştırma (sentetik belgeler). */
import { expect, test, type Page } from "@playwright/test";
import * as mupdf from "mupdf";

const line = (s: string, x: number, y: number) => `BT /F1 11 Tf 1 0 0 1 ${x} ${842 - y} Tm (${s}) Tj ET\n`;
const DOC = line("GIZLI numara 4815", 60, 100) + line("Acik kalan satir", 60, 160);

function pdf(...pages: string[]): Buffer {
  const d = new mupdf.PDFDocument();
  const res = d.addObject({ Font: { F1: d.addSimpleFont(new mupdf.Font("Helvetica"), "Latin") } });
  for (const c of pages) d.insertPage(-1, d.addPage([0, 0, 595, 842], 0, res, c));
  return Buffer.from(d.saveToBuffer("").asUint8Array().slice());
}
const load = (bytes: Buffer) => new mupdf.PDFDocument(new Uint8Array(bytes));
const textOf = (bytes: Buffer, p = 0) => load(bytes).loadPage(p).toStructuredText("").asText().replace(/\s+/g, " ").trim();

const errorsOf = new WeakMap<Page, string[]>();
async function open(page: Page, ...pages: string[]) {
  const errors: string[] = [];
  errorsOf.set(page, errors);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => { localStorage.setItem("siddik.tour", "1"); });
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Aç/ }).first().click();
  await (await chooser).setFiles({ name: "arac.pdf", mimeType: "application/pdf", buffer: pdf(...pages) });
  await expect(page.locator(".page img").first()).toBeVisible();
}
test.afterEach(({ page }) => expect(errorsOf.get(page) ?? []).toEqual([]));

async function download(page: Page, click: () => Promise<unknown>) {
  const wait = page.waitForEvent("download");
  await click();
  const d = await wait;
  const parts: Buffer[] = [];
  for await (const c of await d.createReadStream()) parts.push(c as Buffer);
  return { name: d.suggestedFilename(), data: Buffer.concat(parts) };
}
const save = async (page: Page) => (await download(page, () => page.getByTestId("savebtn").click())).data;

/** Sayfa koordinatıyla (pt) sürükler. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const box = (await page.locator('[data-page="0"]').boundingBox())!;
  const k = box.width / 595;
  await page.mouse.move(box.x + from[0] * k, box.y + from[1] * k);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0] * k, box.y + to[1] * k, { steps: 8 });
  await page.mouse.up();
}
const tools = (page: Page) => page.getByRole("button", { name: "Karart / Kırp" }).click();

test("karartma yazıyı siler, geri al getirir; beyazla kapatma da siler", async ({ page }) => {
  await open(page, DOC);
  await tools(page);
  await expect(page.getByTestId("region-apply")).toBeDisabled();
  await drag(page, [55, 86], [250, 106]);
  await page.getByTestId("region-apply").click();
  await expect(page.getByText("altındaki içerik silindi", { exact: false })).toBeVisible();
  expect(textOf(await save(page))).toBe("Acik kalan satir");
  await page.getByTitle("Geri Al").click();
  await expect.poll(async () => textOf(await save(page))).toContain("GIZLI");
  await page.getByTestId("tool-white").check();
  await drag(page, [55, 146], [250, 166]);
  await page.getByTestId("region-apply").click();
  await expect(page.getByText("altındaki içerik silindi", { exact: false })).toBeVisible();
  expect(textOf(await save(page))).toBe("GIZLI numara 4815");
});

test("kırpma tüm sayfalara uygulanır", async ({ page }) => {
  await open(page, DOC, DOC);
  await tools(page);
  await page.getByTestId("tool-crop").check();
  await drag(page, [30, 60], [330, 260]);
  await page.getByTestId("crop-all").check();
  await page.getByTestId("region-apply").click();
  await expect(page.getByText("2 sayfa kırpıldı", { exact: false })).toBeVisible();
  const out = load(await save(page));
  for (const p of [0, 1]) {
    const [x0, y0, x1, y1] = out.loadPage(p).getBounds();
    expect(Math.abs(x1 - x0 - 300)).toBeLessThan(3);
    expect(Math.abs(y1 - y0 - 200)).toBeLessThan(3);
  }
});

test("bağlantı eklenir, listelenir ve silinir; geçersiz adres açıklanır", async ({ page }) => {
  await open(page, DOC);
  await tools(page);
  await page.getByTestId("tool-link").check();
  await drag(page, [55, 150], [200, 166]);
  await page.getByTestId("link-target").fill("merhaba");
  await page.getByTestId("region-apply").click();
  await expect(page.getByText("sayfa numarası yazın", { exact: false })).toBeVisible();
  // geçersiz adres bir motor hatasıdır; konsola hata olarak düşmemeli
  await drag(page, [55, 150], [200, 166]);
  await page.getByTestId("link-target").fill("www.ornek.test");
  await page.getByTestId("region-apply").click();
  await expect(page.getByTestId("linkbox")).toHaveCount(1);
  expect(load(await save(page)).loadPage(0).getLinks().map((l) => l.getURI())).toEqual(["https://www.ornek.test"]);
  await page.getByTestId("link-delete").click();
  await expect(page.getByTestId("linkbox")).toHaveCount(0);
});

test("görüntülerken sürükleyerek yazı seçilir ve kopyalanır", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, DOC);
  await drag(page, [61, 96], [300, 158]);
  await expect(page.getByTestId("textsel").first()).toBeVisible();
  await page.getByTestId("copy-selection").click();
  await expect(page.getByText("Seçili yazı kopyalandı.")).toBeVisible();
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("numara 4815");
});

test("seçili yazılar sola hizalanır, tek geri al adımıdır", async ({ page }) => {
  await open(page, line("Birinci yazi", 60, 100) + line("Ikinci yazi", 220, 200));
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  await page.getByTestId("block").nth(0).click({ modifiers: ["Shift"] });
  await page.getByTestId("block").nth(1).click({ modifiers: ["Shift"] });
  await page.getByTestId("align-left").click();
  await expect.poll(async () => {
    const x = await page.getByTestId("block").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().x)));
    return x.length === 2 && Math.abs(x[0] - x[1]) <= 2;
  }).toBe(true);
  await page.getByTitle("Geri Al").click();
  await expect(page.getByTitle("Geri Al")).toBeDisabled();
});

test("kutu imleçten bölünür", async ({ page }) => {
  await open(page, line("Bu cumle ikiye ayrilacak", 60, 100));
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  await page.getByTestId("block").click();
  await page.getByTestId("text-editor").evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(14, 14));
  await page.getByTestId("split").click();
  await expect(page.getByTestId("block")).toHaveCount(2);
});

test("taşan yazı başka kutuya aktarılır", async ({ page }) => {
  await open(page, line("Kisa bir satir", 60, 100) + line("devami burada", 60, 300));
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  await page.getByTestId("block").first().click();
  const long = "Kisa bir satir ama artik cok daha uzun bir cumle oldugu icin tek satira sigmayacak kadar uzadi";
  await page.getByTestId("text-editor").fill(long);
  await page.getByTestId("flow").click();
  await expect(page.getByTestId("flow-cancel")).toBeVisible();
  await page.getByTestId("block").last().click();
  await expect(page.getByText("seçtiğiniz kutuya aktarıldı", { exact: false })).toBeVisible();
  expect(textOf(await save(page))).toBe(`${long} devami burada`);
});

test("Word ve Excel olarak kaydedilir", async ({ page }) => {
  await open(page, DOC);
  for (const [id, ext] of [["export-docx", "docx"], ["export-xlsx", "xlsx"]]) {
    const f = await download(page, () => page.getByTestId(id).click());
    expect(f.name).toBe(`arac.${ext}`);
    expect(f.data.subarray(0, 2).toString()).toBe("PK");
    expect(f.data.toString("utf8")).toContain("Acik kalan satir");
  }
});

test("başka bir PDF ile karşılaştırılır", async ({ page }) => {
  await open(page, DOC);
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("compare").click();
  await (await chooser).setFiles({ name: "diger.pdf", mimeType: "application/pdf", buffer: pdf(DOC.replace("4815", "9999")) });
  await expect(page.getByTestId("compare-dialog")).toContainText("1 fark bulundu.");
  await expect(page.getByTestId("cmp-change")).toContainText("“4815” → “9999”");
  await expect(page.getByTestId("cmp-mark")).toHaveCount(2);
  await page.getByRole("button", { name: "Kapat", exact: true }).click();
  await expect(page.getByTestId("compare-dialog")).toHaveCount(0);
});

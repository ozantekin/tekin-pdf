/** Karartma, kırpma, bağlantı, seçme, hizalama, bölme, akış, dışa aktarma ve karşılaştırma. */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";
import { diffWords } from "./diff";
import { mergeFragments } from "./layout";
import type { TextLine } from "./text-model";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const line = (s: string, x: number, y: number) => `BT /F1 11 Tf 1 0 0 1 ${x} ${842 - y} Tm (${s}) Tj ET\n`;

function make(...pages: string[]): Uint8Array {
  const d = new mupdf.PDFDocument();
  const res = d.addObject({ Font: { F1: d.addSimpleFont(new mupdf.Font("Helvetica"), "Latin") } });
  for (const c of pages) d.insertPage(-1, d.addPage([0, 0, 595, 842], 0, res, c));
  return d.saveToBuffer("").asUint8Array().slice();
}
const open = (...pages: string[]) => { const e = new PdfEngine(loader); e.open(make(...pages)); return e; };
const text = (b: Uint8Array, p = 0) => new mupdf.PDFDocument(b.slice()).loadPage(p).toStructuredText("").asText();
/** Dosyadaki bütün akışlar açılmış halde: silinen yazı hiçbir yerde kalmamalı. */
function everything(bytes: Uint8Array): string {
  const d = new mupdf.PDFDocument(bytes.slice());
  let out = "";
  for (let i = 1; i < d.countObjects(); i++) {
    const o = d.newIndirect(i);
    out += o.resolve().toString();
    if (o.isStream()) out += new TextDecoder("latin1").decode(o.readStream().asUint8Array());
  }
  return out;
}

const PAGE = line("GIZLI-NUMARA 4815162342", 60, 100) + line("Acik kalan satir", 60, 140);

describe("karartma ve beyazla kapatma", () => {
  for (const fill of ["black", "white"] as const) {
    it(`${fill}: yazı dosyadan silinir, geri al geri getirir`, async () => {
      const e = open(PAGE);
      expect(everything(e.save())).toContain("GIZLI");
      await e.redact(0, [55, 88, 300, 104], fill);
      const saved = e.save();
      expect(text(saved)).not.toContain("GIZLI");
      expect(text(saved)).not.toContain("4815162342");
      expect(text(saved)).toContain("Acik kalan satir");
      expect(everything(saved)).not.toContain("GIZLI");
      const px = new mupdf.PDFDocument(saved.slice()).loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, false, true);
      expect(px.getPixels()[96 * px.getStride() + 200]).toBe(fill === "black" ? 0 : 255);
      e.undo();
      expect(text(e.save())).toContain("GIZLI");
    });
  }

  it("alanın altındaki not ve bağlantı da silinir; bekleyen başka karartma işaretine dokunulmaz", async () => {
    const e = open(PAGE);
    e.addNote(0, 100, 92, "gizli not");
    await e.addLink(0, [60, 90, 200, 104], "https://ornek.test");
    const doc = (e as unknown as { d: () => mupdf.PDFDocument }).d();
    const other = doc.loadPage(0).createAnnotation("Redact");
    other.setRect([55, 128, 300, 144]);
    await e.redact(0, [55, 88, 300, 104], "black");
    expect(e.getNotes(0)).toHaveLength(0);
    expect(e.getLinks(0)).toHaveLength(0);
    expect(text(e.save())).toContain("Acik kalan satir");
  });
});

describe("kırpma", () => {
  it("görünen alan küçülür; geri al eski boyuta döner", async () => {
    const e = open(PAGE, PAGE);
    const r = await e.cropPages([0, 1], [40, 60, 340, 260]);
    expect(r.sizes).toEqual([{ width: 300, height: 200 }, { width: 300, height: 200 }]);
    expect(text(e.save())).toContain("GIZLI");
    const out = new PdfEngine(loader);
    out.open(e.save());
    expect(Math.round(out.getTextBlocks(0)[0].lines[0].x)).toBe(20); // 60 - 40
    e.undo();
    expect(e.pageInfo(0).width).toBe(595);
  });
  it("çok küçük alan reddedilir ve belge değişmez", async () => {
    const e = open(PAGE);
    await expect(e.cropPages([0], [10, 10, 15, 15])).rejects.toThrow(/küçük/);
    expect(e.canUndo()).toBe(false);
  });
});

describe("bağlantı", () => {
  it("web ve sayfa bağlantısı kaydedilir, silinir; geçersiz adres reddedilir", async () => {
    const e = open(PAGE, PAGE);
    await e.addLink(0, [60, 90, 200, 104], "www.ornek.test");
    await e.addLink(0, [60, 130, 200, 144], "2");
    const out = new PdfEngine(loader);
    out.open(e.save());
    expect(out.getLinks(0).map((l) => [l.uri.startsWith("http") ? l.uri : "#", l.page])).toEqual([["https://www.ornek.test", null], ["#", 1]]);
    await e.deleteLink(0, 0);
    expect(e.getLinks(0)).toHaveLength(1);
    for (const bad of ["javascript:alert(1)", "file:///etc/passwd", "3", "0", "merhaba"]) await expect(e.addLink(0, [1, 1, 50, 50], bad)).rejects.toThrow();
  });
});

describe("yazı seçme", () => {
  it("sürüklenen aralığın yazısını ve alanlarını verir", () => {
    const e = open(PAGE);
    const r = e.selectText(0, [60, 96], [300, 137]);
    expect(r.text).toContain("GIZLI-NUMARA 4815162342");
    expect(r.rects.length).toBeGreaterThanOrEqual(1);
    expect(e.selectText(0, [400, 500], [420, 500]).rects).toHaveLength(0);
  });
});

describe("hizalama, bölme, akış", () => {
  it("iki kutu aynı sol kenara taşınır, tek geri al adımıdır, üst üste binen eski yerde bozulmaz", async () => {
    const e = open(line("Birinci", 60, 100) + line("Ikinci", 200, 160));
    const [a, b] = e.getTextBlocks(0);
    await e.moveBlocks(0, [{ block: a, dx: 0, dy: 60 }, { block: b, dx: -140, dy: 0 }]);
    const out = e.getTextBlocks(0);
    const words = out.flatMap((x) => x.lines.map((l) => l.text.trim()));
    expect(words.join(" ")).toContain("Birinci");
    expect(words.join(" ")).toContain("Ikinci");
    e.undo();
    expect(e.canUndo()).toBe(false);
  });

  it("kutu ikiye bölünür", async () => {
    const e = open(line("Bu cumle ikiye ayrilacak bir cumledir", 60, 100));
    const [b] = e.getTextBlocks(0);
    await e.splitBlock(0, b, "Bu cumle ikiye", "ayrilacak bir cumledir", e.styleOfBlock(b));
    const out = e.getTextBlocks(0);
    expect(out.map((x) => x.lines.map((l) => l.text.trim()).join(" "))).toEqual(["Bu cumle ikiye", "ayrilacak bir cumledir"]);
    e.undo();
    expect(e.getTextBlocks(0)).toHaveLength(1);
  });

  it("taşan yazı başka sayfadaki kutuya akar; sözcük kaybolmaz", async () => {
    const e = open(line("Kisa bir satir", 60, 100), line("devami burada", 60, 100));
    const [a] = e.getTextBlocks(0), [b] = e.getTextBlocks(1);
    const long = "Kisa bir satir ama artik cok daha uzun bir cumle oldugu icin buraya sigmayacak";
    await e.flowText(0, a, long, e.styleOfBlock(a), { x: 60, width: 150 }, 1, b);
    const all = (e.pageText(0) + " " + e.pageText(1)).replace(/\s+/g, " ").trim();
    expect(all).toBe(`${long} devami burada`);
    expect(e.pageText(0).trim().split("\n")).toHaveLength(1);
    e.undo();
    expect(e.pageText(0)).toContain("Kisa bir satir");
    expect(e.canUndo()).toBe(false);
  });

  it("taşan yazı yoksa hiçbir şey değişmez", async () => {
    const e = open(line("Kisa", 60, 100) + line("Diger", 60, 300));
    const [a, b] = e.getTextBlocks(0);
    await expect(e.flowText(0, a, "Kisa", e.styleOfBlock(a), { x: 60, width: 200 }, 0, b)).rejects.toThrow(/taşan/);
    expect(e.canUndo()).toBe(false);
  });
});

describe("Word / Excel", () => {
  const table = line("Ad", 60, 100) + line("Numara", 250, 100) + line("Ayse", 60, 120) + line("00123", 250, 120) + line("Son <satir> & bitti", 60, 200);
  it("geçerli paketler üretir; hücreler satır/sütununda ve metin olarak kalır", () => {
    const e = open(table, line("Ikinci sayfa", 60, 100));
    const x = new TextDecoder().decode(e.exportXlsx());
    expect(x).toContain('<c r="A1" t="inlineStr"><is><t xml:space="preserve">Ad</t>');
    expect(x).toContain('<c r="B2" t="inlineStr"><is><t xml:space="preserve">00123</t>');
    expect(x).toContain('name="Sayfa 2"');
    const d = new TextDecoder().decode(e.exportDocx());
    expect(d).toContain("Son &lt;satir&gt; &amp; bitti");
    expect(d).toContain("<w:tab/>");
    expect(d).toContain('<w:br w:type="page"/>');
  });
});

describe("karşılaştırma", () => {
  it("fark algoritması", () => {
    const s = (x: string) => x.split(" ");
    expect(diffWords(s("a b c"), s("a b c"))).toEqual([]);
    expect(diffWords(s("a b c d"), s("a x c d e"))).toEqual([{ a0: 1, a1: 2, b0: 1, b1: 2 }, { a0: 4, a1: 4, b0: 4, b1: 5 }]);
    expect(diffWords([], s("a"))).toEqual([{ a0: 0, a1: 0, b0: 0, b1: 1 }]);
  });
  it("değişen sözcüğü, eklenen sayfayı ve yalnız görünüm farkını bulur", () => {
    const e = open(PAGE, line("son sayfa", 60, 100));
    const r = e.compareWith(make(PAGE.replace("4815162342", "999"), line("araya giren", 60, 100), line("son sayfa", 60, 100)));
    expect(r.changes.map((c) => [c.removed, c.added])).toEqual([["4815162342", "999"], ["", "araya giren"]]);
    expect(r.changes[0].rectsA).toHaveLength(1);
    expect(e.comparePage(0, 0).a.length).toBeGreaterThan(100);
    const v = e.compareWith(make(PAGE + "0 0 0 rg 300 300 80 80 re f\n", line("son sayfa", 60, 100)));
    expect(v.changes).toEqual([expect.objectContaining({ visual: true, pageA: 0 })]);
    expect(() => e.compareWith(new TextEncoder().encode("pdf degil"))).toThrow(/geçerli/);
    expect(e.canUndo()).toBe(false);
  });
});

describe("parça birleştirme", () => {
  it("parçanın başındaki boşluk (kutusunda kalan) kaybolmaz", () => {
    const part = (text: string, x0: number, x1: number, x = x0): TextLine => ({ text, x, y: 10, size: 10, fontName: "F", bold: false, italic: false, color: [0, 0, 0], bbox: [x0, 2, x1, 12] });
    expect(mergeFragments([part("2027", 0, 22.2), part("Üretim", 22.2, 55, 25)])[0].text).toBe("2027 Üretim");
    expect(mergeFragments([part("Üre", 0, 18), part("tim", 18, 30)])[0].text).toBe("Üretim");
  });
});

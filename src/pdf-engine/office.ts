/** Bağımlılıksız, en küçük Word (.docx) ve Excel (.xlsx) yazıcısı: sıkıştırmasız ZIP + XML. */
import type { OfficePage } from "./text-model";

const enc = new TextEncoder();
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (d: Uint8Array) => {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

export function zip(files: [string, string][]): Uint8Array {
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let at = 0;
  const head = (sig: number, len: number, fill: (v: DataView) => void, name: Uint8Array) => {
    const out = new Uint8Array(len + name.length);
    const v = new DataView(out.buffer);
    v.setUint32(0, sig, true);
    fill(v);
    out.set(name, len);
    return out;
  };
  for (const [path, text] of files) {
    const name = enc.encode(path), data = enc.encode(text), crc = crc32(data);
    // 0x0800: ad UTF-8; 0x21: 1980-01-01 tarihi
    const common = (v: DataView, o: number) => {
      v.setUint16(o, 20, true);
      v.setUint16(o + 2, 0x0800, true);
      v.setUint16(o + 8, 0x21, true);
      v.setUint32(o + 10, crc, true);
      v.setUint32(o + 14, data.length, true);
      v.setUint32(o + 18, data.length, true);
      v.setUint16(o + 22, name.length, true);
    };
    const local = head(0x04034b50, 30, (v) => common(v, 4), name);
    central.push(head(0x02014b50, 46, (v) => { v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, at, true); }, name));
    parts.push(local, data);
    at += local.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = head(0x06054b50, 22, (v) => { v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); }, new Uint8Array());
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}

// XML 1.0'da yasak denetim karakterleri atılır.
const x = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const types = (parts: [string, string][]) =>
  `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${parts.map(([p, t]) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join("")}</Types>`;
const rels = (items: [string, string][]) =>
  `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join("")}</Relationships>`;

export function docx(pages: OfficePage[]): Uint8Array {
  const body = pages.map((p, i) => {
    const paras = p.paragraphs.map((q) => {
      const size = Math.max(2, Math.round(q.size * 2));
      const runs = q.text.split("\t").map((t, k) => `${k ? "<w:tab/>" : ""}<w:t xml:space="preserve">${x(t)}</w:t>`).join("");
      return `<w:p><w:r><w:rPr>${q.bold ? "<w:b/>" : ""}<w:sz w:val="${size}"/></w:rPr>${runs}</w:r></w:p>`;
    }).join("");
    return (i ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : "") + paras;
  }).join("");
  return zip([
    ["[Content_Types].xml", types([["/word/document.xml", "wordprocessingml.document.main"]])],
    ["_rels/.rels", rels([["officeDocument", "word/document.xml"]])],
    ["word/document.xml", `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`],
  ]);
}

const column = (i: number): string => (i < 26 ? "" : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

/** Her PDF sayfası bir çalışma sayfası. Bütün değerler METİN yazılır: kimlik no, baştaki sıfır ve virgüllü sayılar bozulmaz. */
export function xlsx(pages: OfficePage[]): Uint8Array {
  const sheets = pages.map((p) => {
    const rows = p.rows.map((r, i) => `<row r="${i + 1}">${r.map((c, k) => (c ? `<c r="${column(k)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${x(c)}</t></is></c>` : "")).join("")}</row>`).join("");
    const cols = Math.max(0, ...p.rows.map((r) => r.length));
    const widths = Array.from({ length: cols }, (_, k) => `<col min="${k + 1}" max="${k + 1}" width="${Math.min(60, Math.max(8, ...p.rows.map((r) => (r[k]?.length ?? 0) + 2)))}" customWidth="1"/>`).join("");
    return `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols ? `<cols>${widths}</cols>` : ""}<sheetData>${rows}</sheetData></worksheet>`;
  });
  return zip([
    ["[Content_Types].xml", types([["/xl/workbook.xml", "spreadsheetml.sheet.main"], ...sheets.map((_, i): [string, string] => [`/xl/worksheets/sheet${i + 1}.xml`, "spreadsheetml.worksheet"])])],
    ["_rels/.rels", rels([["officeDocument", "xl/workbook.xml"]])],
    ["xl/workbook.xml", `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${sheets.map((_, i) => `<sheet name="Sayfa ${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", rels(sheets.map((_, i): [string, string] => ["worksheet", `worksheets/sheet${i + 1}.xml`]))],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, s]),
  ]);
}

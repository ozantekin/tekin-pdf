import { engine } from "../../engine-instance";
import { loadFile } from "../../file-ops";
import { getFs } from "../../platform/fs";
import { useStore } from "../../store";
import type { BlockMove, TextBlock } from "../../pdf-engine/text-model";
import { commitEdit, refreshHistory } from "../edit-text/actions";

const set = useStore.getState().set;
const fail = (e: unknown) => {
  console.error(e);
  const msg = e instanceof Error && /izin vermiyor|görsel|resim/i.test(e.message) ? e.message : "İşlem yapılamadı. Belgeniz değişmedi.";
  set({ notice: { kind: "error", text: msg } });
};

/** Geçerli sayfanın yazısını panoya kopyalar. */
export async function copyPageText(): Promise<void> {
  const { fileName, currentPage } = useStore.getState();
  if (!fileName) return;
  await commitEdit();
  const text = engine.copyPageText(currentPage);
  try {
    // WebKit, pano yazımını tıklama anında ister: metin söz (promise) olarak verilir.
    if (typeof ClipboardItem !== "undefined") await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((s) => new Blob([s], { type: "text/plain" })) })]);
    else await navigator.clipboard.writeText(await text);
    set({ notice: { kind: "info", text: (await text) ? `Sayfa ${currentPage + 1} yazısı kopyalandı. İstediğiniz yere yapıştırabilirsiniz.` : "Bu sayfada kopyalanacak yazı yok." } });
  } catch (e) {
    await text.then(() => set({ notice: { kind: "error", text: "Yazı panoya kopyalanamadı." } })).catch(fail);
    console.warn(e);
  }
}

/** Geçerli sayfayı PNG resim olarak kaydeder. */
export async function savePageAsImage(): Promise<void> {
  const { fileName, currentPage } = useStore.getState();
  if (!fileName) return;
  await commitEdit();
  try {
    const png = await engine.pageImage(currentPage);
    const name = `${fileName.replace(/\.pdf$/i, "")}-sayfa-${currentPage + 1}.png`;
    if (await (await getFs()).saveAsDialog(name, png)) set({ notice: { kind: "info", text: "Sayfa resim olarak kaydedildi." } });
  } catch (e) {
    fail(e);
  }
}

/** Seçilen resimlerden yeni bir PDF açar (kaydedilene kadar "kaydedilmemiş" sayılır). */
export async function newFromImages(): Promise<void> {
  const files = await (await getFs()).openImagesDialog();
  if (!files.length) return;
  try {
    const data = await engine.imagesToPdf(files.map((f) => f.data));
    const name = `${files[0].name.replace(/\.(png|jpe?g)$/i, "")}.pdf`;
    await loadFile({ name, data });
    if (useStore.getState().fileName !== name) return;
    await engine.markDirty();
    await refreshHistory();
  } catch (e) {
    fail(e);
  }
}

/** Belgedeki bütün eşleşmeleri değiştirir. */
export async function replaceEverywhere(query: string, replacement: string): Promise<void> {
  await commitEdit();
  try {
    const { count, skipped } = await engine.replaceAll(query, replacement);
    const extra = skipped ? ` ${skipped} eşleşme kilitli yazıda olduğu için değiştirilmedi.` : "";
    if (count) set({ version: useStore.getState().version + 1, hits: [] });
    set({ notice: { kind: count ? "info" : "warn", text: (count ? `${count} yer değiştirildi. Beğenmezseniz Geri Al'a basın.` : "Değiştirilecek eşleşme bulunamadı.") + extra } });
    await refreshHistory();
  } catch (e) {
    fail(e);
    set({ version: useStore.getState().version + 1 });
    await refreshHistory();
  }
}

/** Belgeyi değiştiren ortak akış: motor işlemi, yeniden çizim, geri al durumu, anlaşılır hata. */
async function change(op: () => Promise<unknown>, done?: string): Promise<boolean> {
  try {
    await op();
    set({ version: useStore.getState().version + 1, hits: [], textSel: null, notice: done ? { kind: "info", text: done } : null });
    await refreshHistory();
    return true;
  } catch (e) {
    console.warn(e);
    const known = e instanceof Error && e.name.startsWith("EngineError");
    set({ notice: { kind: "error", text: known ? (e as Error).message : "İşlem yapılamadı. Belgeniz değişmedi." }, version: useStore.getState().version + 1 });
    await refreshHistory();
    return false;
  }
}

/** Seçilen alanı karartır, beyazla kapatır ya da sayfayı o alana kırpar. */
export async function applyRegion(allPages: boolean): Promise<void> {
  const { region, regionTool, sizes } = useStore.getState();
  if (!region || regionTool === "link") return;
  const { page, rect } = region;
  if (regionTool !== "crop") {
    if (await change(() => engine.redact(page, rect, regionTool), "Alan kapatıldı ve altındaki içerik silindi. Beğenmezseniz Geri Al'a basın.")) set({ region: null });
    return;
  }
  const pages = allPages ? sizes.map((_, i) => i) : [page];
  const ok = await change(async () => set({ sizes: (await engine.cropPages(pages, rect)).sizes }), `${pages.length} sayfa kırpıldı. Beğenmezseniz Geri Al'a basın.`);
  if (ok) set({ region: null });
}

export async function addLink(target: string): Promise<void> {
  const { region } = useStore.getState();
  if (!region) return;
  if (await change(() => engine.addLink(region.page, region.rect, target), "Bağlantı eklendi.")) set({ region: null });
}

export async function removeLink(page: number, index: number): Promise<void> {
  await change(() => engine.deleteLink(page, index), "Bağlantı silindi.");
}

export type AlignKind = "left" | "right" | "top" | "bottom" | "spreadY" | "spreadX";

/** Seçili kutuların nereye kayacağını hesaplar. */
export function alignMoves(blocks: TextBlock[], kind: AlignKind): BlockMove[] {
  const edge = (k: number, pick: (...n: number[]) => number) => pick(...blocks.map((b) => b.bbox[k]));
  if (kind === "spreadX" || kind === "spreadY") {
    const a = kind === "spreadX" ? 0 : 1;
    const order = [...blocks].sort((p, q) => p.bbox[a] - q.bbox[a]);
    const size = (b: TextBlock) => b.bbox[a + 2] - b.bbox[a];
    const span = order[order.length - 1].bbox[a + 2] - order[0].bbox[a];
    const gap = (span - order.reduce((n, b) => n + size(b), 0)) / (order.length - 1);
    let at = order[0].bbox[a];
    return order.map((block) => {
      const d = at - block.bbox[a];
      at += size(block) + gap;
      return { block, dx: a ? 0 : d, dy: a ? d : 0 };
    });
  }
  const to = kind === "left" ? edge(0, Math.min) : kind === "right" ? edge(2, Math.max) : kind === "top" ? edge(1, Math.min) : edge(3, Math.max);
  const k = { left: 0, top: 1, right: 2, bottom: 3 }[kind];
  return blocks.map((block) => ({ block, dx: k % 2 ? 0 : to - block.bbox[k], dy: k % 2 ? to - block.bbox[k] : 0 }));
}

export async function alignSelection(kind: AlignKind): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "text" || !sel.more?.length) return;
  const moves = alignMoves([sel.block, ...sel.more], kind);
  if (await change(() => engine.moveBlocks(sel.page, moves))) set({ selection: null });
}

/** Açık kutuyu imlecin olduğu yerden ikiye böler. */
export async function splitAtCursor(): Promise<void> {
  const ed = useStore.getState().editing;
  if (!ed?.block) return;
  const at = document.querySelector<HTMLTextAreaElement>("textarea.editor")?.selectionStart ?? 0;
  const first = ed.text.slice(0, at).trim(), second = ed.text.slice(at).trim();
  if (!first || !second) return void set({ notice: { kind: "warn", text: "Önce kutunun içinde, bölmek istediğiniz yere tıklayın." } });
  set({ editing: null, styleTouched: false });
  await change(() => engine.splitBlock(ed.page, ed.block!, first, second, ed.style, ed.box), "Kutu ikiye bölündü.");
}

/** Taşan yazıyı aktarma: önce hedef kutu beklenir. */
export function startFlow(): void {
  const ed = useStore.getState().editing;
  if (!ed?.block) return;
  set({ flow: ed, editing: null, styleTouched: false, notice: { kind: "info", text: "Şimdi taşan yazının devam edeceği kutuya tıklayın. Başka sayfada da olabilir." } });
}

export async function flowInto(page: number, block: TextBlock): Promise<void> {
  const ed = useStore.getState().flow;
  if (!ed?.block) return;
  set({ flow: null });
  await change(() => engine.flowText(ed.page, ed.block!, ed.text, ed.style, ed.box, page, block), "Taşan yazı seçtiğiniz kutuya aktarıldı.");
}

export async function exportOffice(kind: "docx" | "xlsx"): Promise<void> {
  const { fileName } = useStore.getState();
  if (!fileName) return;
  await commitEdit();
  try {
    const data = await (kind === "docx" ? engine.exportDocx() : engine.exportXlsx());
    const name = `${fileName.replace(/\.pdf$/i, "")}.${kind}`;
    if (await (await getFs()).saveAsDialog(name, data)) set({ notice: { kind: "info", text: `${kind === "docx" ? "Word" : "Excel"} dosyası kaydedildi. Görünüm PDF'teki gibi olmayabilir; kontrol edin.` } });
  } catch (e) {
    fail(e);
  }
}

export async function compareWithFile(): Promise<void> {
  if (!useStore.getState().fileName) return;
  await commitEdit();
  const file = await (await getFs()).openDialog();
  if (!file) return;
  try {
    set({ compare: { ...(await engine.compareWith(file.data)), otherName: file.name }, notice: null });
  } catch (e) {
    console.warn(e);
    set({ notice: { kind: "error", text: e instanceof Error && e.name.startsWith("EngineError") ? e.message : "Karşılaştırılamadı." } });
  }
}

/** Fareyle seçilen yazıyı kopyalar. */
export async function copySelection(): Promise<void> {
  const sel = useStore.getState().textSel;
  if (!sel) return;
  try {
    await navigator.clipboard.writeText(sel.text);
    set({ notice: { kind: "info", text: "Seçili yazı kopyalandı." } });
  } catch {
    set({ notice: { kind: "error", text: "Yazı panoya kopyalanamadı." } });
  }
}

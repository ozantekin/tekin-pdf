import { engine } from "../../engine-instance";
import { t } from "../../i18n";
import { fontLabel } from "../../pdf-engine/font-matcher";
import type { TextBlock, TextStyle } from "../../pdf-engine/text-model";
import { useStore, type EditingState } from "../../store";
import { FAMILY, measure } from "./TextEditor";
import { blockBelow, combineBlocks, softText } from "../../pdf-engine/layout";

const set = useStore.getState().set;

export async function refreshHistory(): Promise<void> {
  const [canUndo, canRedo, dirty] = await Promise.all([engine.canUndo(), engine.canRedo(), engine.isDirty()]);
  set({ canUndo, canRedo, dirty });
}

export async function startEdit(page: number, block: TextBlock | null, at?: { x: number; y: number }): Promise<void> {
  if (useStore.getState().editing) await commitEdit();
  if (block?.locked) {
    set({ notice: { kind: "warn", text: block.locked }, selection: null });
    return;
  }
  if (block) {
    const info = await engine.styleOfBlock(block);
    const { substituted: _s, ...style } = info;
    const { text, soft } = softText(block);
    const box = soft ? { x: block.bbox[0], width: block.bbox[2] - block.bbox[0] + style.size * 0.5 } : undefined;
    set({
      styleTouched: false,
      selection: null,
      editing: { page, block, text, initial: text, box, style, originalFont: block.lines[0].fontName.replace(/^[A-Z]{6}\+/, "") },
      notice: null,
    });
  } else {
    const style: TextStyle = { fontKey: "sans", size: 12, color: [0, 0, 0], bold: false, italic: false, align: "left", lineHeight: 1.2 };
    set({ editing: { page, block: null, at, text: "", style }, notice: null });
  }
}

/** Yeni yazı eskisinden genişleyip sağdaki yazıya ya da sayfa kenarına taşıyor mu? (yalnızca sola hizalı) */
async function runsIntoNeighbor(ed: EditingState): Promise<boolean> {
  const { block, style, text, page } = ed;
  if (!block || style.align !== "left") return false;
  const [x0, y0, x1, y1] = block.bbox;
  const font = `${style.italic ? "italic " : ""}${style.bold ? 700 : 400} ${style.size}px ${FAMILY[style.fontKey]}`;
  const right = x0 + Math.max(0, ...text.split("\n").map((l) => measure(l, font)));
  if (right <= x1 + 2) return false;
  const others = await engine.getTextBlocks(page);
  const limit = Math.min(
    useStore.getState().sizes[page].width,
    ...others.filter((o) => o.id !== block.id && o.bbox[0] >= x1 - 1 && o.bbox[1] < y1 - 1 && o.bbox[3] > y0 + 1).map((o) => o.bbox[0]),
  );
  return right > limit;
}

/** Shift ile seçilen kutuları tek kutuda düzenlemeye açar. */
export async function editTogether(): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "text" || !sel.more?.length) return;
  await startEdit(sel.page, combineBlocks([sel.block, ...sel.more]));
}

/** Açık kutuya hemen altındaki yazıyı ekler (ikisi tek paragraf olur). */
export async function joinBelow(): Promise<void> {
  const ed = useStore.getState().editing;
  if (!ed?.block) return;
  const next = blockBelow(await engine.getTextBlocks(ed.page), ed.block);
  const now = useStore.getState().editing;
  if (!now?.block) return;
  if (!next) return void set({ notice: { kind: "info", text: t("nothingBelow") } });
  const block = combineBlocks([now.block, next]);
  const text = `${now.text.replace(/\s+$/, "")} ${softText(next).text}`;
  const size = now.style.size;
  const left = now.box?.x ?? block.bbox[0];
  const width = Math.max(now.box?.width ?? 0, block.bbox[2] - left + size * 0.5);
  const step = next.lines[0].y - now.block.lines[now.block.lines.length - 1].y;
  const lineHeight = now.block.lines.length > 1 ? now.style.lineHeight : Math.min(2.5, Math.max(0.9, Math.round((step / size) * 100) / 100));
  set({ editing: { ...now, block, text, box: { x: left, width }, resized: true, style: { ...now.style, lineHeight } }, notice: null });
  document.querySelector<HTMLTextAreaElement>("textarea.editor")?.focus();
}

/** Kenar sürüklenince kutunun yeni yeri ve genişliği; ilk sürüklemede paragraf satırları serbest bırakılır. */
export function resizeBox(box: { x: number; width: number }): void {
  const ed = useStore.getState().editing;
  if (!ed) return;
  const text = !ed.resized && ed.block && ed.text === ed.initial ? softText(ed.block).text : ed.text;
  set({ editing: { ...ed, text, box, resized: true } });
}

/** Tıklanan yerde düzenlenebilir yazı yoksa nedenini sade bir cümleyle söyler. */
export async function explainAt(page: number, x: number, y: number): Promise<void> {
  const why = await engine.whyNotEditable(page, x, y);
  if (!why || useStore.getState().editing) return;
  const action = why === "form" ? "form" : why === "scan" ? "ocr" : why === "annot" ? "markup" : undefined;
  set({ notice: { kind: "info", text: t(`why_${why}`), action } });
}

export function cancelEdit(): void {
  set({ editing: null });
}

export async function commitEdit(): Promise<void> {
  const ed = useStore.getState().editing;
  if (!ed) return;
  set({ editing: null, styleTouched: false });
  try {
    if (ed.block) {
      const unchanged = ed.text === ed.initial && !ed.resized && !ed.move && !useStore.getState().styleTouched;
      if (unchanged) return;
      const hits = !ed.box && !ed.move && (await runsIntoNeighbor(ed));
      // Aşağı doğru büyüyen yazının altında başka yazı var mı? (yazmadan önce bakılır)
      const below = blockBelow(await engine.getTextBlocks(ed.page), ed.block);
      const r = await engine.editBlock(ed.page, ed.block, ed.text, ed.style, ed.move, ed.box);
      if (r.overflow && (!ed.box || (below && r.bottom > below.bbox[1] + 1))) set({ notice: { kind: "warn", text: t("overflow") } });
      else if (r.fontFallback) set({ notice: { kind: "info", text: t("fontChanged", { from: ed.originalFont ?? "", to: fontLabel(ed.style.fontKey) }) } });
      if (hits && !r.overflow) set({ notice: { kind: "warn", text: t("tooLong") } });
    } else if (ed.text.trim() && ed.at) {
      const w = ed.box?.width ?? Math.min(320, useStore.getState().sizes[ed.page].width - ed.at.x - 24);
      const r = await engine.addTextBox(ed.page, (ed.box?.x ?? ed.at.x) + (ed.move?.dx ?? 0), ed.at.y + (ed.move?.dy ?? 0) + ed.style.size, w, ed.text, ed.style);
      if (r.overflow && !ed.box) set({ notice: { kind: "warn", text: t("overflow") } });
    } else return;
    set({ version: useStore.getState().version + 1 });
    await refreshHistory();
  } catch (e) {
    console.error(e);
    set({ notice: { kind: "error", text: t("errGeneric") } });
  }
}

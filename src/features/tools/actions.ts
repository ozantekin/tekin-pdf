import { engine } from "../../engine-instance";
import { loadFile } from "../../file-ops";
import { getFs } from "../../platform/fs";
import { useStore } from "../../store";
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

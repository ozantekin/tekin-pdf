import { shortcutLabel } from "../../shortcuts";
import { FormPanel } from "../form/FormPanel";
import { t } from "../../i18n";
import { useStore } from "../../store";
import type { Align, FontKey, TextStyle } from "../../pdf-engine/text-model";
import { cancelEdit, commitEdit, editTogether, joinBelow } from "./actions";
import { setMode } from "../../commands";
import { alignSelection, compareWithFile, copyPageText, copySelection, exportOffice, newFromImages, savePageAsImage, splitAtCursor, startFlow, type AlignKind } from "../tools/actions";
import { RegionPanel } from "../region/Region";
import { DrawPanel } from "../draw/DrawPanel";
import { MarkupPanel } from "../annotate/MarkupPanel";
import { ImagePanel } from "../edit-image/ImagePanel";

const hex = (c: number[]) => "#" + c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
const unhex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

export function FormatPanel() {
  const { editing, notice, set, selection, mode, fileName, textSel, flow } = useStore();
  const up = (p: Partial<TextStyle>) => {
    if (!editing) return;
    // Font/kalın/italik elle değişirse orijinal font artık kullanılmaz.
    const fontChange = "fontKey" in p || "bold" in p || "italic" in p;
    set({ editing: { ...editing, style: { ...editing.style, ...p, originalFont: fontChange ? undefined : editing.style.originalFont } }, styleTouched: true });
  };
  return (
    <aside className="panel">
      {mode === "region" ? <RegionPanel /> : mode === "draw" ? <DrawPanel /> : mode === "note" ? <><h3>Not</h3><p className="hint">Sayfada bir yere tıklayıp notunuzu yazın. Not simgesine tıklayarak düzenler veya silersiniz. {shortcutLabel("commit")} ile kaydedin.</p></> : mode === "form" ? <FormPanel /> : mode === "markup" ? <MarkupPanel /> : selection?.kind === "image" ? <ImagePanel /> : <h3>{t("format.title")}</h3>}
      {mode === "region" || mode === "draw" || mode === "note" || mode === "form" || mode === "markup" || selection?.kind === "image" ? null : !fileName ? null : !editing ? (
        <>
          {selection?.kind === "text" && !!selection.more?.length && (
            <button className="primary" data-testid="edit-together" onClick={() => void editTogether()}>Seçili {selection.more.length + 1} yazıyı birlikte düzenle</button>
          )}
          {selection?.kind === "text" && !!selection.more?.length && (
            <div className="aligns">
              {([["left", "Sola hizala"], ["right", "Sağa hizala"], ["top", "Üste hizala"], ["bottom", "Alta hizala"], ["spreadX", "Yatay eşit aralık"], ["spreadY", "Dikey eşit aralık"]] as [AlignKind, string][]).map(([k, label]) => (
                <button key={k} data-testid={`align-${k}`} disabled={k.startsWith("spread") && selection.more!.length < 2} onClick={() => void alignSelection(k)}>{label}</button>
              ))}
            </div>
          )}
          {flow && <button data-testid="flow-cancel" onClick={() => set({ flow: null, notice: null })}>Aktarmaktan vazgeç</button>}
          <p className="hint">{mode === "view" ? "Bir yazıyı değiştirmek için üzerine çift tıklayın. Kopyalamak için fareyle sürükleyerek seçin." : t("format.hint", { commit: shortcutLabel("commit") })}</p>
          {mode === "view" && (
            <div className="row" style={{ flexDirection: "column" }}>
              {textSel && <button className="primary" data-testid="copy-selection" onClick={() => void copySelection()}>Seçili yazıyı kopyala</button>}
              <button data-testid="copy-text" onClick={() => void copyPageText()}>Sayfanın yazısını kopyala</button>
              <button data-testid="page-image" onClick={() => void savePageAsImage()}>Sayfayı resim olarak kaydet</button>
              <button data-testid="export-docx" onClick={() => void exportOffice("docx")}>Word olarak kaydet</button>
              <button data-testid="export-xlsx" onClick={() => void exportOffice("xlsx")}>Excel olarak kaydet</button>
              <button data-testid="compare" onClick={() => void compareWithFile()}>Başka bir PDF ile karşılaştır</button>
              <button onClick={() => void newFromImages()}>Resimlerden PDF yap</button>
            </div>
          )}
        </>
      ) : (
        <>
          <label>{t("format.font")}
            <select
              data-testid="font-select"
              value={editing.style.originalFont ? "orig" : editing.style.fontKey}
              onChange={(e) => {
                if (e.target.value !== "orig") return up({ fontKey: e.target.value as FontKey });
                set({ editing: { ...editing, style: { ...editing.style, originalFont: editing.block!.lines[0].fontName } }, styleTouched: true });
              }}
            >
              {editing.block && <option value="orig">Belgenin yazı tipi ({editing.originalFont})</option>}
              <option value="sans">Liberation Sans</option>
              <option value="serif">Liberation Serif</option>
              <option value="mono">Liberation Mono</option>
              <option value="carlito">Carlito (Calibri uyumlu)</option>
              <option value="caladea">Caladea (Cambria uyumlu)</option>
            </select>
          </label>
          <label>{t("format.size")}
            <input type="number" min={4} max={200} step={0.5} value={editing.style.size} onChange={(e) => up({ size: +e.target.value || 12 })} />
          </label>
          <label>{t("format.color")}
            <input type="color" value={hex(editing.style.color)} onChange={(e) => up({ color: unhex(e.target.value) })} />
          </label>
          <div className="row">
            <button className={editing.style.bold ? "on" : ""} onClick={() => up({ bold: !editing.style.bold })}><b>K</b></button>
            <button className={editing.style.italic ? "on" : ""} onClick={() => up({ italic: !editing.style.italic })}><i>İ</i></button>
            <button className={editing.style.underline ? "on" : ""} onClick={() => up({ underline: !editing.style.underline })}><u>A</u></button>
          </div>
          <label>{t("format.align")}
            <select value={editing.style.align} onChange={(e) => up({ align: e.target.value as Align })}>
              <option value="left">Sol</option><option value="center">Orta</option><option value="right">Sağ</option><option value="justify">İki yana</option>
            </select>
          </label>
          <label>{t("format.lineHeight")}
            <input type="number" min={0.8} max={3} step={0.1} value={editing.style.lineHeight} onChange={(e) => up({ lineHeight: +e.target.value || 1.2 })} />
          </label>
          <p className="hint">Yazı alanını genişletmek ya da daraltmak için kutunun kenarındaki tutamaçları sürükleyin.</p>
          {editing.block && <button data-testid="join-below" style={{ marginBottom: 8 }} onClick={() => void joinBelow()}>Alttaki satırı da ekle</button>}
          {editing.block && (
            <div className="row" style={{ flexDirection: "column", marginBottom: 8 }}>
              <button data-testid="split" onClick={() => void splitAtCursor()}>Kutuyu imleçten böl</button>
              <button data-testid="flow" onClick={startFlow}>Taşan yazıyı başka kutuya aktar</button>
            </div>
          )}
          <button className="primary" onClick={() => void commitEdit()}>Uygula ({shortcutLabel("commit")})</button>
          <div className="row" style={{ marginTop: 8 }}>
            <button onClick={cancelEdit}>Vazgeç (Esc)</button>
            {editing.block && <button data-testid="delete-text" onClick={() => { set({ editing: { ...editing, text: "" }, styleTouched: true }); void commitEdit(); }}>Bu yazıyı sil</button>}
          </div>
        </>
      )}
      {notice && <p className={"notice " + notice.kind}>{notice.text}</p>}
      {notice?.action && (
        <button data-testid="notice-action" onClick={() => { if (notice.action === "ocr") set({ ocrDialog: true, notice: null }); else void setMode(notice.action === "form" ? "form" : "markup"); }}>
          {notice.action === "form" ? "Formu Doldur'a geç" : notice.action === "ocr" ? "Metni tanı (OCR)" : "İşaretle'ye geç"}
        </button>
      )}
    </aside>
  );
}

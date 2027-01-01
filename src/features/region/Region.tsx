/** Sayfa araçları: alanı sürükleyerek seç, sonra karart / beyazla kapat / kırp / bağlantı ekle. */
import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import type { LinkObj, Rect } from "../../pdf-engine/text-model";
import { useStore, type RegionTool } from "../../store";
import { addLink, applyRegion, removeLink } from "../tools/actions";

export function RegionLayer({ page }: { page: number }) {
  const { zoom, version, region, regionTool, set } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Rect | null>(null);
  const [links, setLinks] = useState<LinkObj[]>([]);

  useEffect(() => {
    let dead = false;
    void engine.getLinks(page).then((l) => !dead && setLinks(l));
    return () => { dead = true; };
  }, [page, version]);

  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    const box = ref.current!.getBoundingClientRect();
    const pt = (ev: { clientX: number; clientY: number }) => [
      Math.max(0, Math.min(box.width, ev.clientX - box.left)) / zoom,
      Math.max(0, Math.min(box.height, ev.clientY - box.top)) / zoom,
    ];
    const [x0, y0] = pt(e);
    let cur: Rect = [x0, y0, x0, y0];
    set({ region: null, notice: null });
    const move = (ev: PointerEvent) => {
      const [x, y] = pt(ev);
      cur = [Math.min(x0, x), Math.min(y0, y), Math.max(x0, x), Math.max(y0, y)];
      setDrag(cur);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setDrag(null);
      if (cur[2] - cur[0] > 3 && cur[3] - cur[1] > 3) set({ region: { page, rect: cur } });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const shown = drag ?? (region?.page === page ? region.rect : null);
  const style = (r: Rect) => ({ left: r[0] * zoom, top: r[1] * zoom, width: (r[2] - r[0]) * zoom, height: (r[3] - r[1]) * zoom });
  return (
    <div ref={ref} className="mlayer" data-testid="rlayer" style={{ cursor: "crosshair" }} onPointerDown={down}>
      {regionTool === "link" && links.map((l) => <div key={l.index} className="linkbox" data-testid="linkbox" style={style(l.rect)} title={l.page !== null ? `Sayfa ${l.page + 1}` : l.uri} />)}
      {shown && <div className={"region " + regionTool} data-testid="region" style={style(shown)} />}
    </div>
  );
}

const TOOLS: [RegionTool, string, string][] = [
  ["black", "Karart", "Alanın altındaki yazı ve resim dosyadan tamamen silinir, üstü siyah olur. Gizlenecek bilgiler için bunu kullanın."],
  ["white", "Beyazla kapat", "Alanın altındaki yazı ve resim dosyadan silinir, üstü beyaz olur."],
  ["crop", "Sayfayı kırp", "Kalacak alanı seçin. Dışarıda kalan kısım yalnızca gizlenir, dosyadan silinmez."],
  ["link", "Bağlantı", "Tıklanınca bir web adresine ya da sayfaya götürecek alanı seçin."],
];

export function RegionPanel() {
  const { region, regionTool, currentPage, version, set } = useStore();
  const [target, setTarget] = useState("");
  const [all, setAll] = useState(false);
  const [links, setLinks] = useState<LinkObj[]>([]);
  const page = region?.page ?? currentPage;

  useEffect(() => {
    let dead = false;
    void engine.getLinks(page).then((l) => !dead && setLinks(l));
    return () => { dead = true; };
  }, [page, version]);

  return (
    <>
      <h3>Sayfa Araçları</h3>
      {TOOLS.map(([id, label]) => (
        <label key={id} className="radio">
          <input type="radio" name="region-tool" data-testid={`tool-${id}`} checked={regionTool === id} onChange={() => set({ regionTool: id })} /> {label}
        </label>
      ))}
      <p className="hint">{TOOLS.find((x) => x[0] === regionTool)![2]} Sayfada sürükleyerek alanı seçin.</p>
      {regionTool === "link" && (
        <label>Adres ya da sayfa numarası
          <input data-testid="link-target" value={target} placeholder="www.ornek.com veya 3" onChange={(e) => setTarget(e.target.value)} />
        </label>
      )}
      {regionTool === "crop" && (
        <label className="radio"><input type="checkbox" data-testid="crop-all" checked={all} onChange={(e) => setAll(e.target.checked)} /> Tüm sayfalara uygula</label>
      )}
      <button
        className="primary"
        data-testid="region-apply"
        disabled={!region || (regionTool === "link" && !target.trim())}
        onClick={() => void (regionTool === "link" ? addLink(target) : applyRegion(all))}
      >
        Uygula
      </button>
      {regionTool === "link" && links.length > 0 && (
        <div className="links">
          <p className="hint">Sayfa {page + 1} bağlantıları</p>
          {links.map((l) => (
            <div key={l.index} className="row">
              <span title={l.uri}>{l.page !== null ? `Sayfa ${l.page + 1}` : l.uri}</span>
              <button data-testid="link-delete" onClick={() => void removeLink(page, l.index)}>Sil</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** İki PDF'i karşılaştırma sonucu: farklar listesi ve iki sayfa yan yana. */
import { useEffect, useState } from "react";
import { engine } from "../../engine-instance";
import type { DocChange, Rect } from "../../pdf-engine/text-model";
import { useStore } from "../../store";

const short = (s: string) => (s.length > 90 ? `${s.slice(0, 90)}…` : s);
const label = (c: DocChange) =>
  c.visual ? "Yazı aynı, görünüm farklı (resim ya da çizim)" : !c.removed ? `Diğerinde fazladan: ${short(c.added)}` : !c.added ? `Bu belgede fazladan: ${short(c.removed)}` : `“${short(c.removed)}” → “${short(c.added)}”`;

function Side({ url, size, rects, title }: { url: string; size: [number, number]; rects: Rect[]; title: string }) {
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <div className="cmp-page">
        <img src={url} alt={title} />
        {rects.map((r, i) => <div key={i} className="cmp-mark" data-testid="cmp-mark" style={{ left: `${(r[0] / size[0]) * 100}%`, top: `${(r[1] / size[1]) * 100}%`, width: `${((r[2] - r[0]) / size[0]) * 100}%`, height: `${((r[3] - r[1]) / size[1]) * 100}%` }} />)}
      </div>
    </figure>
  );
}

export function CompareDialog() {
  const { compare, fileName, set } = useStore();
  const [at, setAt] = useState(0);
  const [img, setImg] = useState<{ a: string; b: string; sizeA: [number, number]; sizeB: [number, number] }>();
  const change = compare?.changes[at];

  useEffect(() => setAt(0), [compare]);
  useEffect(() => {
    setImg(undefined);
    if (!change) return;
    let dead = false;
    const urls: string[] = [];
    void engine.comparePage(change.pageA, change.pageB).then((r) => {
      if (dead) return;
      urls.push(URL.createObjectURL(new Blob([r.a as BlobPart], { type: "image/png" })), URL.createObjectURL(new Blob([r.b as BlobPart], { type: "image/png" })));
      setImg({ a: urls[0], b: urls[1], sizeA: r.sizeA, sizeB: r.sizeB });
    });
    return () => { dead = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [change]);

  if (!compare) return null;
  return (
    <div className="modal">
      <div className="dlg cmp" data-testid="compare-dialog" role="dialog" aria-label="Karşılaştırma">
        <h3>Karşılaştırma</h3>
        <p className="hint">
          {compare.changes.length ? `${compare.changes.length} fark bulundu.` : "Yazılarda ve görünümde fark bulunamadı."}
          {compare.pagesA !== compare.pagesB ? ` Sayfa sayısı farklı: ${compare.pagesA} ve ${compare.pagesB}.` : ""}
        </p>
        {change && (
          <>
            <ol className="cmp-list">
              {compare.changes.map((c, i) => (
                <li key={i}><button className={i === at ? "on" : ""} data-testid="cmp-change" onClick={() => setAt(i)}>Sayfa {c.pageA + 1}: {label(c)}</button></li>
              ))}
            </ol>
            <div className="cmp-pages">
              {img && <Side url={img.a} size={img.sizeA} rects={change.rectsA} title={`${fileName} · sayfa ${change.pageA + 1}`} />}
              {img && <Side url={img.b} size={img.sizeB} rects={change.rectsB} title={`${compare.otherName} · sayfa ${change.pageB + 1}`} />}
            </div>
          </>
        )}
        <div className="row"><button className="primary" onClick={() => set({ compare: null })}>Kapat</button></div>
      </div>
    </div>
  );
}

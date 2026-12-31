import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import { cancelEdit, commitEdit, resizeBox } from "./actions";
import { commandFor } from "../../shortcuts";
import { saveFile } from "../../file-ops";

export const FAMILY = { sans: "'Liberation Sans', Arial, sans-serif", serif: "'Liberation Serif', 'Times New Roman', serif", mono: "'Liberation Mono', 'Courier New', monospace", carlito: "Carlito, Calibri, 'Segoe UI', sans-serif", caladea: "Caladea, Cambria, Georgia, serif" };

let ctx: CanvasRenderingContext2D | null = null;
export function measure(line: string, font: string): number {
  ctx ??= document.createElement("canvas").getContext("2d");
  if (!ctx) return 0;
  ctx.font = font;
  return ctx.measureText(line).width;
}

const HANDLES = [["w", "nw"], ["w", "w"], ["w", "sw"], ["e", "ne"], ["e", "e"], ["e", "se"]] as const;

export function TextEditor() {
  const { editing, zoom, set, sizes } = useStore();
  const ta = useRef<HTMLTextAreaElement>(null);
  const [height, setHeight] = useState(0);
  const [spacing, setSpacing] = useState(0);
  // İmleç yazının sonunda açılır: kullanıcı devamını yazabilir ya da silebilir.
  useEffect(() => {
    const el = ta.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const style = editing?.style;
  const text = editing?.text ?? "";
  const wrap = !!editing?.box;
  const fontAt = (px: number) => (style ? `${style.italic ? "italic " : ""}${style.bold ? 700 : 400} ${px}px ${FAMILY[style.fontKey]}` : "");

  // Belgenin yazı tipi ekrandakinden dar ya da genişse harf aralığı ayarlanır: satırlar PDF'tekiyle aynı yerden bölünür.
  useEffect(() => {
    if (!editing || !wrap || !text.trim()) return setSpacing(0);
    let dead = false;
    void engine.measureText(editing.page, text, editing.style).then((w) => {
      if (dead) return;
      const flat = text.replace(/\n/g, "");
      setSpacing((w - measure(flat, fontAt(editing.style.size))) / Math.max(1, flat.length));
    });
    return () => {
      dead = true;
    };
  }, [wrap, text, style]);

  useLayoutEffect(() => {
    const el = ta.current;
    if (!el || !editing) return;
    if (!editing.box) return setHeight(0);
    el.style.height = "0px";
    const h = el.scrollHeight;
    el.style.height = `${h}px`;
    setHeight(h);
  });

  if (!editing) return null;
  const { block, at, box } = editing;
  const st = editing.style;
  const x = box?.x ?? (block ? block.bbox[0] : at!.x);
  const y = block ? block.bbox[1] : at!.y;
  const w = box?.width ?? (block ? block.bbox[2] - block.bbox[0] : Math.min(320, sizes[editing.page].width - at!.x - 24));
  const h = block ? block.bbox[3] - block.bbox[1] : st.size * 1.6;
  const c = st.color.map((v) => Math.round(v * 255)).join(",");
  // Genişlik belirlenmemişse kutu yazıyla birlikte genişler.
  const textW = Math.max(0, ...text.split("\n").map((l) => measure(l, fontAt(st.size * zoom))));
  const rows = text.split("\n").length;
  const width = box ? w * zoom : Math.max(w * zoom, textW) + 10;
  const move = editing.move ?? { dx: 0, dy: 0 };
  const left = (x + move.dx) * zoom - 2;
  const top = (y + move.dy) * zoom - 2;
  const boxHeight = box ? height : Math.max(rows * st.size * zoom * st.lineHeight + 4, h * zoom + 4);

  // Üstteki tutamaç yazıyı sayfada taşır.
  const grab = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const from = { x: e.clientX, y: e.clientY };
    const page = sizes[editing.page];
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    const onMove = (ev: PointerEvent) => {
      const now = useStore.getState().editing;
      if (!now) return;
      set({ editing: { ...now, move: { dx: clamp(move.dx + (ev.clientX - from.x) / zoom, -x, page.width - x - st.size), dy: clamp(move.dy + (ev.clientY - from.y) / zoom, -y, page.height - y - st.size) } } });
    };
    const up = () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const drag = (side: "w" | "e") => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault(); // imleç yazı kutusunda kalsın
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const from = e.clientX;
    const x0 = x;
    const w0 = box?.width ?? Math.max(w, textW / zoom);
    const page = sizes[editing.page].width;
    const min = st.size * 3;
    const onMove = (ev: PointerEvent) => {
      const d = (ev.clientX - from) / zoom;
      if (side === "e") resizeBox({ x: x0, width: Math.min(Math.max(min, w0 + d), page - x0) });
      else {
        const nx = Math.max(0, Math.min(x0 + d, x0 + w0 - min));
        resizeBox({ x: nx, width: x0 + w0 - nx });
      }
    };
    const up = () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  return (
    <>
      <textarea
        ref={ta}
        className="editor"
        spellCheck={false}
        wrap={box ? "soft" : "off"}
        rows={rows}
        data-testid="text-editor"
        value={text}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onChange={(e) => set({ editing: { ...editing, text: e.target.value } })}
        onKeyDown={(e) => {
          if (e.key === "Escape") cancelEdit();
          else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void commitEdit();
          else {
            const cmd = commandFor(e.nativeEvent);
            if (cmd === "save" || cmd === "saveAs") {
              e.preventDefault();
              void saveFile(cmd === "saveAs");
            }
          }
          e.stopPropagation();
        }}
        style={{
          left,
          top,
          width,
          height: box ? undefined : boxHeight,
          // Kenarlık genişliğe sayılmaz: yazıya ayrılan yer PDF'teki kutuyla birebir aynı.
          boxSizing: "content-box",
          whiteSpace: box ? "pre-wrap" : "pre",
          fontSize: st.size * zoom,
          letterSpacing: box ? spacing * zoom : undefined,
          lineHeight: st.lineHeight,
          fontFamily: FAMILY[st.fontKey],
          fontWeight: st.bold ? 700 : 400,
          fontStyle: st.italic ? "italic" : "normal",
          textAlign: st.align,
          color: `rgb(${c})`,
        }}
      />
      <div
        className="thandle move"
        data-testid="thandle-move"
        title="Yazıyı taşımak için sürükleyin"
        style={{ left: left + 14, top: top - 11 }}
        onPointerDown={grab}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >✥</div>
      {/* Küçük (tek satırlık) kutuda köşeler yazıyı ve komşu boşluğu örter: yalnızca iki yan tutamaç. */}
      {HANDLES.filter(([, pos]) => boxHeight >= 36 || pos.length === 1).map(([side, pos]) => (
        <div
          key={pos}
          className={"thandle " + pos}
          data-testid={"thandle-" + pos}
          title="Yazı alanını genişletmek ya da daraltmak için sürükleyin"
          style={{ left: left + (side === "e" ? width + 3 + 5 : -5), top: top + (pos.startsWith("n") ? 0 : pos.startsWith("s") ? boxHeight + 3 : (boxHeight + 3) / 2) }}
          onPointerDown={drag(side)}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        />
      ))}
    </>
  );
}

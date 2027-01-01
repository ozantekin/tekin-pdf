/** Görüntüleme kipinde fareyle yazı seçme: sürükle, sonra kopyala (Ctrl/⌘+C ya da paneldeki düğme). */
import { useEffect, useRef } from "react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";

export function SelectLayer({ page }: { page: number }) {
  const { zoom, textSel } = useStore();
  const ref = useRef<HTMLDivElement>(null);

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const { set } = useStore.getState();
    const box = ref.current!.getBoundingClientRect();
    const pt = (ev: { clientX: number; clientY: number }): [number, number] => [(ev.clientX - box.left) / zoom, (ev.clientY - box.top) / zoom];
    const from = pt(e);
    set({ textSel: null });
    let last: [number, number] | null = null, busy = false, denied = false;
    const run = async () => {
      if (busy || !last) return;
      busy = true;
      const to = last;
      try {
        const r = await engine.selectText(page, from, to);
        set({ textSel: r.rects.length ? { page, ...r } : null });
      } catch (err) {
        if (!denied) set({ notice: { kind: "warn", text: (err as Error).message } });
        denied = true;
      }
      busy = false;
      if (to !== last && !denied) void run(); // sürükleme devam etti: en son konumu da işle
    };
    const move = (ev: PointerEvent) => {
      const p = pt(ev);
      if (Math.hypot(p[0] - from[0], p[1] - from[1]) * zoom < 4) return;
      last = p;
      void run();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  useEffect(() => {
    const copy = (e: ClipboardEvent) => {
      const sel = useStore.getState().textSel;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (!sel || sel.page !== page || tag === "INPUT" || tag === "TEXTAREA") return;
      e.clipboardData?.setData("text/plain", sel.text);
      e.preventDefault();
    };
    document.addEventListener("copy", copy);
    return () => document.removeEventListener("copy", copy);
  }, [page]);

  return (
    <div ref={ref} className="mlayer" data-testid="slayer" style={{ cursor: "text" }} onPointerDown={down}>
      {textSel?.page === page && textSel.rects.map((r, i) => <div key={i} className="textsel" data-testid="textsel" style={{ left: r[0] * zoom, top: r[1] * zoom, width: (r[2] - r[0]) * zoom, height: (r[3] - r[1]) * zoom }} />)}
    </div>
  );
}

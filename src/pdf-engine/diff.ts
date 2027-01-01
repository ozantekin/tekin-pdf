/** Sözcük dizisi farkı (Myers). Dönen her parça: a'dan [a0,a1) çıkarıldı, b'den [b0,b1) eklendi. */
export interface Change { a0: number; a1: number; b0: number; b1: number }

const LIMIT = 4000; // bundan fazla fark varsa belgeler "bambaşka" sayılır (bellek O(D²))

export function diffWords(a: string[], b: string[]): Change[] {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let ta = a.length, tb = b.length;
  while (ta > head && tb > head && a[ta - 1] === b[tb - 1]) { ta--; tb--; }
  const N = ta - head, M = tb - head;
  if (!N && !M) return [];
  const whole = [{ a0: head, a1: ta, b0: head, b1: tb }];
  if (!N || !M) return whole;
  const max = Math.min(N + M, LIMIT);
  const trace: Int32Array[] = [];
  let v = new Int32Array(2 * max + 3);
  const off = max + 1;
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < N && y < M && a[head + x] === b[head + y]) { x++; y++; }
      v[off + k] = x;
      if (x >= N && y >= M) return backtrack(trace, N, M, off, head);
    }
  }
  return whole;
}

function backtrack(trace: Int32Array[], N: number, M: number, off: number, head: number): Change[] {
  const edits: Change[] = [];
  let x = N, y = M;
  for (let d = trace.length - 1; d > 0; d--) {
    const v = trace[d], k = x - y;
    const down = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]);
    const pk = down ? k + 1 : k - 1;
    const px = v[off + pk], py = px - pk;
    edits.push(down ? { a0: head + px, a1: head + px, b0: head + py, b1: head + py + 1 } : { a0: head + px, a1: head + px + 1, b0: head + py, b1: head + py });
    x = px;
    y = py;
  }
  const out: Change[] = [];
  for (const e of edits.reverse()) {
    const last = out[out.length - 1];
    if (last && last.a1 === e.a0 && last.b1 === e.b0) { last.a1 = e.a1; last.b1 = e.b1; }
    else out.push({ ...e });
  }
  return out;
}

// Tiny hyperscript helper. Vanilla DOM with a terse, typed API — enough to build
// screens declaratively without a framework's runtime or re-render model.

type Child = Node | string | null | undefined | false;

interface Attrs {
  class?: string;
  id?: string;
  type?: string;
  href?: string;
  target?: string;
  rel?: string;
  for?: string;
  value?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  checked?: boolean;
  hidden?: boolean;
  role?: string;
  tabindex?: string;
  width?: string;
  height?: string;
  html?: string; // innerHTML escape hatch for trusted static markup
  dataset?: Record<string, string>;
  on?: Partial<Record<keyof HTMLElementEventMap, (e: Event) => void>>;
  [key: `aria-${string}`]: string | undefined;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v);
    else if (k === 'dataset') Object.assign((el as HTMLElement).dataset, v);
    else if (k === 'on') {
      for (const [evt, fn] of Object.entries(v as Record<string, (e: Event) => void>)) {
        el.addEventListener(evt, fn);
      }
    } else if (k === 'checked' || k === 'disabled' || k === 'hidden') {
      (el as Record<string, unknown>)[k] = Boolean(v);
    } else {
      el.setAttribute(k, String(v));
    }
  }
  for (const c of children) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(node: HTMLElement): void {
  node.replaceChildren();
}

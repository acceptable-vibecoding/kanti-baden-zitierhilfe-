import { announce, h } from './dom';

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* Fallback unten */
  }
  try {
    const ta = h('textarea', { 'aria-hidden': 'true', tabindex: '-1', readonly: true, class: 'offscreen' });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function selectNode(node: Node): void {
  try {
    const r = document.createRange();
    r.selectNodeContents(node);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(r);
  } catch {
    /* ignorieren */
  }
}

/** Button, der Text kopiert; bei Misserfolg wird `selectTarget` markiert. */
export function copyButton(
  label: string,
  getText: () => string,
  opts: { selectTarget?: () => Node | null; ariaLabel?: string; className?: string; confirm?: () => Promise<boolean> } = {},
): HTMLButtonElement {
  let timer = 0;
  const btn = h('button', { type: 'button', class: opts.className ?? 'btn', 'aria-label': opts.ariaLabel }, label);
  btn.addEventListener('click', async () => {
    if (opts.confirm && !(await opts.confirm())) return;
    const ok = await copyText(getText());
    window.clearTimeout(timer);
    if (ok) {
      btn.textContent = 'Kopiert ✓';
      btn.classList.add('is-done');
      announce('In die Zwischenablage kopiert.');
    } else {
      const t = opts.selectTarget?.();
      if (t) selectNode(t);
      btn.textContent = 'Markiert – Strg+C';
      announce('Kopieren nicht möglich. Der Text ist markiert, bitte mit Strg+C oder Cmd+C kopieren.');
    }
    timer = window.setTimeout(() => {
      btn.textContent = label;
      btn.classList.remove('is-done');
    }, 2200);
  });
  return btn;
}

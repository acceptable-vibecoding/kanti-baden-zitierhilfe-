import { h } from './dom';

/** Bestätigungsdialog (natives <dialog>); Fallback: window.confirm. */
export function confirmDialog(message: string, okLabel: string, cancelLabel = 'Abbrechen'): Promise<boolean> {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog', 'aria-label': message }) as HTMLDialogElement;
    if (typeof dlg.showModal !== 'function') {
      resolve(window.confirm(message));
      return;
    }
    const done = (v: boolean) => {
      dlg.close();
      dlg.remove();
      resolve(v);
    };
    const cancel = h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => done(false) }, cancelLabel);
    const ok = h('button', { type: 'button', class: 'btn', onclick: () => done(true) }, okLabel);
    dlg.append(h('p', null, message), h('div', { class: 'actions' }, cancel, ok));
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      done(false);
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    cancel.focus();
  });
}

/**
 * jsdom (29) has no `HTMLDialogElement.showModal/show/close`. This shim gives tests the parts
 * the ui relies on: `open`, `close` events, Esc as a cancelable `cancel`, and a record of
 * whether the dialog is modal. It does not make the page inert (the browser does; e2e checks
 * it). Install once per test file: `installDialogShim()`.
 */
export function installDialogShim(): void {
  const proto = HTMLDialogElement.prototype as HTMLDialogElement & {
    __shim?: boolean;
  };
  if (proto.__shim) return;
  Object.defineProperty(proto, '__shim', { value: true });

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    const dialogs = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]'));
    const top = dialogs.filter((d) => d.dataset.shimModal === 'true').pop();
    if (!top) return;
    const cancel = new Event('cancel', { cancelable: true });
    if (top.dispatchEvent(cancel)) top.close();
  };

  Object.defineProperty(proto, 'open', {
    configurable: true,
    get(this: HTMLDialogElement) {
      return this.hasAttribute('open');
    },
    set(this: HTMLDialogElement, v: boolean) {
      this.toggleAttribute('open', v);
    },
  });
  proto.show = function show(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.showModal = function showModal(this: HTMLDialogElement) {
    if (!this.isConnected) throw new DOMException('not connected', 'InvalidStateError');
    this.setAttribute('open', '');
    this.dataset.shimModal = 'true';
    document.addEventListener('keydown', onKey);
  };
  proto.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    delete this.dataset.shimModal;
    this.dispatchEvent(new Event('close'));
  };
}

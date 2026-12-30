export interface ListenTarget {
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

/** An app switch can just hide the document. A history restore can show a
 * page while its tab is still hidden. Wait for both before restarting work. */
export function watchPageVisibility(
  change: (hidden: boolean) => void,
  win: ListenTarget = window,
  doc: ListenTarget & { visibilityState?: string } = document,
): () => void {
  let away = false;
  const check = (): void => change(away || doc.visibilityState === 'hidden');
  const hide = (): void => { away = true; check(); };
  const show = (): void => { away = false; check(); };
  doc.addEventListener('visibilitychange', check);
  win.addEventListener('pagehide', hide);
  win.addEventListener('pageshow', show);
  if (doc.visibilityState === 'hidden') check();
  return () => {
    doc.removeEventListener('visibilitychange', check);
    win.removeEventListener('pagehide', hide);
    win.removeEventListener('pageshow', show);
  };
}

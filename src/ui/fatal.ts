/**
 * Last-resort error surface. If anything throws outside React's tree (or React 19 tears the
 * root down after an uncaught error), the page would otherwise go blank with no explanation.
 * This writes a plain DOM panel that survives the root unmount, so a student sees what happened
 * and can reload instead of staring at white.
 */
const PANEL_ID = 'trs-fatal';

export function showFatal(text: string): void {
  if (typeof document === 'undefined') return;
  const raw = text.trim();
  // The classic removeChild failure comes from browser translation or another extension
  // rewriting the page under React. Say so, because "reload" alone does not stop it recurring.
  const friendly = /removeChild|not a child of this node/i.test(raw)
    ? [
        'A browser extension changed the page under the simulator — usually "Translate this page"',
        'or a reading/grammar extension. React cannot remove a node that the extension moved.',
        '',
        'Reload the page to recover, and turn off translation for this site (it is an English-',
        'language simulator; the 3D view and the program editor do not survive translation).',
        '',
        'If it keeps happening, open the site in a window with extensions disabled.',
      ].join('\n')
    : raw || '(no details)';

  let box = document.getElementById(PANEL_ID);
  if (!box) {
    box = document.createElement('div');
    box.id = PANEL_ID;
    box.setAttribute('role', 'alert');
    box.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2147483647',
      'background:#fbfbfc',
      'color:#20242b',
      'padding:32px 36px',
      'font:14px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace',
      'white-space:pre-wrap',
      'overflow:auto',
    ].join(';');
    document.body.appendChild(box);
  }
  box.textContent = [
    'The simulator hit an error and stopped.',
    '',
    friendly,
    '',
    'How to recover: reload the page (Ctrl+R / Cmd+R). Your program text is kept in this tab.',
    'If it happens again, copy this message to your teacher.',
  ].join('\n');
}

/** Watch for uncaught errors and unhandled promise rejections. Call once at startup. */
export function installFatalHandlers(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('error', (e) => {
    const err = (e as ErrorEvent).error as unknown;
    if (!err) return; // 404s and the like are not crashes
    const stack = err instanceof Error ? (err.stack ?? err.message) : String(err);
    showFatal(stack);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason = (e as PromiseRejectionEvent).reason as unknown;
    if (!reason) return;
    const stack = reason instanceof Error ? (reason.stack ?? reason.message) : String(reason);
    showFatal(stack);
  });
}

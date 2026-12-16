'use strict';
document.addEventListener('click', e => {
  const open = e.target.closest('[data-open-dialog]');
  if (open) { const dialog = document.getElementById(open.dataset.openDialog); if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal(); return; }
  const close = e.target.closest('[data-close-dialog]');
  if (close) close.closest('dialog')?.close();
  if (e.target instanceof HTMLDialogElement) {
    const d=e.target.getBoundingClientRect();
    if (e.clientX<d.left||e.clientX>d.right||e.clientY<d.top||e.clientY>d.bottom) e.target.close();
  }
});

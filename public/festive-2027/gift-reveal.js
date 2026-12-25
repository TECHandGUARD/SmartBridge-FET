/* Progressive enhancement only on this dedicated static page. No analytics or data collection. */
(() => {
  const dialog = document.getElementById('gift-reveal');
  const opener = document.getElementById('open-gift-reveal');
  const unwrap = document.getElementById('unwrap-gifts');
  const closedPanel = document.getElementById('sealed-gift');
  const openPanel = document.getElementById('opened-gift');
  const heading = document.getElementById('opened-gift-title');
  if (!dialog || !opener || !unwrap || !closedPanel || !openPanel || !heading || typeof dialog.showModal !== 'function') return;
  let revealed = false;
  // A first-visit preference confined to this tab. No account or identifying information.
  const sessionKey = 'festive-2027-gift-reveal-seen';
  const seen = () => { try { return sessionStorage.getItem(sessionKey) === '1'; } catch { return false; } };
  const markSeen = () => { try { sessionStorage.setItem(sessionKey,'1'); } catch {} };
  function open() {
    if (dialog.open) return;
    try {
      dialog.showModal();
      document.body.classList.add('gift-modal-open');
      markSeen();
      if (revealed) heading.focus();
      else unwrap.focus();
    } catch {
      document.body.classList.remove('gift-modal-open');
      // Native page links remain accessible.
    }
  }
  function close(restoreFocus = true) {
    if (dialog.open) dialog.close();
    document.body.classList.remove('gift-modal-open');
    if (restoreFocus) opener.focus({preventScroll:true});
  }
  opener.addEventListener('click', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    open();
    if (dialog.open) event.preventDefault();
  });
  unwrap.addEventListener('click', () => {
    if (!dialog.open || revealed) return;
    revealed = true;
    dialog.dataset.opened = 'true';
    dialog.setAttribute('aria-labelledby','opened-gift-title');
    dialog.removeAttribute('aria-describedby');
    closedPanel.hidden = true;
    openPanel.hidden = false;
    heading.focus({preventScroll:true});
  });
  dialog.querySelectorAll('[data-close-gift]').forEach(control => {
    control.addEventListener('click', () => close(true));
  });
  dialog.querySelectorAll('[data-gift-target]').forEach(link => {
    link.addEventListener('click', () => close(false));
  });
  dialog.addEventListener('close', () => document.body.classList.remove('gift-modal-open'));
  // Opening with an existing anchor must not interrupt navigation to the selected gift.
  if (!location.hash && !seen()) open();
})();

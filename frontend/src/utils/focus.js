// Gestión del foco cuando el control que lo tenía desaparece (H3 y H5 de la validación de M7).
// Sin esto, el foco cae en <body> y quien navega con teclado o lector de pantalla vuelve al
// principio de la página

/** Lleva el foco a un elemento que no es interactivo (un encabezado o un aviso). */
export function focusElement(element) {
  if (!element) return false;
  if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1');
  element.focus();
  return true;
}

/** Foco al encabezado principal de la página. */
export const focusMainHeading = () => focusElement(document.querySelector('main h1'));

const focusIsLost = () => !document.activeElement || document.activeElement === document.body;

/**
 * Devuelve el foco a `element`. Si ya no existe, o si desaparece poco después (por ejemplo, la
 * tarjeta que se quita al recargar la lista tras una decisión), lo lleva al encabezado principal.
 */
export function restoreFocus(element, { watchMs = 5000 } = {}) {
  if (!element?.isConnected) {
    focusMainHeading();
    return;
  }
  element.focus();
  const observer = new MutationObserver(() => {
    if (element.isConnected) return;
    observer.disconnect();
    if (focusIsLost()) focusMainHeading();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => observer.disconnect(), watchMs);
}

// Animación de salida sin retrasar el cierre (D6): cuando un elemento se desmonta, deja en su lugar
// una copia inerte y oculta a los lectores de pantalla que se anima con `.is-leaving` y se borra
// sola. El componente real ya no existe, así que el foco vuelve y la página responde al instante,
// y quien abre un diálogo no tiene que esperar a que termine la salida
import { useLayoutEffect, useRef } from 'react';

// Por si la animación no llega a empezar o termina: la copia nunca se queda en pantalla
const MAX_GHOST_MS = 400;

const canAnimate = () => Boolean(window.CSS?.supports?.('animation-name', 'none'));

/**
 * cloneNode no copia lo que el usuario cambió: sin esto, la copia mostraría la primera opción de
 * cada selector y el contenido sin desplazar. El desplazamiento se aplica al insertar la copia, y
 * llega de `scrolled` porque al cerrarse el elemento real puede estar ya fuera del documento.
 */
function mirrorState(node, clone, scrolled) {
  const scrollTops = scrolled.has(node) ? [[clone, scrolled.get(node)]] : [];
  const copies = clone.querySelectorAll('*');
  node.querySelectorAll('*').forEach((element, index) => {
    if (element.tagName === 'SELECT') copies[index].selectedIndex = element.selectedIndex;
    if (scrolled.has(element)) scrollTops.push([copies[index], scrolled.get(element)]);
  });
  return scrollTops;
}

function spawnGhost(clone, parent, scrollTops) {
  clone.removeAttribute('id');
  for (const element of clone.querySelectorAll('[id]')) element.removeAttribute('id');
  clone.setAttribute('aria-hidden', 'true');
  clone.setAttribute('inert', '');
  clone.classList.add('is-leaving');
  parent.append(clone);
  for (const [element, top] of scrollTops) element.scrollTop = top;
  const timer = setTimeout(() => clone.remove(), MAX_GHOST_MS);
  clone.addEventListener('animationend', (event) => {
    if (event.target !== clone) return;
    clearTimeout(timer);
    clone.remove();
  });
}

/**
 * Devuelve el ref del elemento que se anima al salir. `active` dice si está en pantalla, para los
 * componentes que siguen montados al cerrarse. Con `toBody` la copia va a <body>: sirve para los
 * elementos fijos, cuyo contenedor puede desaparecer justo al cerrarlos (una lista que se recarga).
 */
export function useExitGhost(active = true, { toBody = false } = {}) {
  const ref = useRef(null);
  const generation = useRef(0);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!active || !node || !canAnimate()) return undefined;
    const parent = toBody ? document.body : node.parentNode;
    const scrolled = new Map();
    const onScroll = (event) => scrolled.set(event.target, event.target.scrollTop);
    node.addEventListener('scroll', onScroll, true);
    generation.current += 1;
    const current = generation.current;
    return () => {
      node.removeEventListener('scroll', onScroll, true);
      const clone = node.cloneNode(true);
      const scrollTops = mirrorState(node, clone, scrolled);
      // StrictMode desmonta y vuelve a montar en el mismo instante: eso no es una salida
      queueMicrotask(() => {
        if (generation.current === current && parent.isConnected) {
          spawnGhost(clone, parent, scrollTops);
        }
      });
    };
  }, [active, toBody]);

  return ref;
}

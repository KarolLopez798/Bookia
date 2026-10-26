// Gestión del foco cuando desaparece el control que lo tenía (H3 y H5 de la validación de M7)
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { focusElement, restoreFocus } from '../../src/utils/focus.js';

let trigger;

beforeEach(() => {
  document.body.innerHTML =
    '<main><h1>Solicitudes</h1><ul><li><button>Rechazar</button></li></ul></main>';
  trigger = document.querySelector('button');
});
afterEach(() => {
  document.body.innerHTML = '';
});

const heading = () => document.querySelector('h1');
const nextMutations = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('restoreFocus', () => {
  it('devuelve el foco al control si sigue en la página', () => {
    restoreFocus(trigger);
    expect(document.activeElement).toBe(trigger);
  });

  it('si el control ya no existe, lleva el foco al encabezado principal', () => {
    trigger.closest('li').remove();
    restoreFocus(trigger);
    expect(document.activeElement).toBe(heading());
    expect(heading()).toHaveAttribute('tabindex', '-1');
  });

  it('si el control desaparece después (la lista se recarga), también', async () => {
    restoreFocus(trigger);
    expect(document.activeElement).toBe(trigger);
    trigger.closest('ul').replaceChildren();
    await nextMutations();
    expect(document.activeElement).toBe(heading());
  });

  it('no mueve el foco si el usuario ya lo llevó a otro sitio', async () => {
    const other = document.createElement('a');
    other.href = '#';
    document.querySelector('main').append(other);
    restoreFocus(trigger);
    other.focus();
    trigger.closest('ul').replaceChildren();
    await nextMutations();
    expect(document.activeElement).toBe(other);
  });
});

describe('focusElement', () => {
  it('hace enfocable un elemento que no lo es sin cambiar un tabindex ya definido', () => {
    const notice = document.createElement('section');
    notice.setAttribute('tabindex', '0');
    document.body.append(notice);
    expect(focusElement(notice)).toBe(true);
    expect(notice).toHaveAttribute('tabindex', '0');
    expect(document.activeElement).toBe(notice);
    expect(focusElement(null)).toBe(false);
  });
});

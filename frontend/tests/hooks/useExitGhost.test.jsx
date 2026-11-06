// Salida animada con una copia inerte (D6): no se queda en pantalla ni estorba a lo que ya se cerró
import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useExitGhost } from '../../src/hooks/useExitGhost.js';

function Box({ open, toBody = false }) {
  const ref = useExitGhost(open, { toBody });
  return (
    <div data-testid="parent">
      {open && (
        <div ref={ref} id="box" className="box">
          Contenido
          <button type="button" id="inner">
            Aceptar
          </button>
        </div>
      )}
    </div>
  );
}

const ghosts = () => document.querySelectorAll('.is-leaving');
const flush = () => Promise.resolve();

describe('useExitGhost', () => {
  beforeEach(() => {
    vi.stubGlobal('CSS', { supports: () => true });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const ghost of ghosts()) ghost.remove();
  });

  it('al cerrar deja una copia inerte, oculta y sin id en el mismo contenedor', async () => {
    const { rerender } = render(<Box open />);
    rerender(<Box open={false} />);
    await flush();
    expect(ghosts()).toHaveLength(1);
    const [ghost] = ghosts();
    expect(screen.getByTestId('parent')).toContainElement(ghost);
    expect(ghost).toHaveAttribute('aria-hidden', 'true');
    expect(ghost).toHaveAttribute('inert');
    expect(ghost.id).toBe('');
    expect(ghost.querySelector('[id]')).toBeNull();
    // Para los lectores de pantalla y el teclado, el diálogo ya no está
    expect(screen.queryByRole('button', { name: 'Aceptar' })).not.toBeInTheDocument();
  });

  it('la copia se borra al terminar su animación y, si no llega a empezar, por tiempo', async () => {
    const { rerender } = render(<Box open />);
    rerender(<Box open={false} />);
    await flush();
    ghosts()[0].dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(ghosts()).toHaveLength(0);

    rerender(<Box open />);
    rerender(<Box open={false} />);
    await flush();
    expect(ghosts()).toHaveLength(1);
    vi.advanceTimersByTime(400);
    expect(ghosts()).toHaveLength(0);
  });

  it('la animación de un hijo no borra la copia antes de tiempo', async () => {
    const { rerender } = render(<Box open />);
    rerender(<Box open={false} />);
    await flush();
    ghosts()[0]
      .querySelector('button')
      .dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(ghosts()).toHaveLength(1);
  });

  it('la copia conserva la opción elegida y el desplazamiento del contenido', async () => {
    function Form({ open }) {
      const ref = useExitGhost(open);
      return (
        <div>
          {open && (
            <div ref={ref}>
              <div data-testid="scroller" />
              <select aria-label="Estado" defaultValue="used">
                <option value="new">Nuevo</option>
                <option value="used">Usado</option>
              </select>
            </div>
          )}
        </div>
      );
    }
    const { rerender } = render(<Form open />);
    const scroller = screen.getByTestId('scroller');
    scroller.scrollTop = 120;
    fireEvent.scroll(scroller);
    rerender(<Form open={false} />);
    await flush();
    const [ghost] = ghosts();
    expect(ghost.querySelector('select').value).toBe('used');
    expect(ghost.querySelector('[data-testid="scroller"]').scrollTop).toBe(120);
  });

  it('con toBody la copia va a <body>', async () => {
    const { rerender } = render(<Box open toBody />);
    rerender(<Box open={false} toBody />);
    await flush();
    expect(ghosts()[0].parentElement).toBe(document.body);
  });

  it('el doble montaje de StrictMode no crea ninguna copia', async () => {
    render(
      <StrictMode>
        <Box open />
      </StrictMode>,
    );
    await flush();
    expect(ghosts()).toHaveLength(0);
  });

  it('sin soporte de animaciones se cierra sin copia', async () => {
    vi.stubGlobal('CSS', undefined);
    const { rerender } = render(<Box open />);
    rerender(<Box open={false} />);
    await flush();
    expect(ghosts()).toHaveLength(0);
  });
});

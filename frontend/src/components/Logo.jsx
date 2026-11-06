// Firma de Bookia (Figma, lámina 01): símbolo del libro abierto en dorado y la palabra en Lora
// Media. El símbolo se dibuja a su tamaño mínimo (24 × 18 px) con la proporción de Figma:
// texto de 28 px y separación de 7 px. `tone`: «dark» sobre azul (marfil) o «light» sobre claro
// (azul). El símbolo es decorativo; el nombre accesible lo da el texto
import bookSymbol from '../assets/brand/book-symbol.svg';

const TONES = { dark: 'text-paper', light: 'text-ink' };

export function Logo({ tone = 'dark' }) {
  return (
    <span className={`flex items-center gap-[7px] ${TONES[tone]}`}>
      <img src={bookSymbol} width="24" height="18" alt="" className="flex-none" />
      <span className="font-display text-[28px] leading-none font-medium">Bookia</span>
    </span>
  );
}

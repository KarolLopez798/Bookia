// Filtro por género con botones de color (diseño D): en móvil se desplaza en horizontal
import { genreTone } from '../utils/genreColors.js';

const BASE = 'min-h-10 flex-none rounded-full border-2 px-4 font-bold whitespace-nowrap';
const SELECTED = 'border-navy bg-navy text-white';

export function GenreFilter({ genres, selected, onSelect }) {
  return (
    <fieldset className="min-w-0 flex-[1_1_100%]">
      <legend className="mb-2 text-sm font-bold">Género</legend>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <button
          type="button"
          aria-pressed={!selected}
          onClick={() => onSelect('')}
          className={`${BASE} ${!selected ? SELECTED : 'border-navy bg-white text-navy'}`}
        >
          Todos
        </button>
        {genres.map((genre) => {
          const isSelected = genre.slug === selected;
          const tone = genreTone(genre.slug);
          return (
            <button
              key={genre.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(genre.slug)}
              className={`${BASE} ${isSelected ? SELECTED : `border-transparent ${tone.tint} ${tone.text}`}`}
            >
              {genre.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

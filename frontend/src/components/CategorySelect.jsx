// Selector de categoría (FR-009): un único control en lugar de botones dispersos
import { useId } from 'react';

export function CategorySelect({ genres, value, onChange, label = 'Categoría', className = '' }) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-12.5 rounded-full border-2 border-navy bg-white px-4.5 text-base text-ink"
      >
        <option value="">Todas las categorías</option>
        {genres.map((genre) => (
          <option key={genre.id} value={genre.slug}>
            {genre.name}
          </option>
        ))}
      </select>
    </div>
  );
}

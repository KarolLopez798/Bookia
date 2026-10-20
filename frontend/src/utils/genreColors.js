// Color fijo de cada género del seed (backend/src/scripts/seed.js). Las clases se escriben
// completas para que Tailwind las detecte al compilar.
const TONES = {
  teal: { tint: 'bg-genre-teal-bg', text: 'text-genre-teal-fg' },
  amber: { tint: 'bg-genre-amber-bg', text: 'text-genre-amber-fg' },
  pink: { tint: 'bg-genre-pink-bg', text: 'text-genre-pink-fg' },
  purple: { tint: 'bg-genre-purple-bg', text: 'text-genre-purple-fg' },
  sky: { tint: 'bg-genre-sky-bg', text: 'text-genre-sky-fg' },
  sage: { tint: 'bg-genre-sage-bg', text: 'text-genre-sage-fg' },
  coral: { tint: 'bg-genre-coral-bg', text: 'text-genre-coral-fg' },
  slate: { tint: 'bg-genre-slate-bg', text: 'text-genre-slate-fg' },
};

const TONE_BY_SLUG = {
  novela: 'teal',
  'ciencia-ficcion': 'slate',
  fantasia: 'purple',
  'misterio-y-suspense': 'slate',
  romantica: 'pink',
  'novela-historica': 'amber',
  poesia: 'pink',
  teatro: 'coral',
  ensayo: 'amber',
  'biografia-y-memorias': 'sage',
  infantil: 'sky',
  juvenil: 'coral',
  'comic-y-novela-grafica': 'purple',
  autoayuda: 'sage',
  'ciencia-y-divulgacion': 'sky',
  historia: 'amber',
  filosofia: 'slate',
  arte: 'coral',
  cocina: 'sage',
  viajes: 'teal',
};

/** Devuelve las clases {tint, text} del género; un género desconocido usa el tono neutro. */
export function genreTone(slug) {
  return TONES[TONE_BY_SLUG[slug] ?? 'slate'];
}

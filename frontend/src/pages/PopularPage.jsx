// Populares (/rankings/popular; FR-040, US5 escenarios 3 y 4): por número de favoritos y, con
// empate, por título
import { listPopular } from '../services/rankingsService.js';
import { favoritesStat } from '../utils/rankingStats.js';
import { RankingPage } from './RankingPage.jsx';

export const POPULAR_EMPTY = {
  title: 'Todavía no hay libros populares',
  description: 'Aparecerán cuando los lectores guarden sus libros favoritos.',
};

export function PopularPage() {
  return (
    <RankingPage
      title="Populares"
      intro="Los libros que más lectores guardan como favoritos."
      fetchPage={listPopular}
      statOf={favoritesStat}
      empty={POPULAR_EMPTY}
    />
  );
}

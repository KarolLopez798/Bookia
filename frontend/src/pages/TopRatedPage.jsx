// Mejor calificados (/rankings/top; FR-046, US6 escenarios 6 y 7): solo los libros con reseñas de
// al menos el mínimo de lectores distintos de GET /config, por promedio, lectores y título
import { useMinTopRatedUsers } from '../hooks/useMinTopRatedUsers.js';
import { listTopRated } from '../services/rankingsService.js';
import { ratingStat } from '../utils/rankingStats.js';
import { RankingPage } from './RankingPage.jsx';

export const topRatedEmpty = (minUsers) => ({
  title: 'Todavía no hay libros mejor calificados',
  description: `Aparecerán cuando al menos ${minUsers} lectores hayan reseñado un libro.`,
});

export function TopRatedPage() {
  const minUsers = useMinTopRatedUsers();
  return (
    <RankingPage
      title="Mejor calificados"
      intro={`Por promedio de calificación, con reseñas de al menos ${minUsers} lectores distintos.`}
      fetchPage={listTopRated}
      statOf={ratingStat}
      empty={topRatedEmpty(minUsers)}
    />
  );
}

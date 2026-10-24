// Proponer un título nuevo al catálogo global (FR-016, FR-017; US3 escenarios 5 y 6). Reutiliza
// el formulario de libro con la detección de duplicados. Tras guardar, o al elegir un libro que ya
// existe, vuelve al inventario con ese libro preseleccionado para añadirlo. Un precio de referencia
// de más de $3,000.00 espera la revisión del administrador (T111)
import { useNavigate } from 'react-router';
import { BookForm } from '../../components/BookForm.jsx';
import { emptyBookForm } from '../../utils/bookForm.js';

const BACK = { to: '/store/inventory', label: 'Volver al inventario' };

export function ProposeBookPage() {
  const navigate = useNavigate();
  const addToInventory = (book) =>
    navigate(`/store/inventory?add=${encodeURIComponent(book.id)}`, {
      state: {
        toast:
          book.pending_price_cents == null
            ? 'Ahora indica el stock y el precio para añadirlo a tu inventario'
            : 'Su precio de referencia espera la revisión del administrador. Ahora indica el stock y el precio para añadirlo a tu inventario',
      },
    });

  return (
    <BookForm
      initialValues={emptyBookForm()}
      heading="Proponer un libro nuevo"
      back={BACK}
      onSaved={addToInventory}
      useLabel="Usar este libro"
      onUse={addToInventory}
    />
  );
}

// Importes en centavos con el formato de la interfaz ($3,500.00), para los textos de los avisos
const PESOS = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export const formatCents = (cents) => PESOS.format(cents / 100);

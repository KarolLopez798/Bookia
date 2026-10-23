// Textos de los estados y motivos de las reservas (T069)
import { describe, expect, it } from 'vitest';
import {
  RESERVATION_FILTERS,
  closeReasonLabel,
  isActiveReservation,
  reservationStatusLabel,
} from '../../src/utils/reservationStatusLabel.js';

describe('reservationStatusLabel', () => {
  it('traduce los seis estados', () => {
    expect(
      ['pending', 'accepted', 'rejected', 'cancelled', 'picked_up', 'expired'].map(
        reservationStatusLabel,
      ),
    ).toEqual(['Pendiente', 'Aceptada', 'Rechazada', 'Cancelada', 'Recogida', 'Vencida']);
    expect(reservationStatusLabel('otro')).toBe('otro');
  });

  it('traduce cada motivo de cierre y devuelve vacío sin motivo', () => {
    expect(closeReasonLabel('user_cancelled')).toBe('La canceló el lector');
    expect(closeReasonLabel('store_cancelled')).toBe('La canceló la librería');
    expect(closeReasonLabel('store_rejected')).toBe('La rechazó la librería');
    expect(closeReasonLabel('store_suspended')).toBe('La librería está suspendida');
    expect(closeReasonLabel('pending_expired')).toBe('La librería no respondió a tiempo');
    expect(closeReasonLabel('pickup_expired')).toBe('No se recogió dentro del plazo');
    expect(closeReasonLabel('book_removed')).toBe('El libro se retiró del catálogo');
    expect(closeReasonLabel('store_removed')).toBe('La librería ya no está en Bookia');
    expect(closeReasonLabel('picked_up')).toBe('Recogida en la librería');
    expect(closeReasonLabel(null)).toBe('');
    expect(closeReasonLabel('nuevo')).toBe('nuevo');
  });

  it('distingue las activas y ofrece los filtros por estado', () => {
    expect(isActiveReservation('pending')).toBe(true);
    expect(isActiveReservation('accepted')).toBe(true);
    expect(isActiveReservation('expired')).toBe(false);
    expect(RESERVATION_FILTERS.map((filter) => filter.value)).toEqual([
      '',
      'pending',
      'accepted',
      'picked_up',
      'cancelled',
      'rejected',
      'expired',
    ]);
  });
});

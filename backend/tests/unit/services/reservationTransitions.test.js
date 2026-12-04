// Tabla de transiciones de las reservas y sus efectos (T058; FR-028 a FR-032, data-model.md)
import { describe, expect, it } from 'vitest';
import { RESERVATION_STATUSES } from '../../../src/models/Reservation.js';
import {
  ACTIONS,
  DAY_MS,
  VALID_TRANSITIONS,
  canTransition,
  changesFor,
  effectsOf,
  noticesFor,
  requestNotice,
  resolveAction,
} from '../../../src/services/reservationTransitions.js';

const EXPECTED = {
  pending: ['accepted', 'rejected', 'cancelled', 'expired'],
  accepted: ['picked_up', 'cancelled', 'expired'],
  rejected: [],
  cancelled: [],
  picked_up: [],
  expired: [],
};

const reservation = {
  book_title: 'Pedro Páramo',
  store_name: 'La Esquina',
  _id: 'r1',
};

describe('tabla de transiciones (FR-028)', () => {
  it('admite exactamente las transiciones de la spec y ninguna otra', () => {
    for (const from of RESERVATION_STATUSES) {
      for (const to of RESERVATION_STATUSES) {
        expect(canTransition(from, to), `${from} → ${to}`).toBe(EXPECTED[from].includes(to));
      }
    }
    expect(Object.keys(VALID_TRANSITIONS).sort()).toEqual(['accepted', 'pending']);
  });

  it('cada acción parte de estados que permiten llegar a su destino', () => {
    for (const [name, action] of Object.entries(ACTIONS)) {
      for (const from of action.from) {
        expect(canTransition(from, action.to), `${name}: ${from} → ${action.to}`).toBe(true);
      }
    }
  });

  it('las acciones de cierre usan su close_reason y el vencimiento depende del estado', () => {
    expect(ACTIONS.store_cancelled.from).toEqual(['accepted']);
    expect(ACTIONS.store_rejected.from).toEqual(['pending']);
    expect(ACTIONS.store_suspended).toMatchObject({ from: ['pending'], to: 'rejected' });
    expect(ACTIONS.user_cancelled.from).toEqual(['pending', 'accepted']);
    expect(ACTIONS.picked_up.from).toEqual(['accepted']);
    expect(resolveAction('expire', 'pending')).toBe('pending_expired');
    expect(resolveAction('expire', 'accepted')).toBe('pickup_expired');
    expect(resolveAction('accept', 'pending')).toBe('accept');
  });
});

describe('efectos sobre el stock (research V2-R7)', () => {
  it('solo aceptar retiene, y solo cerrar una aceptada libera o descuenta', () => {
    expect(effectsOf('pending', 'accepted')).toEqual({
      hold: true,
      release: false,
      consume: false,
      closes: false,
    });
    for (const to of ['rejected', 'cancelled', 'expired']) {
      expect(effectsOf('pending', to)).toEqual({
        hold: false,
        release: false,
        consume: false,
        closes: true,
      });
    }
    expect(effectsOf('accepted', 'cancelled')).toMatchObject({ release: true, consume: false });
    expect(effectsOf('accepted', 'expired')).toMatchObject({ release: true, consume: false });
    expect(effectsOf('accepted', 'picked_up')).toMatchObject({ release: false, consume: true });
  });
});

describe('cambios en la reserva', () => {
  const now = new Date('2026-10-22T12:00:00Z');

  it('aceptar fija la fecha límite con el plazo de la librería', () => {
    const changes = changesFor('accept', { now, pickupDays: 5 });
    expect(changes).toEqual({
      status: 'accepted',
      accepted_at: now,
      pickup_deadline: new Date(now.getTime() + 5 * DAY_MS),
      expires_at: new Date(now.getTime() + 5 * DAY_MS),
    });
  });

  it('cerrar desactiva la reserva y guarda motivo, nota y actor', () => {
    expect(changesFor('store_cancelled', { now, note: 'Se perdió', actorId: 'u1' })).toEqual({
      status: 'cancelled',
      is_active: false,
      expires_at: null,
      closed_at: now,
      close_reason: 'store_cancelled',
      close_note: 'Se perdió',
      closed_by: 'u1',
    });
    expect(changesFor('pickup_expired', { now })).toMatchObject({
      status: 'expired',
      close_note: null,
      closed_by: null,
    });
  });
});

describe('avisos (FR-034)', () => {
  const targets = (action, context = {}) =>
    noticesFor(action, reservation, context).map(({ to, type }) => `${to}:${type}`);

  it('avisa a quien corresponde en cada transición', () => {
    expect(targets('accept', { pickupDays: 3 })).toEqual(['reader:reservation_accepted']);
    expect(targets('store_rejected')).toEqual(['reader:reservation_rejected']);
    expect(targets('store_suspended')).toEqual(['reader:reservation_rejected']);
    expect(targets('store_cancelled')).toEqual(['reader:reservation_cancelled']);
    expect(targets('user_cancelled')).toEqual(['store:reservation_cancelled']);
    expect(targets('book_removed')).toEqual(['reader:reservation_cancelled']);
    expect(targets('store_removed')).toEqual(['reader:reservation_cancelled']);
    expect(targets('account_deactivated')).toEqual(['store:reservation_cancelled']);
    expect(targets('pending_expired')).toEqual([
      'reader:reservation_expired',
      'store:reservation_expired',
    ]);
    expect(targets('pickup_expired')).toEqual([
      'reader:reservation_expired',
      'store:reservation_expired',
    ]);
    expect(targets('picked_up')).toEqual([]);
  });

  it('los textos nombran el libro, la librería, el plazo y el motivo', () => {
    const [accepted] = noticesFor('accept', reservation, { pickupDays: 1 });
    expect(accepted).toMatchObject({ link: '/me/reservations' });
    expect(accepted.message).toContain('«Pedro Páramo»');
    expect(accepted.message).toContain('1 día');
    const [cancelled] = noticesFor('store_cancelled', reservation, { note: 'Se perdió' });
    expect(cancelled.message).toContain('Motivo: Se perdió');
    const [toStore] = noticesFor('user_cancelled', reservation, {});
    expect(toStore.link).toBe('/store/reservations');
    expect(requestNotice(reservation)).toMatchObject({
      to: 'store',
      type: 'reservation_requested',
      link: '/store/reservations',
    });
  });
});

// Middlewares: traducción de errores, validación y roles
import mongoose from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../../src/middlewares/errorHandler.js';
import { requireRole } from '../../src/middlewares/requireRole.js';
import { validate } from '../../src/middlewares/validate.js';
import { HttpError } from '../../src/utils/httpError.js';
import { idParamSchema } from '../../src/validators/common.js';

function mockRes() {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

const handle = (error) => {
  const res = mockRes();
  errorHandler(error, {}, res, () => {});
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
};

describe('errorHandler', () => {
  it('respeta HttpError', () => {
    expect(handle(new HttpError(409, 'X', 'msg'))).toEqual({
      status: 409,
      body: { error: { code: 'X', message: 'msg' } },
    });
  });

  it('traduce los errores de validación y de cast de Mongoose', () => {
    const validation = new mongoose.Error.ValidationError();
    validation.addError(
      'title',
      new mongoose.Error.ValidatorError({ path: 'title', message: 'Obligatorio' }),
    );
    expect(handle(validation).body.error.details).toEqual([
      { field: 'title', message: 'Obligatorio' },
    ]);
    const cast = new mongoose.Error.CastError('ObjectId', 'x', '_id');
    expect(handle(cast).status).toBe(400);
  });

  it('traduce las claves duplicadas según el índice', () => {
    const duplicate = (keyPattern) =>
      Object.assign(new Error('E11000'), { code: 11000, keyPattern });
    expect(handle(duplicate({ isbn: 1 })).body.error.code).toBe('ISBN_TAKEN');
    expect(handle(duplicate({ book_id: 1, store_id: 1 })).body.error.code).toBe(
      'ALREADY_ASSOCIATED',
    );
    expect(handle(duplicate({ name_search: 1 })).body.error.code).toBe('NAME_TAKEN');
    expect(handle(duplicate({ user_id: 1, book_id: 1, store_id: 1 })).body.error.code).toBe(
      'DUPLICATE_RESERVATION',
    );
    expect(handle(duplicate({ otro: 1 })).body.error.code).toBe('CONFLICT');
  });

  it('un documento que desapareció al guardarlo responde 404 y no 500 (B3)', () => {
    const missing = new mongoose.Error.DocumentNotFoundError({ _id: 'x' }, 'Store', 1, {});
    expect(handle(missing)).toEqual({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'El registro ya no existe' } },
    });
  });

  it('no expone la traza de los errores inesperados', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { status, body } = handle(new Error('detalle interno'));
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('detalle interno');
    spy.mockRestore();
  });

  it('traduce cuerpos demasiado grandes', () => {
    expect(handle({ type: 'entity.too.large' }).status).toBe(400);
  });
});

describe('validate', () => {
  it('deja los datos validados en req.validated', () => {
    const req = { params: { id: '64b000000000000000000000' } };
    const next = vi.fn();
    validate({ params: idParamSchema })(req, {}, next);
    expect(next).toHaveBeenCalled();
    expect(req.validated.params.id).toBe('64b000000000000000000000');
  });

  it('lanza VALIDATION_ERROR con el detalle por campo', () => {
    expect(() => validate({ params: idParamSchema })({ params: { id: 'x' } }, {}, vi.fn())).toThrow(
      expect.objectContaining({
        code: 'VALIDATION_ERROR',
        details: [expect.objectContaining({ field: 'id' })],
      }),
    );
  });
});

describe('requireRole', () => {
  it('permite el rol indicado y rechaza los demás', () => {
    const next = vi.fn();
    requireRole('admin')({ user: { role: 'admin' } }, {}, next);
    expect(next).toHaveBeenCalled();
    expect(() => requireRole('admin')({ user: { role: 'user' } }, {}, vi.fn())).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    expect(() => requireRole('admin')({}, {}, vi.fn())).toThrow(
      expect.objectContaining({ status: 401 }),
    );
  });
});

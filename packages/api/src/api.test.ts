import { describe, expect, it } from 'vitest';
import { createTampakClient } from './client.ts';
import { databaseError, storageError } from './errors.ts';

describe('createTampakClient', () => {
  it('refuses a secret key', () => {
    expect(() => createTampakClient('http://localhost', 'sb_secret_abc')).toThrow(/publishable/);
  });
});

describe('errors', () => {
  it.each([
    [undefined, 0, 'network'],
    [undefined, 401, 'not_signed_in'],
    ['PGRST301', 400, 'not_signed_in'],
    ['TP001', 400, 'quota_exceeded'],
    ['TP002', 400, 'invalid_request'],
    ['23514', 400, 'invalid_request'],
    ['22P02', 400, 'invalid_request'],
    ['XX000', 500, 'unknown'],
  ])('maps database code %s with status %i to %s', (code, status, expected) => {
    expect(databaseError(code, status).code).toBe(expected);
  });

  it.each([
    [{}, 'network'],
    [{ status: 400, statusCode: '404' }, 'not_found'],
    [{ status: 400, statusCode: '409' }, 'version_conflict'],
    [{ status: 400, statusCode: '413' }, 'file_too_large'],
    [{ status: 400, statusCode: '403' }, 'invalid_request'],
    [{ status: 500 }, 'unknown'],
  ])('maps storage error %o to %s', (error, expected) => {
    expect(storageError(error).code).toBe(expected);
  });
});

import { describe, it, expect } from 'vitest';
import { parseDocs, parseDatabaseFile } from '../utils/fileImport';

describe('YAML import', () => {
  it('reads a list, a single mapping and --- documents', () => {
    expect(parseDocs('- a: 1\n- a: 2\n', 'x.yaml')).toEqual([{ a: 1 }, { a: 2 }]);
    expect(parseDocs('a: 1\n', 'x.YML')).toEqual([{ a: 1 }]);
    expect(parseDocs('a: 1\n---\na: 2\n---\n', 'x.yaml')).toEqual([{ a: 1 }, { a: 2 }]);
  });

  it('keeps $oid and turns timestamps into dates', () => {
    const [doc] = parseDocs('_id: {$oid: 507f1f77bcf86cd799439011}\nat: 2026-01-02T03:04:05Z\n', 'x.yaml');
    expect(doc._id).toEqual({ $oid: '507f1f77bcf86cd799439011' });
    expect(doc.at).toEqual(new Date('2026-01-02T03:04:05Z'));
  });

  it('refuses scalars', () => {
    expect(() => parseDocs('- 1\n- 2\n', 'x.yaml')).toThrow(/mapping/);
  });

  it('reads a database dump', () => {
    expect(parseDatabaseFile('users:\n  - a: 1\n', 'db.yaml')).toEqual({ users: [{ a: 1 }] });
  });
});

/** Cơ sở dữ liệu chạy thử / test bằng node:sqlite — cùng giao diện với D1 trong worker.js. */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function openSqlite(file = ':memory:') {
  const raw = new DatabaseSync(file);
  raw.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const run = async (sql, ...args) => void raw.prepare(sql).run(...args);
  return {
    all: async (sql, ...args) => raw.prepare(sql).all(...args),
    run,
    batch: async (ops) => {
      raw.exec('BEGIN');
      try {
        for (const [sql, ...args] of ops) raw.prepare(sql).run(...args);
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
    close: () => raw.close(),
  };
}

import { register } from 'node:module';
register('./ts-hooks.mjs', import.meta.url);

// localStorage giả (bộ nhớ) cho các module meta/*
class MemoryStorage {
  #m = new Map();
  getItem(k) { return this.#m.has(k) ? this.#m.get(k) : null; }
  setItem(k, v) { this.#m.set(k, String(v)); }
  removeItem(k) { this.#m.delete(k); }
  clear() { this.#m.clear(); }
  key(i) { return [...this.#m.keys()][i] ?? null; }
  get length() { return this.#m.size; }
}
globalThis.localStorage = new MemoryStorage();
globalThis.location ??= new URL('https://flaproast.test/');

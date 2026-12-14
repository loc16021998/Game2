import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quoted } from '../src/share/share.ts';

test('quoted: bọc câu thường trong “…”', () => {
  assert.equal(quoted('Con chim nhớ đất mẹ.'), '“Con chim nhớ đất mẹ.”');
});

test('quoted: câu đã có ngoặc kép bao ngoài → không bọc 2 lần', () => {
  assert.equal(quoted('“Chơi dở quá”'), '“Chơi dở quá”');
  assert.equal(quoted('"Chơi dở quá"'), '“Chơi dở quá”');
});

test('quoted: ngoặc kép chỉ ở cuối câu (trích dẫn bên trong) vẫn giữ nguyên', () => {
  assert.equal(quoted('Newton gật gù: "Đúng như tôi tính."'), '“Newton gật gù: "Đúng như tôi tính."”');
});

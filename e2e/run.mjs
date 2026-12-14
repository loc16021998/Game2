// npm run e2e [-- --repeat 5]  — kiểm thử thao tác chạm trên trang dev (xem interact.mjs).
// Biến môi trường: E2E_PORT, E2E_DEBUG_PORT, CHROME_PATH, E2E_URL (dùng server có sẵn, không tự bật Vite).
import { connect } from './cdp.mjs';
import { arg, runMain, startChrome, startServer } from './harness.mjs';
import { runInteract } from './interact.mjs';

await runMain(async () => {
  const repeat = Math.max(1, Number(arg('--repeat', '1')) || 1);
  const base = await startServer('dev');
  const c = await connect(await startChrome());
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await c.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });

  let totalPass = 0;
  const fails = [];
  for (let i = 1; i <= repeat; i++) {
    console.log(`\n── Lượt ${i}/${repeat} ──`);
    const { pass, failed } = await runInteract(c, base);
    totalPass += pass;
    fails.push(...failed.map((f) => `lượt ${i}: ${f}`));
  }
  const errs = c.errors;
  await c.close();
  console.log(`\nKết quả: ${totalPass} đạt, ${fails.length} lỗi sau ${repeat} lượt; lỗi JS trên trang: ${errs.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  for (const e of errs) console.log('  JS: ' + e);
  return !fails.length && !errs.length;
});

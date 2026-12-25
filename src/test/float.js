// Each building: where it sits vs the ground under its footprint (centre and corners).
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  pg.on('pageerror', e => console.log('PAGEERROR', e.message));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2500);
  const out = await pg.evaluate(() => {
    const o = [];
    for (const A of __bc.AREAS) {
      const m = A.mesh; if (!m) continue;
      __bc.tp(A.x, A.z + 30);
      m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox;
      const g = __bc.groundAt(A.x, A.z), pts = [[bb.min.x, bb.min.z], [bb.max.x, bb.min.z], [bb.min.x, bb.max.z], [bb.max.x, bb.max.z]].map(([x, z]) => { const c = Math.cos(m.rotation.y), s = Math.sin(m.rotation.y); return __bc.groundAt(A.x + x * c + z * s, A.z - x * s + z * c); });
      o.push(`${A.kind.padEnd(9)} ${A.model.padEnd(14)} meshY ${m.position.y.toFixed(2)} base ${(m.position.y + bb.min.y).toFixed(2)} ground ${g.toFixed(2)} corners ${pts.map(v => v.toFixed(1)).join(',')} size ${(bb.max.x - bb.min.x).toFixed(1)}x${(bb.max.y - bb.min.y).toFixed(1)}x${(bb.max.z - bb.min.z).toFixed(1)}`);
    }
    return o;
  });
  console.log(out.join('\n'));
  await b.close();
})();

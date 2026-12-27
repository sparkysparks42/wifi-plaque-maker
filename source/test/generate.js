// Fills in the page 20 times (each font twice) and saves the files it exports to test/out.
// Setup: npm install && npx playwright install chromium. Then: node test/generate.js && python3 test/verify.py
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), url = require('url');
(async () => {
  const out = path.join(__dirname, 'out'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {}), p = await b.newPage();
  p.on('pageerror', e => console.log('PAGE ERROR', e.message));
  await p.goto(url.pathToFileURL(path.join(__dirname, '../../index.html')).href, { waitUntil: 'domcontentloaded' });
  const A = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)), R = n => Array.from({ length: n }, () => A[Math.random() * 94 | 0]).join(''), cases = [];
  for (let i = 0; i < 20; i++) {
    const c = i < 10 ? ['Sample Home Guest', '0O1lI-correct;horse'] : [R(20), R(30)]; cases.push(c);
    await p.selectOption('#font', String(i % 10)); await p.fill('#network', c[0]); await p.fill('#wifi-password', c[1]);
    for (const k of ['get3mf', 'getlight', 'getdark']) { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#' + k)]); await d.saveAs(path.join(out, i + '-' + d.suggestedFilename())); }
  }
  fs.writeFileSync(path.join(out, 'cases.json'), JSON.stringify(cases)); await b.close(); console.log('Generated', cases.length, 'plaques');
})();

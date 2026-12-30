// Makes link-preview pictures for articles whose picture is drawn in the browser (`art:`).
// Facebook, X, iMessage and others do not run scripts, so they need a real picture file.
// Runs after `jekyll build`, on the finished site only. Nothing is added to the repository.
//
//   npm install --no-save playwright-core && node _scripts/make-preview-images.js [_site]
//
// Pages start with the site logo as their preview. A page is changed only once its picture exists,
// so a failure here never leaves a broken preview.
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const { chromium } = require('playwright-core');

const SITE = path.resolve(process.argv[2] || '_site');
const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');
const WIDTH = 1200, HEIGHT = 630;   // the size Facebook, X and LinkedIn show without cropping
const VIEW = 480;                   // drawn at phone width, so the text is large, then enlarged to 1200
const BOX = /<div class="image-watermark">\s*(<div class="article-art"[^>]*><\/div>)/;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const articles = path.join(SITE, 'articles');
const jobs = fs.readdirSync(articles).map(function (slug) {
  const file = path.join(articles, slug, 'index.html');
  if (!fs.existsSync(file)) return null;
  const html = fs.readFileSync(file, 'utf8');
  const box = html.match(BOX);
  return box && { slug, file, html, box: box[1] };
}).filter(Boolean);

function page(job) {
  return '<!DOCTYPE html><html><head><meta charset="utf-8">'
    + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">'
    + '<link rel="stylesheet" href="' + BASE + '/assets/main.css">'
    + '<style>html,body{margin:0}.article-art{width:' + VIEW + 'px;height:252px;border-radius:0}</style></head><body>'
    + job.box + '<script src="' + BASE + '/assets/js/article-art.js"></script></body></html>';
}

const server = http.createServer(function (req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url.startsWith('/__preview/')) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(page(jobs[Number(url.slice(11))]));
  }
  if (BASE && url.startsWith(BASE + '/')) url = url.slice(BASE.length);
  const file = path.join(SITE, path.normalize(url));
  if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

// Point the page at its picture, for every network that reads these tags.
function addTags(job, name, alt) {
  const old = job.html.match(/<meta property="og:image" content="([^"]*)"[^>]*>/);
  if (!old) throw new Error('no og:image tag to replace');
  const url = new URL(old[1]).origin + BASE + '/assets/previews/' + name;
  const text = alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const tags = '<meta property="og:image" content="' + url + '" />\n  <meta property="og:image:width" content="' + WIDTH + '" />\n'
    + '  <meta property="og:image:height" content="' + HEIGHT + '" />\n  <meta property="og:image:alt" content="' + text + '" />\n'
    + '  <meta name="twitter:image" content="' + url + '" />\n  <meta name="twitter:image:alt" content="' + text + '" />';
  const html = job.html
    .replace(/(<meta (?:name|property)="twitter:card" content=")[^"]*"/, '$1summary_large_image"')
    .replace(old[0], function () { return tags; });
  fs.writeFileSync(job.file, html);
}

(async function () {
  console.log(jobs.length + ' drawn pictures');
  if (!jobs.length) return;
  const out = path.join(SITE, 'assets', 'previews');
  fs.mkdirSync(out, { recursive: true });
  await new Promise(function (done) { server.listen(0, '127.0.0.1', done); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  let next = 0, failed = 0, biggest = 0;
  async function worker() {
    const tab = await browser.newPage({ viewport: { width: VIEW, height: 252 }, deviceScaleFactor: WIDTH / VIEW });
    while (next < jobs.length) {
      const n = next++, job = jobs[n];
      try {
        await tab.goto(origin + '/__preview/' + n, { waitUntil: 'load', timeout: 20000 });
        await tab.waitForSelector('.article-art svg', { timeout: 10000 });
        await tab.evaluate(function () { return document.fonts.ready; });
        const wrong = await tab.evaluate(function () { return document.querySelector('.article-art').dataset.art.match(/^(map|seats|bars|timeline|number)$/) && document.querySelector('.art-icon'); });
        if (wrong) throw new Error('the drawing fell back to an icon');
        const alt = await tab.evaluate(function () { return document.querySelector('.article-art').getAttribute('aria-label') || ''; });
        const shot = await tab.screenshot({ type: 'png', clip: { x: 0, y: 0, width: VIEW, height: HEIGHT * VIEW / WIDTH } });
        // The name changes with the picture, because networks keep old previews for a long time.
        const name = job.slug.slice(0, 80) + '-' + crypto.createHash('sha1').update(shot).digest('hex').slice(0, 8) + '.png';
        fs.writeFileSync(path.join(out, name), shot);
        addTags(job, name, alt);
        biggest = Math.max(biggest, shot.length);
      } catch (e) {
        failed++;
        console.error('SKIPPED ' + job.slug + ': ' + e.message.split('\n')[0]);
      }
    }
    await tab.close();
  }
  await Promise.all([1, 2, 3, 4].map(worker));
  await browser.close();
  server.close();
  console.log((jobs.length - failed) + ' preview pictures made, largest ' + Math.round(biggest / 1024) + ' KB, ' + failed + ' skipped');
  if (failed) process.exitCode = 1;
})();

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(HERE, '..', 'public', 'fonts');
const CSS_OUT = path.join(HERE, '..', 'public', 'css', 'fonts.css');
fs.mkdirSync(OUT_DIR, { recursive: true });

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const FAMILIES = [
  {
    name: 'Fraunces',
    css: 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..900;1,9..144,300..900&display=swap',
  },
  {
    name: 'Instrument Sans',
    css: 'https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400..700;1,400..700&display=swap',
  },
];

const main = async () => {
  let css = '';
  for (const family of FAMILIES) {
    const res = await fetch(family.css, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`${family.name}: HTTP ${res.status}`);
    let text = await res.text();

    const urls = [...new Set(text.match(/https:\/\/fonts\.gstatic\.com\/[^)]+/g) || [])];
    for (const url of urls) {
      const ext = url.includes('.woff2') ? 'woff2' : 'woff';
      const tail = url.split('/').slice(-2).join('-').replace(/[^a-z0-9.-]/gi, '');
      const file = `${family.name.toLowerCase().replace(/\s+/g, '-')}-${tail}${tail.endsWith(`.${ext}`) ? '' : `.${ext}`}`;
      const bin = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!bin.ok) throw new Error(`font ${url}: HTTP ${bin.status}`);
      fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(await bin.arrayBuffer()));
      text = text.split(url).join(`/fonts/${file}`);
      console.log('  ·', file);
    }
    css += `/* ${family.name} */\n${text}\n`;
  }
  fs.writeFileSync(CSS_OUT, css);
  console.log(`\n  fonts.css écrit (${(css.length / 1024).toFixed(1)} ko)`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

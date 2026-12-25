import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR = path.resolve('.'); // change to '.' or 'app' if your code isn't inside src/
const I18N_DIR = path.resolve('./lib/i18n');

const TARGETS = [
  { lang: 'th', apiCode: 'th', manualFile: 'th.ts', autoFile: 'th.auto.json' },
  { lang: 'zh', apiCode: 'zh-CN', manualFile: 'zh.ts', autoFile: 'zh.auto.json' },
];

// Matches t('...') or t("...")
const T_REGEX = /\bt\(\s*(['"])((?:\\.|(?!\1).)+)\1/g;

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) files.push(full);
  }
  return files;
}

async function translateText(text, targetLang) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`;
  const res = await fetch(url);
  if (!res.ok) return text;
  const data = await res.json();
  return data?.responseData?.translatedText || text;
}

async function main() {
  // 1. Collect every t('...') string in the project
  const keys = new Set();
  for (const file of walk(SRC_DIR)) {
    const content = fs.readFileSync(file, 'utf8');
    for (const match of content.matchAll(T_REGEX)) {
      keys.add(match[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
    }
  }

  // 2. For each language, translate only what isn't in manual or auto yet
  for (const { lang, apiCode, manualFile, autoFile } of TARGETS) {
    const manualContent = fs.existsSync(path.join(I18N_DIR, manualFile))
      ? fs.readFileSync(path.join(I18N_DIR, manualFile), 'utf8')
      : '';

    const autoPath = path.join(I18N_DIR, autoFile);
    const existingAuto = fs.existsSync(autoPath)
      ? JSON.parse(fs.readFileSync(autoPath, 'utf8'))
      : {};

    let added = 0;
    for (const key of keys) {
      const alreadyManual =
        manualContent.includes(`'${key}'`) || manualContent.includes(`"${key}"`);
      if (alreadyManual || existingAuto[key]) continue;

      existingAuto[key] = await translateText(key, apiCode);
      added++;
      console.log(`[${lang}] + ${key} -> ${existingAuto[key]}`);
    }

    fs.writeFileSync(autoPath, JSON.stringify(existingAuto, null, 2) + '\n');
    console.log(`[${lang}] Done. Added ${added} new translation(s).`);
  }
}

main();
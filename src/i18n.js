// Translations come from the old app's table (126 keys, 15 languages). Missing entries fall back to English.
// The four fun dialects use hand-written labels plus a small word-swap rule set.
import data from './strings.json';

export const NAMES = data.names;
export const DAYS = data.days;
export const FIRST_DIALECT = 11;
const AR = 7, HE = 8;

let lang = 0;
const cache = new Map();

const map = (...kv) => { const m = {}; for (let i = 0; i + 1 < kv.length; i += 2) m[kv[i]] = kv[i + 1]; return m; };
const PIRATE = map('you','ye','your','yer','my','me','yes','aye','hello','ahoy','friend','matey','is','be','are','be','to',"t'",'of',"o'",'for','fer','and',"an'",'nothing','naught','here',"'ere",'files','booty','file','booty','notifications','signals','notification','signal','reminders',"remindin's",'reminder','reminder','delete','scuttle','folder','chest','the',"th'");
const LOL = map('the','teh','you','u','your','ur','are','r','is','iz','have','has','with','wif','please','plz','for','fer','this','dis','that','dat','my','mai','and','n','of','ov','what','wut','files','filez','file','filez','cards','cardz','card','cardz','can','can','no','noes','yes','yus');
const JAM = map('the','di','this','dis','that','dat','them','dem','they','dem','there','deh','with','wid','you','yuh','your','yuh','my','mi','no','nuh','nothing','nuttin','everything','everyting','thing','ting','think','tink','want','waan','going','gwaan');
const SHAKE = map('you','thou','your','thy','yours','thine','are','art','have','hast','do','dost','does','doth','my','mine','hello','hail','yes','aye','no','nay','please','prithee','here','hither','cannot','canst not','files','scrolls','file','scroll','settings','ordinances','notifications','tidings','reminders','remembrances','reminder','remembrance','delete','smite','done',"'tis done");

function dialect(l, en) {
  const m = l === 11 ? PIRATE : l === 12 ? LOL : l === 13 ? JAM : SHAKE;
  let out = en.replace(/[A-Za-z']+/g, (w) => {
    const low = w.toLowerCase();
    let r = m[low];
    if (r == null && low.length > 4 && low.endsWith('ing') && l !== 14) r = low.slice(0, -1) + (l === 12 ? '' : "'");
    if (r == null) return w;
    return /[A-Z]/.test(w[0]) && r.length ? r[0].toUpperCase() + r.slice(1) : r;
  });
  if (l === 12) out = out.toLowerCase();
  if (out.endsWith('.')) out = out.slice(0, -1) + (l === 11 ? ', arr.' : l === 12 ? ' kthx.' : l === 13 ? ', seen.' : ', forsooth.');
  return out;
}

export function setLang(n) {
  lang = Math.max(0, Math.min(NAMES.length - 1, n | 0));
  cache.clear();
  document.documentElement.lang = ['en', 'en-GB', 'es', 'fr', 'id', 'zh-TW', 'zh-CN', 'ar', 'he', 'de', 'nl', 'en', 'en', 'en', 'en'][lang];
  document.documentElement.dir = lang === AR || lang === HE ? 'rtl' : 'ltr';
}

export function t(k) {
  const a = data.t[k];
  if (!a) return k;
  const s = a[lang];
  if (s != null) return s;
  if (lang >= FIRST_DIALECT) {
    const key = lang + '|' + k;
    if (!cache.has(key)) cache.set(key, dialect(lang, a[0]));
    return cache.get(key);
  }
  return a[0];
}

export const fmt = (k, v) => t(k).replace(/%(?:1\$)?s/, v);
export const days = () => DAYS[lang];

// Funny empty-state lines
const BOTH = ['clean as a hospital', 'cleaner than it has any right to be', 'not a single problem', 'suspiciously peaceful around here', 'as empty as your excuses', 'the calm before the academic storm', "you sure you're a student?", 'cleaner than a crime scene', "a little too clean, don't you think?"];
const HOME = ['hmm, it seems like u did finish all ur work... or are u?', 'not even a deadline to worry about'];
const SCHED = ['how suspicious. a schedule this clean, really?', 'did you forget you have school?'];
const pick = (x) => { const all = [...x, ...BOTH]; return all[Math.floor(Math.random() * all.length)]; };
export const phraseHome = () => pick(HOME);
export const phraseSchedule = () => pick(SCHED);

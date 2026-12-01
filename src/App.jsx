import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore, setPrefs, setCards, setOpus, setLabels, syncReminders } from './store';
import { t, setLang, days } from './i18n';
import { Ctx, GlassIcon, Btn, Sheet } from './ui';
import { Glass } from './glass';
import Icon from './Icon';
import { haptic, setHapticPrefs } from './haptics';
import { vt, makeSpring } from './motion';
import { native, Back, isNative } from './native';
import Cards, { FullCard, CardForm } from './pages/Cards';
import Projects, { Editor, WriteForm, importOpus } from './pages/Projects';
import Schedule, { SlotForm } from './pages/Schedule';
import Settings from './pages/Settings';

const TABS = [['cards', 'card', 'cards'], ['projects', 'folder', 'progress'], ['schedule', 'calendar', 'schedule'], ['settings', 'settings', 'settings']];

export default function App() {
  const { prefs } = useStore();
  const [tab, setTab] = useState('cards');
  const [mode, setMode] = useState('');      // '' | delete | move
  const [sheet, setSheet] = useState(null);
  const [conf, setConf] = useState(null);
  const [menu, setMenu] = useState(false);
  const [full, setFull] = useState(null);    // open card id
  const [opus, setOpusId] = useState(null);  // open project id
  const [cat, setCat] = useState(null);      // settings category
  const [day, setDay] = useState(() => { const d = new Date().getDay(); return d === 0 ? 0 : d - 1; });
  const [toastMsg, setToast] = useState('');
  const [, tick] = useState(0);

  // ---------- look: one design (corporate); light/dark, text size, contrast, warmth, battery ----------
  useEffect(() => {
    const r = document.documentElement;
    setLang(prefs.lang);
    r.dataset.theme = prefs.dark ? 'dark' : 'light';
    r.dataset.contrast = prefs.contrast ? '1' : '0';
    r.dataset.battery = prefs.battery ? '1' : '0';
    r.dataset.warm = prefs.warmth ? '1' : '0';
    r.dataset.rm = prefs.reduceMotion ? '1' : '0';
    r.style.setProperty('--fs', prefs.fontPct / 100);
    setHapticPrefs({ on: prefs.haptics, level: 'medium' });
    native.setBars(prefs.dark);
    native.setBattery(prefs.battery);
    tick((x) => x + 1);
  }, [prefs.lang, prefs.dark, prefs.contrast, prefs.battery, prefs.warmth, prefs.reduceMotion, prefs.fontPct, prefs.haptics]);

  useEffect(() => {
    setLabels(() => ({
      remTitle: t('remTitle'), remExam: t('remExam'), remPrep: t('remPrep'),
      chHomework: t('chHomework'), chExam: t('chExam'), chPrep: t('chPrep'), notifs: t('notifs'),
    }));
    syncReminders();
  }, [prefs.lang]);

  // system bar sizes -> CSS variables (edge to edge)
  useEffect(() => {
    const h = native.onInsets((i) => {
      const r = document.documentElement.style;
      r.setProperty('--sat', i.top + 'px'); r.setProperty('--sab', i.bottom + 'px');
      r.setProperty('--sal', i.left + 'px'); r.setProperty('--sar', i.right + 'px');
      r.setProperty('--kb', i.ime + 'px');
    });
    return () => { h && h.then && h.then((x) => x.remove()); };
  }, []);

  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(i); }, []); // "time left" lines

  // ---------- actions ----------
  const go = (fn, key, dir = 'forward', rev = false) => (prefs.reduceMotion ? fn() : vt(dir, fn, key, rev));
  const ui = {
    mode,
    openSheet: (el) => setSheet(el), closeSheet: () => setSheet(null),
    confirm: (yes) => setConf(() => yes),
    toast: (m) => { setToast(m); setTimeout(() => setToast(''), 1800); },
    openCard: (id) => go(() => setFull(id), id),
    openOpus: (id) => setOpusId(id),
  };

  const navTo = useCallback((k) => {
    if (k === tab) { setMode(''); setOpusId(null); setCat(null); return; }
    haptic('nav');
    setTab(k); setMode(''); setMenu(false); setOpusId(null); setCat(null);
  }, [tab]);

  // ---------- back (predictive on Android 13+) ----------
  const top = sheet ? 'sheet' : conf ? 'conf' : menu ? 'menu' : full ? 'full' : opus ? 'opus' : cat ? 'cat' : mode ? 'mode' : null;
  const closeTop = () => {
    if (sheet) setSheet(null);
    else if (conf) setConf(null);
    else if (menu) setMenu(false);
    else if (full) go(() => setFull(null), full, 'back', true);
    else if (opus) setOpusId(null);
    else if (cat) setCat(null);
    else if (mode) setMode('');
  };
  const closeRef = useRef(closeTop);
  closeRef.current = closeTop;
  useEffect(() => { if (isNative) Back.setActive({ active: !!top }).catch(() => {}); document.documentElement.style.setProperty('--bp', 0); }, [top]);
  useEffect(() => {
    if (!isNative) return;
    const subs = [
      Back.addListener('backProgress', (e) => document.documentElement.style.setProperty('--bp', e.progress)),
      Back.addListener('backCancel', () => document.documentElement.style.setProperty('--bp', 0)),
      Back.addListener('backCommit', () => { document.documentElement.style.setProperty('--bp', 0); closeRef.current(); }),
    ];
    return () => subs.forEach((s) => s.then && s.then((x) => x.remove()));
  }, []);

  // ---------- the "..." menu ----------
  const items = tab === 'cards' ? [['add', () => setSheet(<CardForm />)], ['delete', () => setMode('delete')], ['rearrange', () => setMode('move')]]
    : tab === 'projects' ? [['write', () => setSheet(<WriteForm />)], ['import', () => importOpus(ui)], ['delete', () => setMode('delete')], ['rearrange', () => setMode('move')]]
    : tab === 'schedule' ? [['add', () => setSheet(<SlotForm day={day} />)], ['delete', () => setMode('delete')], ['rearrange', () => setMode('move')]]
    : [];
  const hasMenu = items.length > 0 && !opus;

  const title = opus ? '' : cat ? t(cat === 'display' ? 'display' : cat) : t(TABS.find((x) => x[0] === tab)[2]);

  return (
    <Ctx.Provider value={ui}>
      <div className={'app' + (top ? ' has-top' : '')}>
        <header className="top">
          {cat && !opus ? <Btn className="back" onClick={() => setCat(null)}><Icon n="back" size={20} /> {t('back')}</Btn> : null}
          <h1>{title}</h1>
        </header>

        <main className="page">
          {tab === 'cards' && <Cards />}
          {tab === 'projects' && (opus ? <Editor id={opus} onBack={() => setOpusId(null)} /> : <Projects />)}
          {tab === 'schedule' && <Schedule day={day} setDay={setDay} />}
          {tab === 'settings' && <Settings cat={cat} setCat={setCat} />}
          <div className="tail" />
        </main>

        {mode && (
          <div className="modebar">
            <span>{mode === 'delete' ? t('tapDel') : t('tapMove')}</span>
            <Btn variant="fill" onClick={() => setMode('')}>{t('ok')}</Btn>
          </div>
        )}

        <footer className="dock">
          <TabBar tab={tab} onChange={navTo} />
          {hasMenu && <GlassIcon n="more" label={t('more')} onClick={() => setMenu((m) => !m)} className="menu-btn" />}
          {menu && (
            <div className="menu-scrim" onClick={() => setMenu(false)}>
              <Glass r={24} level="thick" className="menu back-top" onClick={(e) => e.stopPropagation()}>
                {items.map(([k, fn]) => <button key={k} onClick={() => { haptic('select'); setMenu(false); fn(); }}>{t(k)}</button>)}
              </Glass>
            </div>
          )}
        </footer>

        {full && <FullCard id={full} onClose={() => go(() => setFull(null), full, 'back', true)} />}
        {sheet}
        {conf && (
          <div className="scrim center" onClick={() => setConf(null)}>
            <Glass r={28} level="thick" className="dialog back-top" onClick={(e) => e.stopPropagation()}>
              <p>{t('confirmDel')}</p>
              <div className="sheet-actions">
                <Btn onClick={() => setConf(null)}>{t('cancel')}</Btn>
                <Btn variant="danger" onClick={() => { const f = conf; setConf(null); haptic('warning'); f(); }}>{t('delete')}</Btn>
              </div>
            </Glass>
          </div>
        )}
        {toastMsg && <div className="toast">{toastMsg}</div>}
      </div>
    </Ctx.Provider>
  );
}

// Floating glass tab bar. Tap, or press and drag: the glass lens follows the finger and snaps to the nearest tab on release.
function TabBar({ tab, onChange }) {
  const box = useRef(), ind = useRef(), sp = useRef(), geo = useRef({ w: 0 });
  const [held, setHeld] = useState(false);
  const idx = TABS.findIndex((x) => x[0] === tab);
  const rtl = () => document.documentElement.dir === 'rtl';
  const pos = (i) => (rtl() ? TABS.length - 1 - i : i);

  const measure = () => { geo.current.w = (box.current.clientWidth - 8) / TABS.length; ind.current.style.width = geo.current.w + 'px'; };
  useEffect(() => {
    measure();
    sp.current = makeSpring(pos(idx) * geo.current.w, (x) => { if (ind.current) ind.current.style.transform = `translateX(${x}px)`; }, { k: 380, z: 0.62 });
    sp.current.snap(pos(idx) * geo.current.w);
    const ro = new ResizeObserver(() => { measure(); sp.current.snap(pos(idx) * geo.current.w); });
    ro.observe(box.current);
    return () => { ro.disconnect(); sp.current.stop(); };
  }, []);
  useEffect(() => { if (!held && sp.current) sp.current.to(pos(idx) * geo.current.w); }, [idx, held]);

  const at = (e) => {
    const r = box.current.getBoundingClientRect(), w = geo.current.w;
    const x = (rtl() ? r.right - e.clientX : e.clientX - r.left) - 4;
    return { x: Math.max(0, Math.min(w * (TABS.length - 1), x - w / 2)), i: Math.max(0, Math.min(TABS.length - 1, Math.floor(x / w))) };
  };
  const last = useRef(-1);
  const dn = (e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); const a = at(e); last.current = a.i; sp.current.to(a.x); };
  const mv = (e) => { if (!held) return; const a = at(e); sp.current.to(a.x); if (a.i !== last.current) { last.current = a.i; haptic('select'); } };
  const up = (e) => { if (!held) return; setHeld(false); const a = at(e); onChange(TABS[a.i][0]); sp.current.to(pos(a.i) * geo.current.w); };

  return (
    <Glass r="pill" level="regular" className="tabs">
      <div ref={box} className="tabs-in" onPointerDown={dn} onPointerMove={mv} onPointerUp={up} onPointerCancel={() => setHeld(false)} role="tablist">
        <div ref={ind} className="ind-wrap"><Glass r="pill" level="interactive" ab={held} className={'ind' + (held ? ' held' : '')} /></div>
        {TABS.map(([k, icon, label]) => (
          <button key={k} role="tab" aria-selected={k === tab} aria-label={t(label)} className={'tab' + (k === tab ? ' on' : '')}
            onClick={(e) => { if (e.detail === 0) onChange(k); /* screen readers / keyboard: no pointer events */ }}><Icon n={icon} size={26} /></button>
        ))}
      </div>
    </Glass>
  );
}

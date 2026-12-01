import { useEffect, useState } from 'react';
import { useStore, setPrefs, VERSION } from '../store';
import { t, NAMES } from '../i18n';
import { useUi, Btn, Row, Panel, Label, Toggle, Slider, Stepper, Seg } from '../ui';
import { native } from '../native';
import Icon from '../Icon';

const REPO = 'https://github.com/sillysamson/Memorius';

// category index: [id, label key, icon]
export const GROUPS = [
  ['grpLook', [['display', 'display', 'sun']]],
  ['grpAlerts', [['notifs', 'notifs', 'bell'], ['reminders', 'reminders', 'clock']]],
  ['grpSystem', [['directory', 'directory', 'folder'], ['language', 'language', 'globe'], ['accessibility', 'accessibility', 'eye']]],
  ['grpMore', [['about', 'about', 'info']]],
];

export default function Settings({ cat, setCat }) {
  if (cat) return <Category id={cat} />;
  return (
    <div className="list">
      {GROUPS.map(([g, items]) => (
        <div key={g}>
          <Label>{t(g)}</Label>
          <Panel>
            {items.map(([id, key, icon]) => (
              <Row key={id} label={<span className="ico"><Icon n={icon} size={22} /> {t(key)}</span>} onClick={() => setCat(id)}>
                <Icon n="next" size={20} />
              </Row>
            ))}
          </Panel>
        </div>
      ))}
    </div>
  );
}

function Category({ id }) {
  const ui = useUi();
  const { prefs: p } = useStore();
  const set = setPrefs;
  const [st, setSt] = useState({ granted: true, exact: true });
  useEffect(() => { if (id === 'notifs' || id === 'reminders') native.status().then(setSt); }, [id]);
  const [hh, mm, ss] = p.time.split(':').map((x) => parseInt(x, 10) || 0);
  const setTime = (h, m, s) => set({ time: [h, m, s].map((x) => String(x).padStart(2, '0')).join(':') });

  const soundName = (k) => (!p[k] ? t('soundDefault') : p[k] === 'silent' ? t('soundSilent') : p[k + 'Name'] || t('soundDefault'));
  const chooseSound = async (key) => {
    const r = await native.pickSound(p[key]);
    if (r && r.uri !== undefined) set({ [key]: r.silent ? 'silent' : r.uri || '', [key + 'Name']: r.title || '', soundRev: p.soundRev + 1 });
  };
  const labels = () => ({ test: t('test'), soundDeadline: t('soundDeadline'), soundGeneral: t('soundGeneral') });

  if (id === 'display') return (
    <div className="list">
      <Label>{t('display')}</Label>
      <Panel>
        <Row label={t('light') + ' / ' + t('dark')}>
          <Seg items={[['l', t('light')], ['d', t('dark')]]} value={p.dark ? 'd' : 'l'} onChange={(v) => set({ dark: v === 'd' })} />
        </Row>
        <Row label={t('warmth')} hint={t('warmthHint')}><Toggle on={p.warmth} label={t('warmth')} onChange={(v) => set({ warmth: v })} /></Row>
        <Row label={t('battery')} hint={t('batteryHint')}><Toggle on={p.battery} label={t('battery')} onChange={(v) => set({ battery: v })} /></Row>
      </Panel>
      <Label>{t('typography')}</Label>
      <Panel>
        <div className="row col">
          <div className="lbl">{t('textSize')} · {p.fontPct}%</div>
          <Slider min={75} max={130} step={5} value={p.fontPct} label={t('textSize')} onChange={(v) => set({ fontPct: v })} />
          <div className="sample">Aa  Memors</div>
        </div>
        <Row label={t('contrast')}><Toggle on={p.contrast} label={t('contrast')} onChange={(v) => set({ contrast: v })} /></Row>
      </Panel>
    </div>
  );

  if (id === 'notifs') return (
    <div className="list">
      <Label>{t('notifPerm')}</Label>
      <Panel>
        <Row label={t('notifPerm')} hint={st.granted ? t('granted') : t('denied')}>
          {!st.granted && <Btn variant="fill" onClick={async () => { await native.requestNotifications(); setTimeout(() => native.status().then(setSt), 800); }}>{t('allow')}</Btn>}
        </Row>
        <Row label={t('openAndroid')} onClick={() => native.openNotifSettings()}><Icon n="next" size={20} /></Row>
      </Panel>
      <Panel>
        {[['soundGeneral', false], ['soundDeadline', true]].map(([k, dl]) => (
          <div className="row col" key={k}>
            <div className="lbl">{t(k)}</div>
            <div className="hint">{soundName(k)}</div>
            <div className="two"><Btn onClick={() => chooseSound(k)}>{t('choose')}</Btn><Btn onClick={() => native.test(dl, labels())}>{t('test')}</Btn></div>
          </div>
        ))}
      </Panel>
    </div>
  );

  if (id === 'reminders') return (
    <div className="list">
      <Label>{t('freq')}</Label>
      <Panel>
        <div className="row col stack">
          {[['off', t('off')], ['due', t('onDue')], ['dx', t('dMinusX')], ['daily', t('daily')]].map(([k, l]) => (
            <button key={k} className={'option' + (p.freq === k ? ' on' : '')} onClick={() => set({ freq: k })}>{l}</button>
          ))}
        </div>
        {p.freq === 'dx' && <Row label={t('daysBefore')}><Stepper value={p.daysBefore} min={1} max={30} label={t('daysBefore')} onChange={(v) => set({ daysBefore: v })} /></Row>}
      </Panel>
      {p.freq !== 'off' && (<>
        <Label>{t('remTime')}</Label>
        <Panel>
          <Row label={t('hour')}><Stepper pad value={hh} min={0} max={23} onChange={(v) => setTime(v, mm, ss)} /></Row>
          <Row label={t('minute')}><Stepper pad value={mm} min={0} max={59} onChange={(v) => setTime(hh, v, ss)} /></Row>
          <Row label={t('second')}><Stepper pad value={ss} min={0} max={59} onChange={(v) => setTime(hh, mm, v)} /></Row>
        </Panel>
        {!st.exact && <Panel><Row label={t('exactHint')}><Btn variant="fill" onClick={() => native.requestExact()}>{t('exactBtn')}</Btn></Row></Panel>}
      </>)}
    </div>
  );

  if (id === 'directory') return (
    <div className="list">
      <Label>{t('storage')}</Label>
      <Panel>
        <Row label={t('storage')} hint={p.folder || '—'} />
        <div className="row"><Btn variant="fill" onClick={async () => { const r = await native.pickFolder(); if (r && r.uri) set({ folder: r.name, folderUri: r.uri }); }}>{t('chooseFolder')}</Btn></div>
      </Panel>
    </div>
  );

  if (id === 'language') return (
    <div className="list">
      <Panel><div className="row col stack">
        {NAMES.map((n, i) => <button key={i} className={'option' + (p.lang === i ? ' on' : '')} onClick={() => set({ lang: i })}>{n}</button>)}
      </div></Panel>
    </div>
  );

  if (id === 'accessibility') return (
    <div className="list">
      <Panel>
        <Row label={t('colorblind')}><Toggle on={p.cb} label={t('colorblind')} onChange={(v) => set({ cb: v })} /></Row>
        <Row label={t('reduceMotion')}><Toggle on={p.reduceMotion} label={t('reduceMotion')} onChange={(v) => set({ reduceMotion: v })} /></Row>
        <Row label={t('haptics')}><Toggle on={p.haptics} label={t('haptics')} onChange={(v) => set({ haptics: v })} /></Row>
      </Panel>
    </div>
  );

  // about
  return (
    <div className="list">
      <div className="about-name">Memors</div>
      <Panel>
        <Row label={t('version')}><b>{VERSION}</b></Row>
        <div className="row col"><div className="hint">{t('repo')}</div><a className="link" href={REPO} onClick={(e) => { e.preventDefault(); native.openUrl(REPO); }}>{REPO}</a></div>
      </Panel>
      <Label>{t('credits')}</Label>
      <Panel>
        <div className="row col"><b>Sillysamson</b><div className="hint">{t('roleDesign')} · {t('roleCode')} · {t('roleIdea')}</div></div>
        <div className="row col"><b>Dina</b><div className="hint">{t('roleIdea')}</div></div>
      </Panel>
    </div>
  );
}

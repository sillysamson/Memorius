import { useEffect, useRef, useState } from 'react';
import { useStore, setCards, dueMillis, move, newId, TYPES } from '../store';
import { t, fmt, phraseHome } from '../i18n';
import { useUi, Btn, Seg, Field, Tag, Empty, COLORS, CB, SYM, Sheet } from '../ui';
import { native } from '../native';
import { haptic } from '../haptics';
import Icon from '../Icon';

export const palette = (cb) => (cb ? CB : COLORS);

export function timeLeft(c) {
  const d = dueMillis(c);
  if (d == null) return t('noDeadline');
  const min = Math.floor((d - Date.now()) / 60000);
  if (min < 0) return t('overdue');
  const dd = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  const s = dd > 0 ? `${dd}${t('unitD')} ${h}${t('unitH')}` : h > 0 ? `${h}${t('unitH')} ${m}${t('unitM')}` : `${Math.max(1, m)}${t('unitM')}`;
  return fmt('left', s);
}
export const fmtDue = (c) => (!c.due ? t('noDeadline') : (c.type === 'prepping' ? t('date') : t('deadline')) + ': ' + c.due);

// the shared card face: used by the list (standby), the preview and the full view
export function CardFace({ c, mode, full, peek, onMove, first, last }) {
  const { prefs } = useStore();
  const col = palette(prefs.cb)[Math.max(0, Math.min(5, c.color))];
  return (
    <div className={'card' + (c.done ? ' done' : '') + (full ? ' full' : '') + (peek ? ' peek' : '')} style={{ '--cc': col }}>
      <i className="bar" />
      <div className="card-in">
        <div className="head">
          {prefs.cb && <span className="sym" aria-hidden="true">{SYM[c.color]}</span>}
          <b className={'subj' + (c.done ? ' strike' : '')}>{c.subject}</b>
          <Tag>{t(c.type)}</Tag>
          {mode === 'move' && (
            <span className="mv">
              <button aria-label={t('moveUp')} disabled={first} onClick={(e) => { e.stopPropagation(); onMove(-1); }}><Icon n="up" size={18} /></button>
              <button aria-label={t('moveDown')} disabled={last} onClick={(e) => { e.stopPropagation(); onMove(1); }}><Icon n="down" size={18} /></button>
            </span>
          )}
        </div>
        {(full || peek) && <div className="due">{fmtDue(c)}</div>}
        {c.note && <div className={'note' + (full || peek ? ' all' : '')}>{c.note}</div>}
        {(peek) && c.files.length > 0 && <div className="due">{c.files.length} · {t('files')}</div>}
        {!full && !peek && <div className="left">{timeLeft(c)}</div>}
        {full && c.files.length > 0 && (
          <ul className="files">{c.files.map((f, i) => <li key={i}>{f.name}</li>)}</ul>
        )}
      </div>
    </div>
  );
}

export default function Cards() {
  const ui = useUi();
  const { cards, prefs } = useStore();
  const [peek, setPeek] = useState(null); // { id, y }
  const hold = useRef(null);

  const list = cards.map((c, i) => [c, i]).reverse(); // newest first
  const noPeek = ui.mode !== '';

  useEffect(() => {
    if (!peek) return;
    const stop = (e) => e.cancelable && e.preventDefault();
    window.addEventListener('touchmove', stop, { passive: false });
    return () => window.removeEventListener('touchmove', stop);
  }, [!!peek]);

  const down = (e, c) => {
    if (noPeek) return;
    const x = e.clientX, y = e.clientY;
    hold.current = { c, x, y, fired: false, timer: setTimeout(() => { hold.current.fired = true; haptic('success'); setPeek({ id: c.id, y }); }, 500) };
  };
  const mv = (e) => {
    const h = hold.current;
    if (!h) return;
    if (h.fired) { setPeek((p) => p && { ...p, y: e.clientY }); return; }
    if (Math.abs(e.clientX - h.x) > 10 || Math.abs(e.clientY - h.y) > 10) { clearTimeout(h.timer); hold.current = null; }
  };
  const up = () => {
    const h = hold.current;
    if (!h) return;
    clearTimeout(h.timer);
    if (h.fired) { setPeek(null); h.swallow = true; setTimeout(() => { hold.current = null; }, 0); } else hold.current = null;
  };
  const click = (c) => {
    if (hold.current && hold.current.fired) return; // the hold already handled this touch
    if (ui.mode === 'delete') ui.confirm(() => setCards((l) => l.filter((x) => x.id !== c.id)));
    else if (ui.mode === '') ui.openCard(c.id);
  };

  if (!cards.length) return <Empty text={phraseHome()} />;
  const pc = peek && cards.find((c) => c.id === peek.id);
  const lower = peek && peek.y < window.innerHeight * 0.5; // finger high -> preview sits low, and the other way round
  return (
    <div className="list">
      {list.map(([c, i], k) => (
        <div key={c.id} data-vt={c.id} className={'item' + (ui.mode === 'delete' ? ' del' : '')}
          onPointerDown={(e) => down(e, c)} onPointerMove={mv} onPointerUp={up} onPointerCancel={up} onClick={() => click(c)}>
          <CardFace c={c} mode={ui.mode} first={i === cards.length - 1} last={i === 0}
            onMove={(d) => setCards((l) => move(l, i, -d))} />
        </div>
      ))}
      {ui.mode === '' && <div className="hint center">{t('holdHint')}</div>}
      {pc && (
        <div className="peek-layer">
          <div className={'peek-slot ' + (lower ? 'low' : 'up')}><CardFace c={pc} peek /></div>
        </div>
      )}
    </div>
  );
}

// ---------- full view ----------
export function FullCard({ id, onClose }) {
  const ui = useUi();
  const { cards } = useStore();
  const c = cards.find((x) => x.id === id);
  if (!c) return null;
  const openFile = () => {
    if (c.files.length === 1) native.openFile(c.files[0].uri);
    else ui.openSheet(<FilePick files={c.files} />);
  };
  return (
    <div className="scrim full-scrim" onClick={onClose}>
      <div className="full-wrap back-top" data-hero onClick={(e) => e.stopPropagation()}>
        <CardFace c={c} full />
        <div className="actions">
          <Btn onClick={() => { onClose(); setTimeout(() => ui.openSheet(<CardForm card={c} />), 60); }}>{t('edit')}</Btn>
          <Btn disabled={!c.files.length} className={c.files.length ? '' : 'dim'} onClick={openFile}>{t('openFile')}</Btn>
          <Btn variant="fill" onClick={() => { haptic('success'); setCards((l) => l.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x))); onClose(); }}>
            {c.done ? t('reopen') : t('finish')}
          </Btn>
        </div>
      </div>
    </div>
  );
}

function FilePick({ files }) {
  const ui = useUi();
  return (
    <Sheet onClose={ui.closeSheet}>
      {files.map((f, i) => <button key={i} className="option" onClick={() => { ui.closeSheet(); native.openFile(f.uri); }}>{f.name}</button>)}
    </Sheet>
  );
}

// ---------- add / edit ----------
export function CardForm({ card }) {
  const ui = useUi();
  const { prefs } = useStore();
  const [f, setF] = useState(() => card ? { ...card, files: [...card.files] } : { subject: '', type: 'homework', due: '', color: 0, note: '', files: [] });
  const [bad, setBad] = useState(false);
  const date = f.due.slice(0, 10), time = f.due.length > 10 ? f.due.slice(11, 16) : '';
  const setDue = (d, tm) => setF((x) => ({ ...x, due: !d ? '' : x.type === 'prepping' ? d : d + ' ' + (tm || '23:59') }));
  const pal = palette(prefs.cb);

  const save = () => {
    if (!f.subject.trim()) { haptic('error'); setBad(true); return; }
    const c = { ...f, subject: f.subject.trim(), id: card ? card.id : newId(), done: card ? card.done : false };
    setCards((l) => (card ? l.map((x) => (x.id === card.id ? c : x)) : [...l, c]));
    haptic('success');
    ui.closeSheet();
  };
  const pick = async () => { const r = await native.pickFiles(); if (r.files && r.files.length) setF((x) => ({ ...x, files: [...x.files, ...r.files] })); };
  const onType = (type) => setF((x) => ({ ...x, type, due: type === 'prepping' ? x.due.slice(0, 10) : x.due }));

  return (
    <Sheet onClose={ui.closeSheet} onSave={save}>
      {card && <h2>{t('editCard')}</h2>}
      <Field label={t('subject')}>
        <input className={'inp' + (bad ? ' bad' : '')} value={f.subject} autoFocus={!card} onChange={(e) => { setBad(false); setF({ ...f, subject: e.target.value }); }} />
      </Field>
      <Seg items={TYPES.map((k) => [k, t(k)])} value={f.type} onChange={onType} />
      <Field label={t('deadline')}>
        <div className="two">
          <input className="inp" type="date" value={date} onChange={(e) => setDue(e.target.value, time || '23:59')} />
          {f.type !== 'prepping' && <input className="inp" type="time" value={time} disabled={!date} onChange={(e) => setDue(date, e.target.value || '23:59')} />}
        </div>
      </Field>
      <Field label={t('color')}>
        <div className="swatches">
          {pal.map((col, i) => (
            <button key={i} className={'sw-col' + (f.color === i ? ' on' : '')} style={{ background: col }} aria-label={t('color') + ' ' + (i + 1)}
              onClick={() => { haptic('select'); setF({ ...f, color: i }); }}>{prefs.cb ? SYM[i] : ''}</button>
          ))}
        </div>
      </Field>
      <Field label={t('note')}><textarea className="inp" rows={3} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      <Field label={t('files')}>
        <button className="drop" onClick={pick}>{t('drop')}</button>
        {f.files.map((x, i) => (
          <div className="frow" key={i}><span>{x.name}</span>
            <button aria-label={t('delete')} onClick={() => setF({ ...f, files: f.files.filter((_, j) => j !== i) })}><Icon n="x" size={18} /></button></div>
        ))}
      </Field>
    </Sheet>
  );
}

import { useState } from 'react';
import { useStore, setSlots, move, newId, todayIdx } from '../store';
import { t, days, phraseSchedule } from '../i18n';
import { useUi, Field, Tag, Empty, Sheet } from '../ui';
import { haptic } from '../haptics';
import Icon from '../Icon';

export default function Schedule({ day, setDay }) {
  const ui = useUi();
  const { slots } = useStore();
  const d = days(), today = todayIdx();
  const mine = slots.map((s, i) => [s, i]).filter(([s]) => s.day === day);
  return (
    <div className="list">
      <div className="days">
        {d.map((name, i) => (
          <button key={i} className={'day' + (i === day ? ' on' : '') + (i === today ? ' today' : '')} onClick={() => { haptic('select'); setDay(i); }}>{name}</button>
        ))}
      </div>
      {!mine.length && <Empty text={phraseSchedule()} />}
      {mine.map(([s, i], k) => (
        <div key={s.id} className={'panel tap' + (ui.mode === 'delete' ? ' del' : '')}
          onClick={() => ui.mode === 'delete' && ui.confirm(() => setSlots((l) => l.filter((x) => x.id !== s.id)))}>
          <div className="head">
            {s.time && <Tag>{s.time}</Tag>}
            <b className="subj">{s.subject}</b>
            {ui.mode === 'move' && (
              <span className="mv">
                <button aria-label={t('moveUp')} disabled={k === 0} onClick={() => setSlots((l) => move(l, i, -1, (a, b) => a.day === b.day))}><Icon n="up" size={18} /></button>
                <button aria-label={t('moveDown')} disabled={k === mine.length - 1} onClick={() => setSlots((l) => move(l, i, 1, (a, b) => a.day === b.day))}><Icon n="down" size={18} /></button>
              </span>
            )}
          </div>
          {s.note && <div className="hint">{s.note}</div>}
        </div>
      ))}
    </div>
  );
}

export function SlotForm({ day }) {
  const ui = useUi();
  const [sel, setSel] = useState(() => { const a = Array(6).fill(false); a[day] = true; return a; });
  const [subject, setSubject] = useState('');
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [bad, setBad] = useState(false);
  const d = days();
  const flip = (i) => {
    if (sel[i] && sel.filter(Boolean).length === 1) return; // at least one day
    haptic('select');
    setSel(sel.map((v, j) => (j === i ? !v : v)));
  };
  const save = () => {
    if (!subject.trim()) { haptic('error'); setBad(true); return; }
    const add = sel.map((on, i) => (on ? { id: newId() + i, day: i, subject: subject.trim(), time, note } : null)).filter(Boolean);
    setSlots((l) => [...l, ...add]);
    haptic('success');
    ui.closeSheet();
  };
  return (
    <Sheet onClose={ui.closeSheet} onSave={save}>
      <div className="days">{d.map((n, i) => <button key={i} className={'day' + (sel[i] ? ' on' : '')} onClick={() => flip(i)}>{n}</button>)}</div>
      <Field label={t('subject')}><input className={'inp' + (bad ? ' bad' : '')} autoFocus value={subject} onChange={(e) => { setBad(false); setSubject(e.target.value); }} /></Field>
      <Field label={t('time')}><input className="inp" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
      <Field label={t('note')}><input className="inp" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Sheet>
  );
}

import { createContext, useContext, useRef, useState } from 'react';
import { Glass } from './glass';
import Icon from './Icon';
import { haptic } from './haptics';
import { t } from './i18n';

export const Ctx = createContext(null);
export const useUi = () => useContext(Ctx);

export const COLORS = ['#F28B82', '#FBBC74', '#F7E26B', '#81C995', '#78B9F2', '#C58AF9'];
export const CB = ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00'];
export const SYM = ['●', '▲', '■', '◆', '★', '✚'];

// capsule button, 48px high (asset guideline); variants: fill | ghost | danger
export function Btn({ children, variant = 'ghost', onClick, disabled, className = '', ...p }) {
  return (
    <button className={`btn ${variant} ${className}`} disabled={disabled} onClick={(e) => { haptic('button'); onClick && onClick(e); }} {...p}>
      {children}
    </button>
  );
}

// round glass icon button (interactive level, magnetic)
export function GlassIcon({ n, label, onClick, size = 56, className = '' }) {
  return (
    <Glass as="button" r="pill" level="interactive" magnetic ab className={'gicon ' + className} style={{ width: size, height: size }}
      aria-label={label} onClick={(e) => { haptic('button'); onClick && onClick(e); }}>
      <Icon n={n} size={24} />
    </Glass>
  );
}

export function Seg({ items, value, onChange }) {
  return (
    <div className="seg" role="radiogroup">
      {items.map(([k, label]) => (
        <button key={k} role="radio" aria-checked={value === k} className={value === k ? 'on' : ''}
          onClick={() => { if (value !== k) { haptic('select'); onChange(k); } }}>{label}</button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }) {
  return (
    <button className="sw" role="switch" aria-checked={on} aria-label={label} data-on={on}
      onClick={() => { haptic('toggle', !on); onChange(!on); }}><i /></button>
  );
}

export function Row({ label, hint, children, onClick }) {
  return (
    <div className={'row' + (onClick ? ' tap' : '')} onClick={onClick}>
      <div className="grow"><div className="lbl">{label}</div>{hint && <div className="hint">{hint}</div>}</div>
      {children}
    </div>
  );
}

export const Panel = ({ children }) => <div className="panel">{children}</div>;
export const Label = ({ children }) => <div className="label">{children}</div>;
export const Field = ({ label, children }) => (<div className="field"><div className="label">{label}</div>{children}</div>);

// stepper: - value +
export function Stepper({ value, min, max, onChange, pad = false, label }) {
  const set = (v) => { v = Math.max(min, Math.min(max, v)); if (v !== value) { haptic('select'); onChange(v); } };
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button aria-label="-" onClick={() => set(value - 1)}><Icon n="minus" size={18} /></button>
      <span>{pad ? String(value).padStart(2, '0') : value}</span>
      <button aria-label="+" onClick={() => set(value + 1)}><Icon n="plus" size={18} /></button>
    </div>
  );
}

// capsule slider; the thumb is a small glass piece
export function Slider({ min = 0, max = 100, step = 1, value, onChange, label }) {
  const ref = useRef();
  const [drag, setDrag] = useState(false);
  const pct = ((value - min) / (max - min)) * 100;
  const at = (e) => {
    const r = ref.current.getBoundingClientRect();
    let f = (e.clientX - r.left) / r.width;
    if (document.documentElement.dir === 'rtl') f = 1 - f;
    const v = Math.round((min + Math.max(0, Math.min(1, f)) * (max - min)) / step) * step;
    if (v !== value) { haptic('slider'); onChange(v); }
  };
  return (
    <div ref={ref} className="slider" data-lock role="slider" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') onChange(Math.min(max, value + step)); if (e.key === 'ArrowLeft') onChange(Math.max(min, value - step)); }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); at(e); }}
      onPointerMove={(e) => drag && at(e)} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}>
      <div className="track"><div className="fill" style={{ width: pct + '%' }} /></div>
      <Glass r="pill" level="thin" ab={drag} className={'thumb' + (drag ? ' held' : '')} style={{ insetInlineStart: `calc(${pct}% - 14px)` }} />
    </div>
  );
}

export function Empty({ text }) { return <div className="empty">{text}</div>; }

export function Tag({ children }) { return <span className="tag">{children}</span>; }

// bottom sheet (thick glass; opaque enough to keep forms readable)
export function Sheet({ children, onClose, onSave, saveLabel }) {
  return (
    <div className="scrim" onClick={onClose}>
      <Glass r={28} level="thick" className="sheet back-top" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="sheet-body">{children}</div>
        {onSave && (
          <div className="sheet-actions">
            <Btn onClick={onClose}>{t('cancel')}</Btn>
            <Btn variant="fill" onClick={onSave}>{saveLabel || t('save')}</Btn>
          </div>
        )}
      </Glass>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useStore, setOpus, move, newId, getState } from '../store';
import { t } from '../i18n';
import { useUi, Btn, Seg, Field, Tag, Empty, Slider, Sheet } from '../ui';
import { native } from '../native';
import { haptic } from '../haptics';
import Icon from '../Icon';

export default function Projects() {
  const ui = useUi();
  const { opus } = useStore();
  if (!opus.length) return <Empty text={t('empty')} />;
  return (
    <div className="list">
      {opus.map((o, i) => (
        <div key={o.id} className={'panel proj tap' + (ui.mode === 'delete' ? ' del' : '')}
          onClick={() => (ui.mode === 'delete' ? ui.confirm(() => setOpus((l) => l.filter((x) => x.id !== o.id))) : ui.mode === '' && ui.openOpus(o.id))}>
          <div className="head">
            <b className="subj">{o.title}</b>
            <Tag>{o.ext.toUpperCase()}</Tag>
            {ui.mode === 'move' && (
              <span className="mv">
                <button aria-label={t('moveUp')} disabled={i === 0} onClick={(e) => { e.stopPropagation(); setOpus((l) => move(l, i, -1)); }}><Icon n="up" size={18} /></button>
                <button aria-label={t('moveDown')} disabled={i === opus.length - 1} onClick={(e) => { e.stopPropagation(); setOpus((l) => move(l, i, 1)); }}><Icon n="down" size={18} /></button>
              </span>
            )}
          </div>
          <div className="bar-track"><div className="bar-fill" style={{ width: o.progress + '%' }} /></div>
          <div className="hint">{o.progress}%</div>
        </div>
      ))}
    </div>
  );
}

// ---------- editor ----------
export function Editor({ id, onBack }) {
  const ui = useUi();
  const { opus } = useStore();
  const o = opus.find((x) => x.id === id);
  if (!o) return null;
  const upd = (patch) => setOpus((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const exp = async (fmt) => {
    const fo = getState().prefs.folderUri;
    let r;
    if (fmt === 'TXT') r = await native.exportFile({ folderUri: fo, name: o.title + '.txt', mime: 'text/plain', as: 'text', text: o.content });
    else if (fmt === 'DOC') r = await native.exportFile({ folderUri: fo, name: o.title + '.doc', mime: 'application/msword', as: 'doc', text: o.content });
    else r = await native.exportFile({ folderUri: fo, name: o.title + '.pdf', mime: 'application/pdf', as: 'pdf', text: o.content });
    ui.toast(r && r.ok ? t('saved') : t('cantRead'));
  };
  return (
    <div className="editor back-top">
      <div className="bar-row">
        <Btn onClick={onBack}><Icon n="back" size={20} /> {t('back')}</Btn>
        <b className="grow ell">{o.title}</b>
      </div>
      <div className="prog-row">
        <Slider value={o.progress} min={0} max={100} step={5} label={t('progress')} onChange={(v) => upd({ progress: v })} />
        <span className="hint pct">{o.progress}%</span>
      </div>
      {o.kind === 'pdf' ? <PdfView o={o} /> : (
        <textarea className="inp doc" value={o.content} onChange={(e) => upd({ content: e.target.value })} />
      )}
      {o.kind === 'pdf'
        ? <Btn onClick={async () => { const r = await native.exportFile({ folderUri: getState().prefs.folderUri, name: o.title + '.pdf', mime: 'application/pdf', as: 'copy', path: o.content }); ui.toast(r && r.ok ? t('saved') : t('cantRead')); }}>{t('download')}</Btn>
        : <div className="three">{['TXT', 'DOC', 'PDF'].map((f) => <Btn key={f} onClick={() => exp(f)}>{f}</Btn>)}</div>}
    </div>
  );
}

function PdfView({ o }) {
  const [pages, setPages] = useState(0);
  const w = Math.round(Math.min(window.innerWidth, 720) * (window.devicePixelRatio || 1));
  useEffect(() => { native.pdfInfo(o.content).then((r) => setPages(r.pages || 0)); }, [o.content]);
  return <div className="pdf">{Array.from({ length: pages }, (_, i) => <PdfPage key={i} path={o.content} i={i} w={w} />)}</div>;
}

// renders a page only when it scrolls close to the screen
function PdfPage({ path, i, w }) {
  const ref = useRef();
  const [src, setSrc] = useState('');
  useEffect(() => {
    const io = new IntersectionObserver(async ([e]) => {
      if (e.isIntersecting && !src) { const r = await native.pdfPage(path, i, w); if (r && r.data) setSrc('data:image/jpeg;base64,' + r.data); }
    }, { rootMargin: '400px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [path]);
  return <div ref={ref} className="pdfpage">{src && <img src={src} alt="" />}</div>;
}

// ---------- add / import ----------
export function WriteForm() {
  const ui = useUi();
  const [title, setTitle] = useState('');
  const [ext, setExt] = useState('txt');
  const [bad, setBad] = useState(false);
  const save = () => {
    if (!title.trim()) { haptic('error'); setBad(true); return; }
    const o = { id: newId(), title: title.trim(), ext, kind: 'text', content: '', progress: 0 };
    setOpus((l) => [...l, o]);
    ui.closeSheet();
    ui.openOpus(o.id);
  };
  return (
    <Sheet onClose={ui.closeSheet} onSave={save}>
      <Field label={t('title')}><input className={'inp' + (bad ? ' bad' : '')} autoFocus value={title} onChange={(e) => { setBad(false); setTitle(e.target.value); }} /></Field>
      <Seg items={[['txt', 'TXT'], ['doc', 'DOC'], ['pdf', 'PDF']]} value={ext} onChange={setExt} />
    </Sheet>
  );
}

export async function importOpus(ui) {
  const r = await native.importDoc();
  if (!r) return;
  if (r.error) { ui.toast(t('cantRead')); return; }
  const o = { id: newId(), title: r.title, ext: r.ext, kind: r.kind, content: r.content, progress: 0 };
  setOpus((l) => [...l, o]);
  ui.openOpus(o.id);
}

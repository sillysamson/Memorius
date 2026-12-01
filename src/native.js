// Thin wrapper over the Kotlin plugin "Memors". In a normal browser (npm run dev) every call is a harmless no-op.
import { Capacitor, registerPlugin } from '@capacitor/core';

const P = registerPlugin('Memors');
export const isNative = Capacitor.isNativePlatform();
const call = async (name, args, fallback) => {
  if (!isNative) return fallback;
  try { return await P[name](args || {}); } catch (e) { return fallback; }
};

export const native = {
  syncReminders: (data) => call('syncReminders', { data: JSON.stringify(data) }),
  status: () => call('status', {}, { granted: true, exact: true }),
  requestNotifications: () => call('requestNotifications'),
  openNotifSettings: () => call('openNotifSettings'),
  requestExact: () => call('requestExact'),
  test: (deadline, labels) => call('test', { deadline, labels }),
  pickFiles: () => call('pickFiles', {}, { files: [] }),
  importDoc: () => call('importDoc', {}, null),
  openFile: (uri) => call('openFile', { uri }),
  exportFile: (a) => call('exportFile', a, { ok: false }),
  pickFolder: () => call('pickFolder', {}, null),
  pickSound: (current) => call('pickSound', { current }, null),
  pdfInfo: (path) => call('pdfInfo', { path }, { pages: 0 }),
  pdfPage: (path, index, width) => call('pdfPage', { path, index, width }, null),
  setBattery: (on) => call('setBattery', { on }),
  setBars: (dark) => call('setBars', { dark }),
  openUrl: (url) => (isNative ? call('openUrl', { url }) : window.open(url, '_blank')),
  onInsets: (fn) => (isNative ? P.addListener('insets', fn) : null),
};
export const Back = registerPlugin('PredictiveBack');

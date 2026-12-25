'use strict';
const fs = require('fs');
const path = require('path');
const DATA = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA, { recursive: true });

const file = (kind) => path.join(DATA, kind + '.json');

function read(kind) {
  try {
    const v = JSON.parse(fs.readFileSync(file(kind), 'utf8'));
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}
function write(kind, val) { fs.writeFileSync(file(kind), JSON.stringify(val, null, 2)); }

module.exports = {
  list: read,
  find: (kind, id) => read(kind).find((x) => x.id === id),
  upsert(kind, item) {
    const all = read(kind);
    const i = all.findIndex((x) => x.id === item.id);
    if (i >= 0) all[i] = item; else all.unshift(item);
    write(kind, all.slice(0, 500));
    return item;
  },
  remove(kind, id) { write(kind, read(kind).filter((x) => x.id !== id)); },
  settings() {
    try { return JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8')); } catch (e) { return {}; }
  },
  saveSettings(s) { fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify(s, null, 2)); },
};

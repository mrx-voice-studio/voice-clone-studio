'use strict';
const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, '..', '..', 'config', 'engines.json');

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

function resolve(force) {
  const cfg = loadConfig();
  const requested = force || process.env.ENGINE || cfg.active || 'mock';
  const p = cfg.providers[requested];
  if (!p) throw new Error('محرك غير معروف في engines.json: ' + requested);

  const requiresKey = p.requiresKey !== false;
  const key = p.apiKeyEnv ? (process.env[p.apiKeyEnv] || '').trim() : '';
  const hasKey = !requiresKey || key.length > 0;
  const name = hasKey ? requested : 'mock';
  const active = cfg.providers[name];

  return {
    name,
    requested,
    fellBack: name !== requested,
    cfg: active,
    key: name === requested ? key : '',
    impl: require('./' + name),
    config: cfg,
  };
}

function publicInfo() {
  const cfg = loadConfig();
  const out = [];
  for (const [name, p] of Object.entries(cfg.providers)) {
    const requiresKey = p.requiresKey !== false;
    const hasKey = !requiresKey || Boolean((process.env[p.apiKeyEnv] || '').trim());
    out.push({
      name,
      label: p.label,
      arabic: p.arabic,
      freeTier: p.freeTier,
      notes: p.notes,
      requiresKey,
      hasKey,
      active: cfg.active === name,
    });
  }
  const r = resolve();
  return {
    activeProvider: r.name,
    requestedProvider: r.requested,
    fellBack: r.fellBack,
    mock: r.name === 'mock',
    maxChars: cfg.output.maxChars,
    defaultFormat: cfg.output.defaultFormat,
    maxCloneSeconds: cfg.output.maxCloneSeconds,
    providers: out,
  };
}

module.exports = { loadConfig, resolve, publicInfo };

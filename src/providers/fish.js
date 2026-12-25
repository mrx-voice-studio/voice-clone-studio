'use strict';
const fs = require('fs');
const path = require('path');

async function readJson(r) {
  const t = await r.text();
  try { return JSON.parse(t); } catch (e) { return { raw: t }; }
}

async function clone({ cfg, key, filePath, name }) {
  const fd = new FormData();
  fd.append('type', 'tts');
  fd.append('title', name || 'my voice');
  fd.append('train_mode', cfg.cloneModel || 'fast');
  fd.append('visibility', 'private');
  fd.append('voices', new Blob([fs.readFileSync(filePath)]), path.basename(filePath) || 'sample.mp3');

  const r = await fetch(cfg.baseUrl + '/model', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key },
    body: fd,
  });
  const j = await readJson(r);
  if (!r.ok) throw new Error('Fish رفض الطلب (' + r.status + '): ' + (j.message || j.raw || ''));
  const id = j.id || j._id || j.model_id || (j.data && j.data.id);
  if (!id) throw new Error('Fish رجّع رد من غير voice id: ' + JSON.stringify(j).slice(0, 200));
  return { voiceId: String(id) };
}

async function speak({ cfg, key, voiceId, text, opts = {} }) {
  const format = 'mp3';
  const d = cfg.ttsDefaults || {};
  const body = {
    text,
    reference_id: voiceId,
    format,
    latency: d.latency || 'normal',
    mp3_bitrate: d.mp3_bitrate || 192,
    top_p: Number.isFinite(Number(d.top_p)) ? Number(d.top_p) : 0.7,
    repetition_penalty: Number.isFinite(Number(d.repetition_penalty)) ? Number(d.repetition_penalty) : 1.2,
  };
  if (d.language) body.language = d.language;
  const temp = Number(opts.temperature);
  if (Number.isFinite(temp)) body.temperature = Math.min(1, Math.max(0, temp));
  const speed = Number(opts.speed);
  if (Number.isFinite(speed) && speed > 0) body.prosody = { speed };
  if (Number.isFinite(Number(opts.volume))) body.prosody = { ...(body.prosody || {}), volume: Number(opts.volume) };

  const r = await fetch(cfg.baseUrl + '/v1/tts', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      model: cfg.model || 's3-pro-free',
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error('Fish TTS فشل (' + r.status + '): ' + t.slice(0, 200));
  }
  return { buffer: Buffer.from(await r.arrayBuffer()), ext: 'mp3' };
}

module.exports = { clone, speak };

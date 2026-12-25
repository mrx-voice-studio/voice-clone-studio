'use strict';
const fs = require('fs');
const path = require('path');

// ملاحظة: مسار الكلون في Cartesia مأخوذ من توثيقهم العام (POST /voices, multipart).
// لو الشكل اتغير، عدّل الدالة دي بس — الباقي مش هيتأثر.
async function clone({ cfg, key, filePath, name }) {
  const fd = new FormData();
  fd.append('name', name || 'my voice');
  fd.append('language', 'ar');
  fd.append('mode', 'instant');
  fd.append('clip', new Blob([fs.readFileSync(filePath)]), path.basename(filePath) || 'sample.mp3');

  const r = await fetch(cfg.baseUrl + '/voices', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Cartesia-Version': cfg.version || '2025-04-16' },
    body: fd,
  });
  const t = await r.text();
  let j = {};
  try { j = JSON.parse(t); } catch (e) { /* ignore */ }
  if (!r.ok || !j.id) throw new Error('Cartesia كلون فشل (' + r.status + '): ' + (j.message || t).toString().slice(0, 220));
  return { voiceId: j.id };
}

async function speak({ cfg, key, voiceId, text, opts = {} }) {
  const speed = Number(opts.speed);
  const body = {
    model_id: cfg.model || 'sonic-3.6',
    transcript: text,
    voice: voiceId,
    language: 'ar',
    output_format: { container: 'mp3', bitrate: 128000, sample_rate: 44100 },
    generation_config: { volume: 1, speed: Number.isFinite(speed) && speed > 0 ? speed : 1 },
  };
  const r = await fetch(cfg.baseUrl + '/tts/bytes', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      'Cartesia-Version': cfg.version || '2025-04-16',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error('Cartesia TTS فشل (' + r.status + '): ' + t.slice(0, 200));
  }
  return { buffer: Buffer.from(await r.arrayBuffer()), ext: 'mp3' };
}

module.exports = { clone, speak };

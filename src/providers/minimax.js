'use strict';
const fs = require('fs');
const path = require('path');

async function clone({ cfg, key, filePath, name }) {
  const fd = new FormData();
  fd.append('purpose', 'voice_clone');
  fd.append('file', new Blob([fs.readFileSync(filePath)]), path.basename(filePath) || 'sample.mp3');

  const up = await fetch(cfg.baseUrl + '/v1/files/upload', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key },
    body: fd,
  });
  const upj = await up.json().catch(() => ({}));
  if (!up.ok || !upj.file || !upj.file.file_id) {
    throw new Error('MiniMax رفض رفع الملف (' + up.status + '): ' + JSON.stringify(upj).slice(0, 200));
  }

  const voiceId = 'vc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const r = await fetch(cfg.baseUrl + '/v1/voice_clone', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_id: upj.file.file_id, voice_id: voiceId }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.base_resp && j.base_resp.status_code && j.base_resp.status_code !== 0)) {
    throw new Error('MiniMax كلون فشل (' + r.status + '): ' + JSON.stringify(j).slice(0, 200));
  }
  return { voiceId: j.voice_id || voiceId };
}

async function speak({ cfg, key, voiceId, text, opts = {} }) {
  const speed = Number(opts.speed);
  const body = {
    model: cfg.model || 'speech-2.8-hd',
    text,
    stream: false,
    language_boost: 'Arabic',
    voice_setting: {
      voice_id: voiceId,
      speed: Number.isFinite(speed) && speed > 0 ? Math.min(2, Math.max(0.5, speed)) : 1,
      vol: 1,
      pitch: 0,
    },
    audio_setting: { sample_rate: 44100, bitrate: 128000, format: 'mp3', channel: 1 },
  };
  const r = await fetch(cfg.baseUrl + '/v1/t2a_v2', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  const code = j.base_resp && j.base_resp.status_code;
  if (!r.ok || (code && code !== 0) || !j.data || !j.data.audio) {
    throw new Error('MiniMax TTS فشل (' + r.status + '): ' + JSON.stringify(j.base_resp || j).slice(0, 200));
  }
  return { buffer: Buffer.from(j.data.audio, 'hex'), ext: 'mp3' };
}

module.exports = { clone, speak };

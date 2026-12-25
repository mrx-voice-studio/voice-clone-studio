'use strict';
const fs = require('fs');
const path = require('path');

async function clone({ cfg, key, filePath, name }) {
  const fd = new FormData();
  fd.append('name', name || 'my voice');
  fd.append('remove_background_noise', 'false');
  fd.append('files[]', new Blob([fs.readFileSync(filePath)]), path.basename(filePath) || 'sample.mp3');

  const r = await fetch(cfg.baseUrl + '/v1/voices/add', {
    method: 'POST',
    headers: { 'xi-api-key': key },
    body: fd,
  });
  const t = await r.text();
  let j = {};
  try { j = JSON.parse(t); } catch (e) { /* ignore */ }
  if (!r.ok) throw new Error('ElevenLabs رفض الطلب (' + r.status + '): ' + (j.detail && (j.detail.message || JSON.stringify(j.detail)) || t).toString().slice(0, 220));
  if (!j.voice_id) throw new Error('ElevenLabs رجّع رد من غير voice_id');
  return { voiceId: j.voice_id, requiresVerification: !!j.requires_verification };
}

async function speak({ cfg, key, voiceId, text, opts = {} }) {
  const model = cfg.model || 'eleven_v4';
  const body = {
    text,
    model_id: model,
    voice_settings: {
      stability: Number.isFinite(Number(opts.stability)) ? Number(opts.stability) : 0.5,
      similarity_boost: 0.85,
      style: 0,
      use_speaker_boost: true,
    },
  };
  const speed = Number(opts.speed);
  if (Number.isFinite(speed) && speed > 0) body.voice_settings.speed = Math.min(1.2, Math.max(0.7, speed));

  const url = cfg.baseUrl + '/v1/text-to-speech/' + encodeURIComponent(voiceId) + '?output_format=mp3_44100_128';
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error('ElevenLabs TTS فشل (' + r.status + '): ' + t.slice(0, 200));
  }
  return { buffer: Buffer.from(await r.arrayBuffer()), ext: 'mp3' };
}

module.exports = { clone, speak };

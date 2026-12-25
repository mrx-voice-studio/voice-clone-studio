'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');

function ff(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (r.status !== 0) {
    const msg = ((r.stderr || '') + (r.error ? ' ' + r.error.message : '')).trim().split('\n').slice(-2).join(' ');
    throw new Error(msg || 'ffmpeg فشل');
  }
  return r;
}

function probeDuration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
  const d = parseFloat((r.stdout || '').trim());
  return Number.isFinite(d) ? d : 0;
}

function extractAudio(input, out) {
  ff(['-y', '-i', input, '-vn', '-ac', '1', '-ar', '44100', '-b:a', '128k', out]);
  if (!fs.existsSync(out) || fs.statSync(out).size < 1024) throw new Error('الملف مافيهوش صوت واضح');
}

function trim(input, out, seconds) {
  ff(['-y', '-i', input, '-t', String(seconds), '-ac', '1', '-ar', '44100', '-b:a', '128k', out]);
}

function toMp3(input, out) {
  ff(['-y', '-i', input, '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '1', out]);
}

function toWav(input, out) {
  ff(['-y', '-i', input, '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', out]);
}

function tone(out, seconds) {
  try {
    ff(['-y', '-f', 'lavfi', '-i', `sine=frequency=196:duration=${seconds}`,
        '-af', 'tremolo=f=5:d=0.85,volume=0.35', '-ar', '44100', '-ac', '1', out]);
  } catch (e) {
    ff(['-y', '-f', 'lavfi', '-i', `sine=frequency=196:duration=${seconds}`, '-af', 'volume=0.3', '-ar', '44100', '-ac', '1', out]);
  }
}

function atempo(input, out, factor) {
  const f = Math.min(2, Math.max(0.5, Number(factor) || 1));
  ff(['-y', '-i', input, '-filter:a', 'atempo=' + f.toFixed(3), '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '1', out]);
}

function concatWithPauses(files, pauses, out) {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-'));
  const pauseList = Array.isArray(pauses) ? pauses : files.map(() => Number(pauses) || 320);
  const lines = [];
  files.forEach((f, i) => {
    lines.push("file '" + f.replace(/'/g, "'\\''") + "'");
    if (i < files.length - 1) {
      const ms = Math.max(0, Number(pauseList[i]) || 320);
      const sil = path.join(dir, 'sil' + i + '.mp3');
      ff(['-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', (ms / 1000).toFixed(2),
          '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '1', sil]);
      lines.push("file '" + sil + "'");
    }
  });
  const listFile = path.join(dir, 'list.txt');
  fs.writeFileSync(listFile, lines.join('\n'));
  ff(['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '1', out]);
  fs.rmSync(dir, { recursive: true, force: true });
}

module.exports = { probeDuration, extractAudio, trim, toWav, toMp3, tone, concatWithPauses, atempo };

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const audio = require('../audio');

// وضع تجريبي: مفيش أي مفتاح، ومفيش كلون حقيقي.
// بيرجّع voice id وهمي، وبيولّد نغمة اختبار بطول تقريبي حسب النص
// عشان التدفق كامل (رفع → كلون → توليد → تحميل → تيليجرام) يتجرب من غير فلوس.
async function clone() {
  return { voiceId: 'mock-' + Math.random().toString(36).slice(2, 10), mock: true };
}

async function speak({ text }) {
  const seconds = Math.min(25, Math.max(1.5, (text || '').length / 13));
  const wav = path.join(os.tmpdir(), 'mock-' + Date.now() + '.wav');
  const mp3 = wav.replace(/\.wav$/, '.mp3');
  audio.tone(wav, seconds.toFixed(2));
  audio.toMp3(wav, mp3);
  const buffer = fs.readFileSync(mp3);
  [wav, mp3].forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* ignore */ } });
  return { buffer, ext: 'mp3', mock: true };
}

module.exports = { clone, speak };

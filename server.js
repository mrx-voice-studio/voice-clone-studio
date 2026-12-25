'use strict';
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

// تحميل .env من غير أي مكتبة خارجية
(function loadEnv() {
  const p = path.join(__dirname, '.env');
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    const v = m[2].trim().replace(/^["']|["']$/g, '');
    if (!process.env[m[1]]) process.env[m[1]] = v;
  }
})();

const audio = require('./src/audio');
const store = require('./src/store');
const providers = require('./src/providers');
const llm = require('./src/llm');

const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const OUTPUTS = path.join(DATA, 'outputs');
const TMP = path.join(DATA, 'tmp');
[DATA, UPLOADS, OUTPUTS, TMP].forEach((d) => fs.mkdirSync(d, { recursive: true }));

const app = express();

const LOGIN_HTML = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>دخول — استوديو الصوت</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:'Cairo',system-ui,sans-serif;color:#e9f7f6;
    background:radial-gradient(900px 520px at 85% -10%,rgba(40,169,255,.25),transparent 60%),
               radial-gradient(700px 420px at 10% 0%,rgba(47,227,164,.20),transparent 55%),
               linear-gradient(180deg,#05171f,#03111a 60%,#04141b);padding:20px}
  .card{width:100%;max-width:380px;background:rgba(255,255,255,.05);border:1px solid rgba(126,255,222,.18);
    border-radius:22px;padding:26px;box-shadow:0 18px 50px -20px rgba(0,0,0,.8)}
  .logo{width:46px;height:46px;border-radius:14px;background:linear-gradient(135deg,#2fe3a4,#0fd6c6 45%,#28a9ff);
    display:grid;place-items:center;color:#03231d;font-size:22px;font-weight:900;margin-bottom:14px}
  h1{margin:0 0 6px;font-size:20px;font-weight:900}
  p{margin:0 0 18px;font-size:12.5px;color:#8fb0b8}
  input{width:100%;font-family:inherit;font-size:15px;padding:13px 14px;border-radius:14px;color:#e9f7f6;
    background:rgba(2,20,26,.6);border:1px solid rgba(126,255,222,.2);margin-bottom:12px}
  input:focus{outline:none;border-color:#2fe3a4;box-shadow:0 0 0 3px rgba(47,227,164,.15)}
  button{width:100%;font-family:inherit;font-size:15px;font-weight:800;color:#03231d;border:none;cursor:pointer;
    padding:14px;border-radius:14px;background:linear-gradient(135deg,#2fe3a4,#0fd6c6 45%,#28a9ff)}
  .err{color:#ffb3b3;font-size:12.5px;margin:10px 0 0;min-height:16px}
</style></head>
<body>
  <form class="card" id="f">
    <div class="logo">♪</div>
    <h1>استوديو الصوت</h1>
    <p>اكتب كلمة السر للدخول</p>
    <input id="p" type="password" placeholder="كلمة السر" autocomplete="current-password" autofocus>
    <button type="submit">دخول</button>
    <div class="err" id="e"></div>
  </form>
<script>
document.getElementById('f').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const e = document.getElementById('e');
  e.textContent = '';
  const r = await fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ password: document.getElementById('p').value }) });
  if (r.ok) location.href = '/';
  else e.textContent = 'الباسورد غلط، جرب تاني.';
});
</script>
</body></html>`;

const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '4mb' }));

/* ---------------- بوابة كلمة السر ---------------- */
const APP_PASSWORD = (process.env.APP_PASSWORD || '').trim();
const crypto2 = require('crypto');
const cookieName = 'vcs_auth';
const tokenFor = (pwd) => crypto2.createHash('sha256').update('vcs|' + pwd).digest('hex');
const AUTH_TOKEN = APP_PASSWORD ? tokenFor(APP_PASSWORD) : '';

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return '';
}

function gate(req, res, next) {
  if (!AUTH_TOKEN) return next();
  if (req.path === '/login' || req.path === '/api/login' || req.path === '/healthz') return next();
  if (readCookie(req, cookieName) === AUTH_TOKEN) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'محتاج تسجيل دخول' });
  return res.redirect('/login');
}

app.get('/login', (req, res) => {
  res.type('html').send(LOGIN_HTML);
});

app.post('/api/login', (req, res) => {
  const pwd = String((req.body && req.body.password) || '');
  if (!AUTH_TOKEN) return res.json({ ok: true });
  if (pwd !== APP_PASSWORD) return res.status(401).json({ error: 'الباسورد غلط' });
  res.setHeader('Set-Cookie', cookieName + '=' + encodeURIComponent(AUTH_TOKEN) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000');
  res.json({ ok: true });
});

app.get('/healthz', (req, res) => res.json({ ok: true }));

app.use(gate);
app.use(express.static(path.join(ROOT, 'public')));
app.use('/media/uploads', express.static(UPLOADS));
app.use('/media/outputs', express.static(OUTPUTS));

const upload = multer({
  dest: TMP,
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const okMime = /^(audio|video)\//.test(file.mimetype || '');
    const okExt = /\.(mp3|wav|m4a|aac|ogg|opus|flac|mp4|mov|webm|mkv|m4v|3gp|amr)$/i.test(file.originalname || '');
    cb(null, okMime || okExt);
  },
});

const rid = (p) => p + '_' + crypto.randomBytes(6).toString('hex');
const fmtDur = (s) => {
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return m + ':' + String(sec).padStart(2, '0');
};

/* ---------------- config ---------------- */
app.get('/api/config', (req, res) => {
  try {
    res.json(providers.publicInfo());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ---------------- تحسين النص (LLM) ---------------- */
app.get('/api/llm', (req, res) => {
  try { res.json(llm.publicLlmInfo()); } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/enhance', async (req, res) => {
  const { text, style } = req.body || {};
  try {
    const out = await llm.enhance(text, { style });
    res.json(out);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

/* ---------------- upload ---------------- */
app.post('/api/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'مفيش ملف. اختار تسجيل صوتي أو فيديو.' });
    const id = rid('up');
    const src = req.file.path;
    const mp3 = path.join(UPLOADS, id + '.mp3');
    audio.extractAudio(src, mp3);
    fs.unlink(src, () => {});
    const duration = audio.probeDuration(mp3);
    const max = providers.loadConfig().output.maxCloneSeconds || 90;
    let clonePath = mp3;
    if (duration > max) {
      clonePath = path.join(UPLOADS, id + '-clone.mp3');
      audio.trim(mp3, clonePath, max);
    }
    const rec = {
      id,
      originalName: req.file.originalname || 'تسجيل',
      url: '/media/uploads/' + path.basename(mp3),
      path: mp3,
      clonePath,
      duration,
      cloneSeconds: Math.min(duration, max),
      trimmed: duration > max,
      createdAt: Date.now(),
    };
    store.upsert('uploads', rec);
    res.json({
      id: rec.id, url: rec.url, duration, durationLabel: fmtDur(duration),
      cloneSeconds: rec.cloneSeconds, trimmed: rec.trimmed, originalName: rec.originalName,
    });
  } catch (e) {
    res.status(500).json({ error: 'مقدرتش أقرا الملف: ' + e.message });
  }
});

/* ---------------- clone ---------------- */
app.post('/api/clone', async (req, res) => {
  const { uploadId, name } = req.body || {};
  const up = store.find('uploads', uploadId);
  if (!up) return res.status(400).json({ error: 'ارفع تسجيل الأول.' });
  let p;
  try {
    p = providers.resolve();
    const label = (name || '').trim() || 'صوتي ' + new Date().toLocaleDateString('ar-EG');
    const out = await p.impl.clone({ cfg: p.cfg, key: p.key, filePath: up.clonePath, name: label });
    const voice = {
      id: rid('v'), voiceId: out.voiceId, provider: p.name, providerLabel: p.cfg.label,
      name: label, uploadId: up.id, mock: !!out.mock, seconds: up.cloneSeconds, createdAt: Date.now(),
    };
    store.upsert('voices', voice);
    res.json(voice);
  } catch (e) {
    res.status(502).json({ error: (p ? p.cfg.label + ': ' : '') + e.message });
  }
});

app.get('/api/voices', (req, res) => res.json({ voices: store.list('voices') }));
app.delete('/api/voices/:id', (req, res) => { store.remove('voices', req.params.id); res.json({ ok: true }); });

/* ---------------- تقسيم النص لمقاطع ---------------- */
function splitSegments(text, maxSegments) {
  let chunks = String(text)
    .split(/(?<=[.!?؟])\s+|\n+/u)
    .map((t) => t.trim())
    .filter(Boolean);
  if (chunks.length <= 2) {
    chunks = String(text).split(/(?<=[.!?؟،,])\s*/u).map((t) => t.trim()).filter(Boolean);
  }
  // دمج المقاطع القصيرة أوي مع اللي جنبها
  for (let i = 0; i < chunks.length - 1 && chunks.length > 1; ) {
    if (chunks[i].length < 12) { chunks.splice(i, 2, chunks[i] + ' ' + chunks[i + 1]); i = Math.max(0, i - 1); }
    else i++;
  }
  while (chunks.length > maxSegments) {
    let bi = 0, best = Infinity;
    for (let i = 0; i < chunks.length - 1; i++) {
      const l = chunks[i].length + chunks[i + 1].length;
      if (l < best) { best = l; bi = i; }
    }
    chunks.splice(bi, 2, chunks[bi] + ' ' + chunks[bi + 1]);
  }
  return chunks.length ? chunks : [String(text)];
}

/* ---------------- generate ---------------- */
app.post('/api/generate', async (req, res) => {
  const { voiceRecordId, text, format } = req.body || {};
  const clean = String(text || '').trim();
  if (!clean) return res.status(400).json({ error: 'اكتب النص الأول.' });
  const voice = store.find('voices', voiceRecordId);
  if (!voice) return res.status(400).json({ error: 'اختار صوت من الأصوات المحفوظة، أو اعمل كلون جديد.' });

  let p;
  try {
    p = providers.resolve();
    const mode = String(req.body.mode || 'single');
    const cfgAll = providers.loadConfig();
    const segCfg = cfgAll.output.segments || {};
    const id = rid('au');

    if (mode === 'segments') {
      const segs = splitSegments(clean, segCfg.maxSegments || 6);
      const speeds = segCfg.speeds || [1];
      const temps = segCfg.temperatures || [0.7];
      const tags = segCfg.tags || [''];
      const files = [];
      const meta = [];
      const pauses = [];
      // s3-pro-free مش بيدعم prosody.speed (المدفوع بس)، فبنعدل السرعة محليًا بـatempo
      const localSpeed = p.name === 'fish' && /free/i.test(String(p.cfg.model || ''));
      for (let i = 0; i < segs.length; i++) {
        const speed = Number(speeds[i % speeds.length]) || 1;
        const temperature = Number(temps[i % temps.length]);
        const tag = tags[i % tags.length] || '';
        const segText = tag ? tag + ' ' + segs[i] : segs[i];
        const out = await p.impl.speak({
          cfg: p.cfg, key: p.key, voiceId: voice.voiceId, text: segText,
          opts: { speed: localSpeed ? 1 : speed, temperature, stability: Number(req.body.stability) },
        });
        let f = path.join(OUTPUTS, id + '-s' + (i + 1) + '.' + (out.ext || 'mp3'));
        fs.writeFileSync(f, out.buffer);
        if (localSpeed && Math.abs(speed - 1) > 0.005) {
          const f2 = path.join(OUTPUTS, id + '-s' + (i + 1) + '-t.mp3');
          audio.atempo(f, f2, speed);
          f = f2;
        }
        files.push(f);
        const end = segs[i].slice(-2);
        pauses.push(/\.\./.test(end) ? 520 : /[.!?؟]$/.test(segs[i]) ? 430 : 280);
        meta.push({ index: i + 1, chars: segs[i].length, speed, temperature, tag, url: '/media/outputs/' + path.basename(f), duration: audio.probeDuration(f) });
      }
      let outPath = files[0];
      let fileName = path.basename(files[0]);
      if (files.length > 1) {
        outPath = path.join(OUTPUTS, id + '.mp3');
        audio.concatWithPauses(files, pauses, outPath);
        fileName = path.basename(outPath);
      }
      const duration = audio.probeDuration(outPath);
      const rec = {
        id, url: '/media/outputs/' + fileName, path: outPath, format: 'mp3',
        duration, durationLabel: fmtDur(duration), provider: p.name, providerLabel: p.cfg.label,
        voiceName: voice.name, chars: clean.length, mode: 'segments', segments: meta,
        mock: false, createdAt: Date.now(),
      };
      store.upsert('outputs', rec);
      return res.json(rec);
    }

    // لو الصوت متعمل على محرك تاني، بنستخدم المحرك الحالي بس بنحاول بنفس الـ id
    const out = await p.impl.speak({
      cfg: p.cfg, key: p.key, voiceId: voice.voiceId, text: clean,
      opts: { speed: Number(req.body.speed) || 1, stability: Number(req.body.stability) },
    });

    const wantWav = String(format || '').toLowerCase() === 'wav';
    let fileName = id + '.' + (out.ext || 'mp3');
    let outPath = path.join(OUTPUTS, fileName);
    fs.writeFileSync(outPath, out.buffer);

    if (wantWav && out.ext !== 'wav') {
      const wavPath = path.join(OUTPUTS, id + '.wav');
      audio.toWav(outPath, wavPath);
      fs.unlink(outPath, () => {});
      outPath = wavPath;
      fileName = id + '.wav';
    }

    const duration = audio.probeDuration(outPath);
    const rec = {
      id, url: '/media/outputs/' + fileName, path: outPath, format: wantWav ? 'wav' : (out.ext || 'mp3'),
      duration, durationLabel: fmtDur(duration), provider: p.name, providerLabel: p.cfg.label,
      voiceName: voice.name, chars: clean.length, mock: !!out.mock, createdAt: Date.now(),
    };
    store.upsert('outputs', rec);
    res.json(rec);
  } catch (e) {
    res.status(502).json({ error: (p ? p.cfg.label + ': ' : '') + e.message });
  }
});

/* ---------------- telegram ---------------- */
app.post('/api/telegram', async (req, res) => {
  const { audioId, caption } = req.body || {};
  const rec = store.find('outputs', audioId);
  if (!rec) return res.status(400).json({ error: 'مفيش صوت مولد تبعته.' });

  const s = store.settings();
  const tg = s.telegram || {};
  const token = process.env.TELEGRAM_BOT_TOKEN || tg.token || '';
  const chatId = process.env.TELEGRAM_CHAT_ID || tg.chatId || '';
  if (!token || !chatId) {
    return res.status(400).json({ error: 'محتاج توكن البوت و chat id. حطهم في الإعدادات تحت أو في .env' });
  }

  try {
    const fd = new FormData();
    fd.append('chat_id', chatId);
    if (caption) fd.append('caption', String(caption).slice(0, 1000));
    fd.append('title', 'صوت من استوديو الصوت');
    fd.append('audio', new Blob([fs.readFileSync(rec.path)]), path.basename(rec.path));

    const r = await fetch('https://api.telegram.org/bot' + token + '/sendAudio', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) {
      return res.status(502).json({ error: 'تيليجرام رفض: ' + (j.description || r.status) });
    }
    res.json({ ok: true, messageId: j.result && j.result.message_id, chat: j.result && j.result.chat && (j.result.chat.username || j.result.chat.title || j.result.chat.id) });
  } catch (e) {
    res.status(502).json({ error: 'مشكلة في الاتصال بتيليجرام: ' + e.message });
  }
});

/* ---------------- settings ---------------- */
app.get('/api/settings', (req, res) => {
  const s = store.settings();
  const tg = s.telegram || {};
  const token = process.env.TELEGRAM_BOT_TOKEN || tg.token || '';
  res.json({
    telegram: {
      chatId: tg.chatId || process.env.TELEGRAM_CHAT_ID || '',
      tokenSet: Boolean(token),
      tokenHint: token ? '••••' + token.slice(-4) : '',
    },
  });
});

app.post('/api/settings', (req, res) => {
  const s = store.settings();
  const { token, chatId } = req.body || {};
  s.telegram = s.telegram || {};
  if (typeof token === 'string' && token.trim()) s.telegram.token = token.trim();
  if (typeof chatId === 'string') s.telegram.chatId = chatId.trim();
  store.saveSettings(s);
  res.json({ ok: true });
});

/* ---------------- demo (للسكرين شوتس والاختبار) ---------------- */
const DEMO_TEXT = 'أهلاً بيك في استوديو الصوت. اكتب أي نص، واختار الصوت اللي عملته، والنص هيتحول لصوت بنفس النبرة، وتقدر تبعته على تيليجرام على طول.';

app.get('/api/demo/latest', (req, res) => {
  const voice = store.list('voices').find((v) => v.mock);
  if (!voice) return res.json({});
  const up = store.find('uploads', voice.uploadId);
  const audio = store.list('outputs').find((a) => a.mock) || null;
  res.json({
    upload: up ? {
      id: up.id, url: up.url, duration: up.duration, durationLabel: fmtDur(up.duration),
      cloneSeconds: up.cloneSeconds, trimmed: !!up.trimmed, originalName: up.originalName,
    } : null,
    voice, audio, text: DEMO_TEXT,
  });
});

app.post('/api/demo/seed', async (req, res) => {
  try {
    const id = rid('up');
    const sample = path.join(UPLOADS, id + '.mp3');
    audio.tone(sample, '6.5');
    const duration = audio.probeDuration(sample);
    const up = {
      id, originalName: 'voice-sample.mp3', url: '/media/uploads/' + path.basename(sample),
      path: sample, clonePath: sample, duration, cloneSeconds: duration, trimmed: false, createdAt: Date.now(),
    };
    store.upsert('uploads', up);

    const p = providers.resolve('mock');
    const out = await p.impl.clone({ filePath: sample, name: 'صوتي (تجريبي)' });
    const voice = {
      id: rid('v'), voiceId: out.voiceId, provider: 'mock', providerLabel: 'وضع تجريبي',
      name: 'صوتي (تجريبي)', uploadId: up.id, mock: true, seconds: duration, createdAt: Date.now(),
    };
    store.upsert('voices', voice);

    const text = DEMO_TEXT;
    const sp = await p.impl.speak({ text });
    const auId = rid('au');
    const outPath = path.join(OUTPUTS, auId + '.' + sp.ext);
    fs.writeFileSync(outPath, sp.buffer);
    const au = {
      id: auId, url: '/media/outputs/' + path.basename(outPath), path: outPath, format: sp.ext,
      duration: audio.probeDuration(outPath), provider: 'mock', providerLabel: 'وضع تجريبي',
      voiceName: voice.name, chars: text.length, mock: true, createdAt: Date.now(),
    };
    au.durationLabel = fmtDur(au.duration);
    store.upsert('outputs', au);

    res.json({ upload: { id: up.id, url: up.url, duration, durationLabel: fmtDur(duration), cloneSeconds: up.cloneSeconds, trimmed: false, originalName: up.originalName }, voice, audio: au, text });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/health', (req, res) => {
  const r = providers.resolve();
  res.json({ ok: true, provider: r.name, requested: r.requested, fellBack: r.fellBack });
});

app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'الملف كبير أوي (الحد 150 ميجا).' });
  res.status(500).json({ error: (err && err.message) || 'خطأ غير متوقع' });
});

app.listen(PORT, () => {
  const r = providers.resolve();
  console.log('استوديو الصوت شغال على http://localhost:' + PORT);
  console.log('المحرك الحالي: ' + r.name + (r.fellBack ? ' (مفيش مفتاح لـ ' + r.requested + '، اتحولنا للوضع التجريبي)' : ''));
});

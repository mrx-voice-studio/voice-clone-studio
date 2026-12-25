'use strict';

const $ = (s) => document.querySelector(s);
const state = { upload: null, voice: null, audio: null, format: 'mp3', maxChars: 5000 };

const toastEl = $('#toast');
let toastTimer;
function toast(msg, isError) {
  toastEl.textContent = msg;
  toastEl.classList.toggle('err', Boolean(isError));
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 5200);
}

async function api(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'خطأ في السيرفر (' + r.status + ')');
  return j;
}

/* ---------------- مشغل الصوت ---------------- */
function fmtTime(s) {
  if (!Number.isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  return m + ':' + String(Math.floor(s % 60)).padStart(2, '0');
}

function wirePlayer(root) {
  const audio = root.querySelector('audio');
  const btn = root.querySelector('.pbtn');
  const track = root.querySelector('.ptrack');
  const fill = root.querySelector('.ptrack i');
  const time = root.querySelector('.ptime');

  const paint = () => {
    const d = audio.duration || 0;
    const pct = d ? (audio.currentTime / d) * 100 : 0;
    fill.style.width = pct + '%';
    time.textContent = fmtTime(audio.currentTime) + (d ? ' / ' + fmtTime(d) : '');
  };
  btn.addEventListener('click', () => {
    if (!audio.src) return;
    if (audio.paused) audio.play().catch(() => {}); else audio.pause();
  });
  audio.addEventListener('play', () => btn.classList.add('playing'));
  audio.addEventListener('pause', () => btn.classList.remove('playing'));
  audio.addEventListener('ended', () => { btn.classList.remove('playing'); audio.currentTime = 0; paint(); });
  audio.addEventListener('timeupdate', paint);
  audio.addEventListener('loadedmetadata', paint);
  track.addEventListener('click', (e) => {
    if (!audio.duration) return;
    const r = track.getBoundingClientRect();
    // الاتجاه من اليمين للشمال
    const ratio = (r.right - e.clientX) / r.width;
    audio.currentTime = Math.min(audio.duration, Math.max(0, ratio * audio.duration));
    paint();
  });
  root._setSrc = (url) => {
    audio.pause();
    audio.src = url;
    fill.style.width = '0%';
    time.textContent = '0:00';
  };
}

function setPlayer(id, url) {
  const root = document.getElementById(id);
  if (root && root._setSrc) root._setSrc(url);
}

/* ---------------- config ---------------- */
async function loadConfig() {
  try {
    const c = await api('/api/config');
    state.maxChars = c.maxChars || 5000;
    const chip = $('#providerChip');
    if (c.mock) {
      chip.textContent = 'وضع تجريبي';
      chip.classList.add('mock');
      chip.title = c.fellBack ? 'مفيش مفتاح لـ ' + c.requestedProvider + ' — شغالين بمحرك الاختبار' : '';
    } else {
      const p = c.providers.find((x) => x.name === c.activeProvider);
      chip.textContent = p ? p.label : c.activeProvider;
    }
    $('#footProvider').textContent = 'المحرك: ' + (c.providers.find((x) => x.name === c.activeProvider) || {}).label;
    $('#count').textContent = '0 / ' + state.maxChars + ' حرف';

    const list = $('#providerList');
    list.innerHTML = '';
    for (const p of c.providers) {
      const el = document.createElement('div');
      el.className = 'provider' + (p.active ? ' active' : '');
      const tag = p.requiresKey
        ? '<span class="tag ' + (p.hasKey ? 'ok' : 'no') + '">' + (p.hasKey ? 'مفتاح موجود' : 'محتاج مفتاح') + '</span>'
        : '<span class="tag ok">بدون مفتاح</span>';
      el.innerHTML =
        '<div style="flex:1;min-width:0">' +
        '<div class="pname">' + p.label + (p.active ? ' · النشط دلوقتي' : '') + '</div>' +
        '<div class="pmeta">' + p.arabic + ' · ' + p.freeTier + '</div>' +
        '</div>' + tag;
      list.appendChild(el);
    }
  } catch (e) {
    toast('مش قادر أقرا إعدادات المحركات: ' + e.message, true);
  }
}

/* ---------------- upload ---------------- */
const drop = $('#drop');
const fileInput = $('#file');

drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') fileInput.click(); });
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) uploadFile(f);
});
fileInput.addEventListener('change', () => { if (fileInput.files[0]) uploadFile(fileInput.files[0]); });

function uploadFile(file) {
  const bar = $('#uploadBar');
  bar.classList.remove('hidden');
  drop.classList.add('busy');

  const fd = new FormData();
  fd.append('file', file, file.name);

  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/upload');
  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) {
      const pct = Math.round((e.loaded / e.total) * 100);
      bar.firstElementChild.style.width = pct + '%';
      bar.firstElementChild.style.animation = 'none';
    }
  };
  xhr.onload = () => {
    bar.classList.add('hidden');
    drop.classList.add('busy');
    drop.classList.remove('busy');
    let j = {};
    try { j = JSON.parse(xhr.responseText); } catch (e) { /* ignore */ }
    if (xhr.status !== 200 || j.error) {
      toast(j.error || 'الرفع فشل', true);
      return;
    }
    state.upload = j;
    $('#uploadInfo').classList.remove('hidden');
    $('#fileName').textContent = j.originalName;
    $('#fileDur').textContent = j.durationLabel;
    setPlayer('previewPlayer', j.url);
    const note = $('#trimNote');
    if (j.trimmed) {
      note.textContent = 'التسجيل طويل — هنستخدم أول ' + Math.round(j.cloneSeconds) + ' ثانية في الكلون (ده بيحسّن النتيجة).';
      note.classList.remove('hidden');
    } else {
      note.classList.add('hidden');
    }
    toast('التسجيل جاهز. دلوقتي اعمل الكلون.');
  };
  xhr.onerror = () => { bar.classList.add('hidden'); toast('مشكلة في الشبكة أثناء الرفع', true); };
  xhr.send(fd);
}

/* ---------------- voices ---------------- */
async function refreshVoices(selectId) {
  const { voices } = await api('/api/voices');
  const box = $('#voices');
  box.innerHTML = '';
  if (!voices.length) return;
  for (const v of voices) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'voice' + (selectId === v.id ? ' on' : '');
    el.innerHTML = '<span class="dot"></span><span>' + v.name + '</span><span class="x">· ' + (v.mock ? 'تجريبي' : v.providerLabel) + '</span>';
    el.addEventListener('click', () => {
      state.voice = v;
      [...box.children].forEach((c) => c.classList.remove('on'));
      el.classList.add('on');
      toast('الصوت المختار: ' + v.name);
    });
    box.appendChild(el);
    if (selectId === v.id) state.voice = v;
  }
}

/* ---------------- clone ---------------- */
$('#cloneBtn').addEventListener('click', async () => {
  if (!state.upload) return toast('ارفع تسجيل الأول.', true);
  const btn = $('#cloneBtn');
  btn.disabled = true;
  btn.textContent = 'بجهز الصوت…';
  try {
    const v = await api('/api/clone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uploadId: state.upload.id, name: $('#voiceName').value }),
    });
    await refreshVoices(v.id);
    toast('تم إنشاء الكلون: ' + v.name + (v.mock ? ' (وضع تجريبي)' : ''));
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'إنشاء الكلون';
  }
});

/* ---------------- text + format + sliders ---------------- */
const textEl = $('#text');
textEl.addEventListener('input', () => {
  const n = textEl.value.length;
  $('#count').textContent = n + ' / ' + state.maxChars + ' حرف';
  if (n > state.maxChars) $('#count').style.color = '#ffb3b3';
  else $('#count').style.color = '';
});

$('#fmtSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  state.format = b.dataset.fmt;
  [...$('#fmtSeg').children].forEach((c) => c.classList.toggle('on', c === b));
});

$('#speed').addEventListener('input', (e) => { $('#speedOut').textContent = Number(e.target.value).toFixed(2).replace(/0$/, '') + '×'; });
$('#stability').addEventListener('input', (e) => { $('#stabOut').textContent = Number(e.target.value).toFixed(2); });

/* ---------------- تحسين النص ---------------- */
const enhanceBtn = $('#enhanceBtn');
const enhancePanel = $('#enhancePanel');

async function loadLlm() {
  try {
    const c = await api('/api/llm');
    enhanceBtn.classList.toggle('hidden', !c.enabled);
    if (c.enabled) {
      const p = c.providers.find((x) => x.name === c.active) || {};
      enhanceBtn.title = 'تحسين النص بواسطة ' + (p.label || c.active);
    }
    state.llm = c;
  } catch (e) { /* ignore */ }
}

enhanceBtn.addEventListener('click', async () => {
  const text = textEl.value.trim();
  if (!text) return toast('اكتب النص الأول.', true);
  enhanceBtn.disabled = true;
  const label = enhanceBtn.textContent;
  enhanceBtn.textContent = 'بحسّن…';
  try {
    const r = await api('/api/enhance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    $('#origText').value = text;
    $('#enhText').value = r.text;
    $('#enhanceMeta').textContent = r.providerLabel + ' · ' + r.originalChars + ' → ' + r.enhancedChars + ' حرف · ' + (r.ms / 1000).toFixed(1) + 'ث';
    enhancePanel.classList.remove('hidden');
    enhancePanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (e) {
    toast(e.message, true);
  } finally {
    enhanceBtn.disabled = false;
    enhanceBtn.textContent = label;
  }
});

$('#useEnhanced').addEventListener('click', () => {
  const v = $('#enhText').value.trim();
  if (!v) return toast('النص المحسّن فاضي.', true);
  textEl.value = v;
  textEl.dispatchEvent(new Event('input'));
  enhancePanel.classList.add('hidden');
  toast('النص المحسن اتحط في المحرر — راجعه وبعدها حوّله لصوت.');
});

$('#discardEnh').addEventListener('click', () => {
  textEl.value = $('#origText').value;
  textEl.dispatchEvent(new Event('input'));
  enhancePanel.classList.add('hidden');
});

/* ---------------- generate ---------------- */
$('#genBtn').addEventListener('click', async () => {
  const text = textEl.value.trim();
  if (!state.voice) return toast('اعمل كلون للصوت أو اختار صوت محفوظ الأول.', true);
  if (!text) return toast('اكتب النص الأول.', true);
  if (text.length > state.maxChars) return toast('النص أطول من ' + state.maxChars + ' حرف — قصّره شوية.', true);

  const btn = $('#genBtn');
  btn.disabled = true;
  btn.textContent = 'بحوّل النص لصوت…';
  try {
    const a = await api('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        voiceRecordId: state.voice.id,
        text,
        format: state.format,
        mode: $('#segMode').checked ? 'segments' : 'single',
        speed: Number($('#speed').value),
        stability: Number($('#stability').value),
      }),
    });
    state.audio = a;
    $('#noResult').classList.add('hidden');
    $('#result').classList.remove('hidden');
    setPlayer('resultPlayer', a.url);
    const dl = $('#dl');
    dl.href = a.url;
    dl.setAttribute('download', 'voice-' + a.id + '.' + a.format);
    const segTxt = a.mode === 'segments' ? ' · ' + (a.segments || []).length + ' مقاطع بنبرة متغيرة' : ' · نبرة واحدة';
    $('#resultMeta').textContent =
      a.format.toUpperCase() + ' · ' + a.durationLabel + ' · ' + a.chars + ' حرف' + segTxt + ' · ' + (a.mock ? 'وضع تجريبي (نغمة اختبار)' : a.providerLabel);
    toast('الصوت جاهز — اسمعه أو نزّله.');
    $('#result').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'حوّل النص لصوتي';
  }
});

/* ---------------- telegram ---------------- */
$('#tgBtn').addEventListener('click', async () => {
  if (!state.audio) return toast('مفيش صوت تبعته.', true);
  const btn = $('#tgBtn');
  btn.disabled = true;
  btn.textContent = 'ببعت…';
  try {
    const r = await api('/api/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioId: state.audio.id, caption: 'صوت من استوديو الصوت' }),
    });
    toast('وصل على تيليجرام ✓');
  } catch (e) {
    toast(e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'ابعت على تيليجرام';
  }
});

/* ---------------- settings ---------------- */
$('#saveTg').addEventListener('click', async () => {
  try {
    await api('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: $('#tgToken').value, chatId: $('#tgChat').value }),
    });
    $('#tgToken').value = '';
    toast('تم الحفظ.');
    loadSettings();
  } catch (e) { toast(e.message, true); }
});

async function loadSettings() {
  try {
    const s = await api('/api/settings');
    $('#tgChat').value = s.telegram.chatId || '';
    $('#tgToken').placeholder = s.telegram.tokenSet ? 'توكن محفوظ ' + s.telegram.tokenHint : 'توكن البوت';
  } catch (e) { /* ignore */ }
}

/* ---------------- demo ---------------- */
async function runDemo() {
  try {
    let d = await api('/api/demo/latest');
    if (!d || !d.voice) d = await api('/api/demo/seed', { method: 'POST' });
    state.upload = d.upload;
    $('#uploadInfo').classList.remove('hidden');
    $('#fileName').textContent = d.upload.originalName;
    $('#fileDur').textContent = d.upload.durationLabel;
    setPlayer('previewPlayer', d.upload.url);
    $('#voiceName').value = d.voice.name;
    await refreshVoices(d.voice.id);
    textEl.value = d.text;
    textEl.dispatchEvent(new Event('input'));
    state.audio = d.audio;
    $('#noResult').classList.add('hidden');
    $('#result').classList.remove('hidden');
    setPlayer('resultPlayer', d.audio.url);
    $('#dl').href = d.audio.url;
    $('#dl').setAttribute('download', 'voice-demo.' + d.audio.format);
    $('#resultMeta').textContent = d.audio.format.toUpperCase() + ' · ' + d.audio.durationLabel + ' · ' + d.audio.chars + ' حرف · وضع تجريبي (نغمة اختبار)';
  } catch (e) {
    toast('الديمو فشل: ' + e.message, true);
  }
}

/* ---------------- boot ---------------- */
(async function boot() {
  document.querySelectorAll('.player').forEach(wirePlayer);
  await loadConfig();
  await refreshVoices();
  await loadSettings();
  await loadLlm();
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) await runDemo();
  if (params.get('demo') === 'full') {
    await new Promise((r) => setTimeout(r, 400));
    $('#enhanceBtn').click();
  }
})();

'use strict';
const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, '..', 'config', 'engines.json');

function loadLlmConfig() {
  const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  return cfg.llm || { active: 'off', providers: {} };
}

function resolveLlm() {
  const cfg = loadLlmConfig();
  const requested = process.env.LLM_PROVIDER || cfg.active || 'off';
  const p = (cfg.providers || {})[requested] || (cfg.providers || {}).off;
  if (!p) return { name: 'off', enabled: false, cfg: {}, key: '', requested };
  const requiresKey = p.requiresKey !== false;
  const key = p.apiKeyEnv ? (process.env[p.apiKeyEnv] || '').trim() : '';
  const enabled = requiresKey ? Boolean(key) : p.style !== 'off';
  return { name: requested, enabled, cfg: p, key, requested, maxChars: cfg.maxChars || 1500 };
}

const SYSTEM = [
  'أنت محرر نصوص عربية متخصص في تحويل النص المكتوب إلى كلام منطوق طبيعي.',
  'المطلوب: خلي النص يبان كأنه حد بيتكلم، مش مقال مكتوب.',
  'القواعد:',
  '- اقسم الجمل الطويلة لجمل قصيرة.',
  '- حط فواصل ووقفات طبيعية (فاصلة، نقطة، نقطة وقف قصيرة) عشان النفس والوقفة.',
  '- استخدم كلمات ربط طبيعية زي: "يعني"، "بس"، "خلاص"، "طب"، "عشان كده" لو مناسب للهجة.',
  '- حافظ على اللهجة الأصلية للنص (مصري يبقى مصري) من غير ما تحولها فصحى ولا عامية زيادة.',
  '- ممنوع تغير المعنى، وممنوع تزود معلومات أو رأي أو تحذير.',
  '- الطول يفضل قريب من الأصل، وأقصى زيادة 25%.',
  '- متكتبش أي شرح ولا مقدمات ولا علامات تنصيص ولا عناوين. اكتب النص النهائي بس.',
].join('\n');

async function enhance(text, opts = {}) {
  const r = resolveLlm();
  if (!r.enabled) throw new Error('مفيش مزود تحسين نص مفعّل (محتاج مفتاح LLM في .env)');

  const clean = String(text || '').trim();
  if (!clean) throw new Error('مفيش نص أحسّنه');
  if (clean.length > (r.maxChars || 1500)) throw new Error('النص أطول من حد التحسين (' + (r.maxChars || 1500) + ' حرف)');

  const style = (opts.style || 'natural').toString();
  const userPrompt = 'النص:\n' + clean + '\n\n' +
    (style === 'short' ? 'خليه أقصر وأسرع في الإيقاع. ' : '') +
    'رجّع النص المحسّن بس.';

  const t0 = Date.now();
  let out = '';

  if (r.cfg.style === 'gemini') {
    // جرب الموديل الأساسي وبعده البدائل لو الموديل مشغول (503) أو الحد اليومي خلص (429)
    const models = [r.cfg.model, ...(r.cfg.fallbackModels || [])].filter(Boolean);
    let lastErr = '';
    for (const m of models) {
      const url = r.cfg.baseUrl + '/models/' + encodeURIComponent(m) + ':generateContent';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': r.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
        signal: AbortSignal.timeout(15000),
      }).catch((e) => ({ ok: false, status: 599, json: async () => ({ error: { message: 'timeout/' + e.name } }) }));
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastErr = 'Gemini (' + m + '): ' + ((j.error && j.error.message) || res.status);
        if ([429, 503, 500, 404, 599, 408, 502].includes(res.status)) continue;
        throw new Error(lastErr);
      }
      const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
      out = parts.map((p) => p.text || '').join('').trim();
      if (out) { r.cfg.model = m; break; }
    }
    if (!out) throw new Error(lastErr || 'Gemini رجع نص فاضي');
  } else {
    const res = await fetch(r.cfg.baseUrl + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + r.key,
        ...(r.name === 'openrouter' ? { 'HTTP-Referer': 'http://localhost:3000', 'X-Title': 'Voice Clone Studio' } : {}),
      },
      body: JSON.stringify({
        model: r.cfg.model,
        temperature: 0.7,
        max_tokens: 1200,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    }).catch((e) => ({ ok: false, status: 599, json: async () => ({ error: { message: 'timeout/' + e.name } }) }));
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(r.cfg.label + ': ' + ((j.error && (j.error.message || j.error)) || res.status));
    out = ((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim();
  }

  out = out.replace(/^```[a-z]*\n?/i, '').replace(/```$/,'').trim();
  if (!out) throw new Error('المزود رجع نص فاضي');

  return { text: out, provider: r.name, providerLabel: r.cfg.label, model: r.cfg.model, ms: Date.now() - t0, originalChars: clean.length, enhancedChars: out.length };
}

function publicLlmInfo() {
  const r = resolveLlm();
  const cfg = loadLlmConfig();
  const list = Object.entries(cfg.providers || {}).map(([name, p]) => {
    const requiresKey = p.requiresKey !== false;
    const hasKey = !requiresKey || Boolean((process.env[p.apiKeyEnv] || '').trim());
    return { name, label: p.label, freeTier: p.freeTier, model: p.model, requiresKey, hasKey, active: cfg.active === name };
  });
  return { enabled: r.enabled, active: r.name, requested: r.requested, maxChars: r.maxChars || 1500, providers: list };
}

module.exports = { enhance, publicLlmInfo, resolveLlm };

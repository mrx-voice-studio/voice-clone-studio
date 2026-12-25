# محركات كلون الصوت — مقارنة (ديسمبر 2026)

كل الأرقام دي من صفحات المحركات الرسمية نفسها، متجمعة 25 ديسمبر 2026. الأسعار بتتغير، فأكّد قبل ما تدفع.

## الجدول

| المحرك | تجربة مجانية | الكلون في المجاني؟ | العربي | أرخص خطة مدفوعة | سعر الـAPI |
|---|---|---|---|---|---|
| **Fish Audio** | 8,000 كريدت/شهر (~7 دقايق) | ✅ آه، الكلون موجود في الخطة المجانية | ✅ عربي أصلي (Tier 1) | Plus: 15$/شهر (11$ سنوي) | 15$ / مليون بايت UTF-8 — وفيه `s3-pro-free` بـ0$ للاختبار |
| **ElevenLabs** | 10,000 كريدت/شهر | ❌ لأ — الكلون الفوري بيبدأ من Starter | ✅ (v4: +90 لغة، v3: 70+) | Starter: 6$/شهر (أول شهر 1$) | 0.04–0.08$ لكل 1000 حرف |
| **MiniMax** | 10 آلاف كريدت في التطبيق (~12 دقيقة HD) | ⚠️ في التطبيق بس، والـAPI كلون بـ1.5$ للصوت | ✅ 40 لغة + `language_boost: Arabic` | Starter: 5$/شهر | HD: 100$ / مليون حرف — Turbo: 60$ |
| **Cartesia** | 20,000 كريدت/شهر (~27 دقيقة) | ❌ لأ — الكلون على خطة مدفوعة | ✅ (من 42 لغة) | Pro: 5$/شهر | بالكريدت |
| ~~**PlayHT / PlayAI**~~ | — | — | — | — | **اتقفل** — ميتا اشترته والخدمة اتوقفت 31 ديسمبر 2025 |

## التكلفة العملية على 1000 حرف عربي

الحرف العربي = 2 بايت UTF-8، فـ1000 حرف عربي ≈ 2000 بايت:

- **Fish Audio**: 2000 × 15$/مليون = **0.03$** لكل 1000 حرف
- **MiniMax HD**: 1000 × 100$/مليون = **0.10$** — وTurbo **0.06$**
- **ElevenLabs**: **0.04–0.08$** لكل 1000 حرف

يعني 10 دقايق كلام (~10 آلاف حرف) تكلّف تقريبًا: Fish 0.30$ · MiniMax Turbo 0.60$ · ElevenLabs 0.40–0.80$.

## التوصية

1. **نبدأ بـFish Audio.** أرخص، والكلون متاح من غير اشتراك (8 آلاف كريدت مجاني كل شهر)، والعربي عندهم لغة أساسية مش لغة إضافية. النموذج `s3-pro-free` مجاني للاختبار والتطوير.
2. **ElevenLabs** لو الجودة هي الأهم ومفيش مشكلة في 6$ شهريًا — أعلى جودة في السوق وكلون فوري على Starter.
3. **MiniMax** لو الاستخدام كبر — أرخص سعر لكل حرف على المدى الطويل وكلون بـ1.5$ للصوت الواحد.
4. **Cartesia** لو عايز زمن استجابة صغير جدًا (بوت بيكلم مباشر) مش تعليق صوتي.

## حاجات مش متأكد منها (اتأكدت منها في التوثيق ومحصلتهاش)

- **Cartesia**: مسار الكلون (`POST /voices`) مأخوذ من التوثيق العام لكن صفحة التوثيق نفسها رجعت فاضية وقت التحقق. الكود مكتوب ومظبوط حسب الشكل المعروف، لكن **مش متجرب بمفتاح**. لو الشكل اتغير، التعديل في `src/providers/cartesia.js` بس.
- **Cartesia**: مصدرين مختلفين على الخطة اللي فيها الكلون (Pro 5$ مقابل Startup 49$). صفحة الأسعار الرسمية بتحط «Instant voice cloning» في Pro.
- **Fish Audio**: صفحة الأسعار بتقول «Commercial use» في الخطة المجانية، لكن مصدر تاني بيقول الاستخدام التجاري محتاج Plus. للاستخدام الشخصي مش مشكلة.
- **أسعار ElevenLabs لكل حرف**: المصدر مجمّع (0.04–0.08$)، مش من جدول رسمي مباشر.

## المصادر

- https://elevenlabs.io/pricing
- https://elevenlabs.io/docs/models
- https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-is-my-voices (الكلون الفوري من Starter وطالع)
- https://elevenlabs.io/docs/help-center/other/what-languages-do-you-support/ (العربي في v4)
- https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits
- https://docs.fish.audio/developer-guide/models-pricing/models/s3-pro (العربي Tier 1 + `s3-pro-free`)
- https://docs.fish.audio/api-reference/endpoint/model/create-model (كلون: POST /model)
- https://fish.audio/pricing
- https://platform.minimax.io/docs/pricing/overview
- https://platform.minimax.io/docs/guides/speech-voice-clone
- https://platform.minimax.io/docs/api-reference/speech-t2a-http
- https://www.cartesia.ai/pricing
- https://docs.cartesia.ai/api-reference/tts/bytes
- https://www.dograh.com/hub/blogs/playai-review و https://mindexa.ai/tools/playht (إغلاق PlayHT)

---

# مزودات تحسين النص (LLM) — ديسمبر 2026

| المزود | كارت؟ | الحدود المجانية | موديلات | ملاحظات |
|---|---|---|---|---|
| **Groq** | لأ | 10 طلب/دقيقة و100 طلب/يوم و200 ألف توكن/يوم لكل موديل | gpt-oss-120b, gpt-oss-20b, Qwen | أسرع استجابة، OpenAI-compatible |
| **Google Gemini (AI Studio)** | لأ | حدود لكل موديل (RPM/TPM/RPD) من لوحة AI Studio، بتتصفر يوميًا بتوقيت المحيط الهادي | gemini-3.5-flash, 3.1-flash-lite, 2.5-flash… | أقوى عربي في المجاني، بس الطبقة المجانية بتستخدم المحتوى لتحسين خدمات جوجل |
| **OpenRouter** | لأ | 20 طلب/دقيقة و50 طلب/يوم على موديلات `:free` (1000/يوم بعد شراء 10 كريدت) | موديلات مفتوحة متنوعة | مفتاح واحد لعدة مزودين |

**الاختيار**: Gemini — لأنه أقوى في العربي/اللهجة المصرية. مع `fallbackModels` عشان لو الموديل الأساسي مشغول يتحول لغيره تلقائيًا.
بدائل: Groq لو عايز سرعة أعلى وحدود أوضح، OpenRouter لو عايز تجرب موديلات كتير بمفتاح واحد.

## مصادر
- https://console.groq.com/docs/rate-limits
- https://ai.google.dev/gemini-api/docs/rate-limits
- https://aistudio.google.com/docs/pricing
- https://openrouter.ai/docs/api-reference/limits
- https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech (باراميترات TTS)

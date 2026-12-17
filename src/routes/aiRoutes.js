const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();
const questionSchema = z.object({ question: z.string().trim().min(2).max(4000) });
const quizSchema = z.object({ topic: z.string().trim().min(2).max(1200), count: z.number().int().min(1).max(10).default(5) });
const editorSchema = z.object({ text: z.string().trim().min(1).max(8000) });

async function generate(systemInstruction, prompt, responseMimeType) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const error = new Error('Gemini API kaliti backend .env faylida sozlanmagan.');
    error.status = 503;
    throw error;
  }
  const model = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 4096, ...(responseMimeType ? { responseMimeType } : {}) }
    }),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error(`Gemini API xatoligi: HTTP ${response.status} ${data.error?.status || ''}`);
    const error = new Error(response.status === 429
      ? 'Gemini so‘rov limiti tugadi. Birozdan so‘ng yana urinib ko‘ring.'
      : response.status === 503
      ? 'Gemini modeli hozir band. Birozdan keyin yana yuboring.'
      : 'Gemini javob qaytara olmadi. API kaliti, model va AI Studio loyihasini tekshiring.');
    error.status = [429, 503].includes(response.status) ? response.status : 502;
    throw error;
  }
  const text = (data.candidates?.[0]?.content?.parts || [])
    .filter((part) => typeof part.text === 'string')
    .map((part) => part.text).join('\n');
  if (!text) {
    const error = new Error('Gemini javobida matn topilmadi. Qayta urinib ko‘ring.');
    error.status = 502;
    throw error;
  }
  return text.trim();
}

router.use(verifyToken, rateLimit({ windowMs: 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false }));

router.post('/socrates', async (req, res, next) => {
  try {
    const parsed = questionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Savolni tekshirib qayta yuboring.' });
    const answer = await generate(
      'You are a patient Socratic tutor for school-age learners. Reply in Uzbek Latin unless the learner writes in another language. Guide with one clear question and small hints; do not simply provide a homework answer. Be accurate, supportive, and age-appropriate.',
      parsed.data.question
    );
    return res.json({ answer, provider: 'Gemini' });
  } catch (error) { return next(error); }
});

router.post('/khwarizmi', async (req, res, next) => {
  try {
    const parsed = questionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Savolni tekshirib qayta yuboring.' });
    const answer = await generate(
      'You are an Uzbek-language mathematics and science tutor inspired by Al-Khwarizmi. Explain correct methods step by step with a concise example. State uncertainty instead of inventing facts. Reply in Uzbek Latin unless asked otherwise.',
      parsed.data.question
    );
    return res.json({ answer, provider: 'Gemini' });
  } catch (error) { return next(error); }
});

router.post('/uzbek-editor', async (req, res, next) => {
  try {
    const parsed = editorSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Matn bo‘sh yoki juda uzun.' });
    const answer = await generate(
      'You are a careful Uzbek editor. Correct spelling, punctuation, and grammar while preserving the original meaning and tone. Return only the corrected text; do not add a preface, explanation, or claims about a score.',
      parsed.data.text
    );
    return res.json({ correctedText: answer, provider: 'Gemini' });
  } catch (error) { return next(error); }
});

router.post('/quiz-generator', async (req, res, next) => {
  try {
    const parsed = quizSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Mavzu yoki savollar sonini tekshiring.' });
    const answer = await generate(
      `Create exactly ${parsed.data.count} age-appropriate school quiz questions in Uzbek Latin about the supplied topic. Return only valid JSON with shape: {"topic":string,"questions":[{"id":number,"question":string,"options":[string,string,string,string],"correctIndex":number,"explanation":string}]}. Each question has exactly four options, correctIndex is 0-3, and explanations are concise. Do not wrap JSON in markdown.`,
      parsed.data.topic,
      'application/json'
    );
    const jsonText = answer.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    let quiz;
    try { quiz = JSON.parse(jsonText); }
    catch {
      const error = new Error('Gemini testni yaroqli JSON ko‘rinishida bermadi. Qayta urinib ko‘ring.');
      error.status = 502;
      throw error;
    }
    const valid = Array.isArray(quiz.questions) && quiz.questions.length === parsed.data.count && quiz.questions.every((item) =>
      typeof item.question === 'string' && Array.isArray(item.options) && item.options.length === 4 &&
      Number.isInteger(item.correctIndex) && item.correctIndex >= 0 && item.correctIndex <= 3 &&
      typeof item.explanation === 'string'
    );
    if (!valid) {
      const error = new Error('Gemini test savollari formati mos kelmadi. Qayta urinib ko‘ring.');
      error.status = 502;
      throw error;
    }
    return res.json({ topic: parsed.data.topic, questions: quiz.questions, provider: 'Gemini' });
  } catch (error) { return next(error); }
});

module.exports = router;

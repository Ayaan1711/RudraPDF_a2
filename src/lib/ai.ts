import type { PdfHandle } from './pdf';
import { getDocumentText } from './pdf';

export interface AISettings {
  endpoint: string;
  model: string;
  apiKey: string;
}
const SETTINGS_KEY = 'openpdf.ai.settings.v1';

export function readAISettings(): AISettings {
  try { return { endpoint: '', model: '', apiKey: '', ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<AISettings> }; }
  catch { return { endpoint: '', model: '', apiKey: '' }; }
}

export function saveAISettings(settings: AISettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function extractiveSummary(doc: PdfHandle, maxSentences = 5): Promise<string> {
  const text = (await getDocumentText(doc)).replace(/\s+/g, ' ').trim();
  if (!text) return 'No selectable text was found. Scanned pages need OCR before they can be summarized.';
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((sentence) => sentence.trim()).filter((sentence) => sentence.length > 30) ?? [];
  if (!sentences.length) return text.slice(0, 900);
  const words = text.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  const stop = new Set(['the', 'and', 'for', 'that', 'with', 'this', 'from', 'was', 'are', 'have', 'has', 'will', 'into', 'its', 'not', 'but', 'you', 'your', 'they', 'their', 'then', 'than', 'when', 'where', 'what', 'which', 'who']);
  const frequencies = new Map<string, number>();
  words.forEach((word) => { if (!stop.has(word)) frequencies.set(word, (frequencies.get(word) ?? 0) + 1); });
  const ranked = sentences.map((sentence, index) => {
    const tokens = sentence.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
    const score = tokens.reduce((sum, word) => sum + (frequencies.get(word) ?? 0), 0) / Math.max(1, tokens.length);
    return { sentence, index, score };
  }).sort((a, b) => b.score - a.score).slice(0, maxSentences).sort((a, b) => a.index - b.index);
  return ranked.map((item) => item.sentence).join(' ');
}

export async function askProvider(doc: PdfHandle, settings: AISettings, question: string): Promise<string> {
  if (!settings.endpoint.trim() || !settings.model.trim() || !settings.apiKey.trim()) throw new Error('Enter an OpenAI-compatible endpoint, model, and API key in AI settings.');
  const text = (await getDocumentText(doc)).slice(0, 100_000);
  if (!text.trim()) throw new Error('No selectable text was found. Scanned pages need OCR first.');
  const response = await fetch(settings.endpoint.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify({ model: settings.model.trim(), messages: [{ role: 'system', content: 'Answer using only the supplied document text. If the answer is absent, say so.' }, { role: 'user', content: `${question}\n\nDocument text:\n${text}` }], temperature: 0.2 }),
  });
  if (!response.ok) throw new Error(`Provider request failed (${response.status}). Check the endpoint, key, and provider CORS support.`);
  const data = await response.json() as { choices?: { message?: { content?: string } }[] };
  const answer = data.choices?.[0]?.message?.content;
  if (!answer) throw new Error('The provider returned no message content.');
  return answer;
}

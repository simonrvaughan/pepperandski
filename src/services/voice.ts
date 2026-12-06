/**
 * Browser speech for navigation (Web Speech API). Lift and piste names can be voiced by a
 * French voice inside an English sentence. iOS Safari plays speech through the current audio
 * route (e.g. Bluetooth headphones) but a web page cannot duck or pause other apps' music;
 * see docs/IOS-NATIVE.md for the native companion plan (AVAudioSession .duckOthers).
 */
import type { Phrase } from './navigation';
import type { VoiceSettings } from '../state/userData';

export const speechAvailable = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function listVoices(): SpeechSynthesisVoice[] {
  if (!speechAvailable()) return [];
  return window.speechSynthesis.getVoices().filter((v) => /^(en-GB|fr-FR|en|fr)/i.test(v.lang));
}
function pickVoice(lang: string, uri: string): SpeechSynthesisVoice | null {
  const voices = speechAvailable() ? window.speechSynthesis.getVoices() : [];
  return voices.find((v) => v.voiceURI === uri && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
    ?? voices.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase())
    ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
    ?? null;
}

/** Speak a phrase. Returns false when speech is unavailable or muted. */
export function speak(p: Phrase, s: VoiceSettings, onEnd?: () => void): boolean {
  if (!s.enabled || !speechAvailable()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  // Merge consecutive parts that use the same voice. "en-FR" reads the English sentence with a
  // French voice as one utterance: English words in a French accent, names pronounced in French.
  const chunks: { text: string; fr: boolean }[] = [];
  for (const part of p.parts) {
    const fr = s.lang !== 'en-GB' || (s.frenchNames && !!part.name);
    const last = chunks[chunks.length - 1];
    if (last && last.fr === fr) last.text += part.text;
    else chunks.push({ text: part.text, fr });
  }
  // never read emoji aloud (e.g. the eagle in "🦅 Eagle Nest")
  for (const c of chunks) c.text = c.text.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/\s{2,}/g, ' ');
  const list = chunks.filter((c) => c.text.trim());
  list.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c.text);
    u.lang = c.fr ? 'fr-FR' : 'en-GB';
    const v = pickVoice(u.lang, c.fr === (s.lang !== 'en-GB') ? s.voiceURI : '');
    if (v) u.voice = v;
    u.volume = Math.max(0, Math.min(1, s.volume));
    u.rate = Math.max(0.6, Math.min(1.4, s.rate));
    if (i === list.length - 1 && onEnd) { u.onend = onEnd; u.onerror = onEnd; }
    synth.speak(u);
  });
  return list.length > 0;
}
export const stopSpeech = () => { if (speechAvailable()) window.speechSynthesis.cancel(); };

/** The language instructions are written in (en-FR is English text with a French voice). */
export const textLang = (lang: VoiceSettings['lang']): 'en-GB' | 'fr-FR' => (lang === 'fr-FR' ? 'fr-FR' : 'en-GB');

/** Sample instruction for "Hear an example" (real Les Menuires names). */
export function examplePhrase(lang: VoiceSettings['lang']) {
  if (lang === 'fr-FR') return { parts: [{ text: 'Dans 150 mètres, prenez le télésiège ' }, { text: 'Bruyères 1', name: true }, { text: '. En haut, tournez à droite et descendez par la piste ' }, { text: 'Montagnette', name: true }, { text: ' jusqu’au télésiège ' }, { text: 'Mont de la Chambre', name: true }, { text: '.' }] };
  return { parts: [{ text: 'In 150 metres, take the ' }, { text: 'Bruyères 1', name: true }, { text: ' chairlift up. At the top, turn right and ski down ' }, { text: 'Montagnette', name: true }, { text: ' to the ' }, { text: 'Mont de la Chambre', name: true }, { text: ' chairlift.' }] };
}

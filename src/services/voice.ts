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
// Apple's "Eloquence" novelty voices (Eddy, Flo, Grandma, …) sound robotic; prefer natural ones.
const ROBOTIC = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy)\b/i;
const NATURAL = /(premium|enhanced|neural|natural|siri|google|online)/i;
const GOOD_NAMES = /^(thomas|audrey|aurélie|aurelie|marie|amélie|amelie|jacques|daniel|serena|kate|arthur|martha|oliver|stephanie|jamie)\b/i;
/** Higher is better: natural/premium voices first, robotic novelty voices last, exact locale preferred. */
export function voiceScore(v: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>, lang: string): number {
  let s = 0;
  const l = v.lang.replace('_', '-').toLowerCase();
  if (l === lang.toLowerCase()) s += 20; else if (l.startsWith(lang.slice(0, 2).toLowerCase())) s += 5; else return -1000;
  if (NATURAL.test(v.name)) s += 40;
  if (GOOD_NAMES.test(v.name)) s += 25;
  if (/^(thomas|audrey|daniel)\b/i.test(v.name)) s += 5; // most natural on Apple devices
  if (/^moira\b/i.test(v.name) && lang.startsWith('en')) s += 60; // Simon's chosen default English voice
  if (ROBOTIC.test(v.name)) s -= 60;
  return s;
}
export function rankedVoices(lang: string): SpeechSynthesisVoice[] {
  if (!speechAvailable()) return [];
  return window.speechSynthesis.getVoices().map((v) => ({ v, s: voiceScore(v, lang) })).filter((x) => x.s > -1000).sort((a, b) => b.s - a.s).map((x) => x.v);
}
function pickVoice(lang: string, uri: string): SpeechSynthesisVoice | null {
  const voices = speechAvailable() ? window.speechSynthesis.getVoices() : [];
  return voices.find((v) => v.voiceURI === uri && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase())) ?? rankedVoices(lang)[0] ?? null;
}

/** Speak a phrase. Returns false when speech is unavailable or muted. */
// iOS Safari garbage-collects utterances that nothing references, so they never play or end.
let queued: SpeechSynthesisUtterance[] = [];
let unlocked = false;
/**
 * iOS only lets a page speak after speech has started inside a tap. Speak a silent utterance on
 * the first touch anywhere so later instructions (fired by GPS, not a tap) can be heard.
 */
export function unlockSpeechOnFirstTap() {
  if (!speechAvailable() || unlocked) return;
  const go = () => {
    if (unlocked) return;
    unlocked = true;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
    window.removeEventListener('touchend', go, true);
    window.removeEventListener('click', go, true);
  };
  window.addEventListener('touchend', go, true);
  window.addEventListener('click', go, true);
}
export function speak(p: Phrase, s: VoiceSettings, onEnd?: () => void, forceVoiceURI?: string): boolean {
  if (!s.enabled || !speechAvailable()) return false;
  const synth = window.speechSynthesis;
  // On iOS, cancel() on an idle synthesiser can swallow the next utterance: only cancel when busy.
  if (synth.speaking || synth.pending) synth.cancel();
  synth.resume();
  queued = [];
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
    const main = c.fr === (s.lang !== 'en-GB');
    const v = pickVoice(u.lang, main ? forceVoiceURI ?? s.voiceURI : '');
    if (v) { u.voice = v; u.lang = v.lang; } // iOS uses lang to choose the voice too
    u.volume = Math.max(0, Math.min(1, s.volume));
    u.rate = Math.max(0.6, Math.min(1.4, s.rate));
    if (i === list.length - 1) {
      const done = () => { queued = []; onEnd?.(); };
      u.onend = done; u.onerror = done;
    }
    queued.push(u);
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

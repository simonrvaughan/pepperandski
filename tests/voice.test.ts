import { describe, expect, it } from 'vitest';
import { examplePhrase, textLang } from '../src/services/voice';
import { phraseText } from '../src/services/navigation';

describe('voice styles', () => {
  it('French-accent English writes English text', () => {
    expect(textLang('en-FR')).toBe('en-GB');
    expect(textLang('fr-FR')).toBe('fr-FR');
  });
  it('example uses real names marked for French pronunciation', () => {
    const p = examplePhrase('en-FR');
    expect(phraseText(p)).toMatch(/^In 150 metres, take the Bruyères 1 chairlift up/);
    expect(p.parts.filter((x) => x.name).map((x) => x.text)).toEqual(['Bruyères 1', 'Montagnette', 'Mont de la Chambre']);
  });
});

import { pickLanguage } from '../speechLanguage';

const supported = ['de-AT', 'de-DE', 'en-AU', 'en-GB', 'en-US', 'fr-CA', 'fr-FR', 'pt-BR'];

describe('pickLanguage', () => {
  it('keeps a locale the recognizer knows', () => {
    expect(pickLanguage('en-GB', supported)).toBe('en-GB');
    expect(pickLanguage('de-AT', supported)).toBe('de-AT');
  });

  it('stays within the language when the region is unknown', () => {
    expect(pickLanguage('en-DE', supported)).toBe('en-US');
    expect(pickLanguage('de-CH', supported)).toBe('de-DE');
    expect(pickLanguage('fr-BE', supported)).toBe('fr-FR');
    expect(pickLanguage('pt-PT', supported)).toBe('pt-BR');
  });

  it('falls back to English for a language the recognizer does not have', () => {
    expect(pickLanguage('ta-IN', supported)).toBe('en-US');
  });

  it('trusts the device when the recognizer lists nothing', () => {
    expect(pickLanguage('ta-IN', [])).toBe('ta-IN');
  });
});

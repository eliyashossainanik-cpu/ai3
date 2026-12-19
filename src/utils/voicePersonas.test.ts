import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VOICE_ID,
  formatTextForNaturalSpeech,
  getVoicePersona,
  resolveVoiceId,
  resolveVoiceQuality,
} from './voicePersonas.ts';

test('resolveVoiceId validates allowed personas and falls back to Zephyr', () => {
  assert.equal(resolveVoiceId('Puck'), 'Puck');
  assert.equal(resolveVoiceId('Charon'), 'Charon');
  assert.equal(resolveVoiceId('unknown_voice'), DEFAULT_VOICE_ID);
  assert.equal(resolveVoiceId(undefined), DEFAULT_VOICE_ID);
});

test('resolveVoiceQuality defaults to studio and accepts lite', () => {
  assert.equal(resolveVoiceQuality('lite'), 'lite');
  assert.equal(resolveVoiceQuality('studio'), 'studio');
  assert.equal(resolveVoiceQuality('other'), 'studio');
});

test('getVoicePersona returns Bengali and English metadata with teaching style prompts', () => {
  const persona = getVoicePersona('Zephyr');
  assert.equal(persona.id, 'Zephyr');
  assert.ok(persona.nameBn.length > 0);
  assert.ok(persona.styleBn.toLowerCase().includes('bengali'));
});

test('formatTextForNaturalSpeech humanizes Bengali symbols, units, and pauses', () => {
  const input = 'তাপমাত্রা 100°C — পানি বাষ্প হয় → মেঘ জমে (প্রায় 10 কিমি উঁচুতে)।';
  const output = formatTextForNaturalSpeech(input, 'bn');
  assert.ok(output.includes('100 ডিগ্রি সেলসিয়াস'));
  assert.ok(output.includes('তারপর'));
  assert.ok(output.includes('কিলোমিটার'));
  assert.ok(!output.includes('→'));
  assert.ok(!output.includes('—'));
});

test('formatTextForNaturalSpeech strips markdown artifacts in English', () => {
  const input = '**Force** = `m*a` → 25 m/s.';
  const output = formatTextForNaturalSpeech(input, 'en');
  assert.ok(!output.includes('**'));
  assert.ok(!output.includes('`'));
  assert.ok(output.includes('then'));
  assert.ok(output.includes('25 meters per second'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { getVoiceShortLabel, VOICE_PERSONAS } from './voicePersonas';
import { shiftChannelPitchOLA } from './voiceAudioShaper';

test('all 5 teacher personas have distinct acoustic profiles and short Bengali labels', () => {
  assert.equal(VOICE_PERSONAS.length, 5);
  const pitches = new Set(VOICE_PERSONAS.map((v) => v.acoustic.pitchSemitones));
  const labelsBn = new Set(VOICE_PERSONAS.map((v) => getVoiceShortLabel(v.id, 'bn')));
  const labelsEn = new Set(VOICE_PERSONAS.map((v) => getVoiceShortLabel(v.id, 'en')));
  assert.equal(pitches.size, 5, 'Every voice persona must have a distinct pitch shift');
  assert.equal(labelsBn.size, 5, 'Every voice persona must have a distinct short Bengali label');
  assert.equal(labelsEn.size, 5, 'Every voice persona must have a distinct short English label');
  assert.equal(getVoiceShortLabel('Charon', 'bn'), 'তানভীর');
  assert.equal(getVoiceShortLabel('Puck', 'bn'), 'রাফি');
});

test('shiftChannelPitchOLA preserves length and outputs finite bounded audio samples', () => {
  const sampleRate = 24000;
  const input = new Float32Array(sampleRate);
  for (let i = 0; i < sampleRate; i++) {
    input[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
  }

  // Deep male shift (Charon ~ -4.4 semitones)
  const lowered = shiftChannelPitchOLA(input, Math.pow(2, -4.4 / 12));
  assert.equal(lowered.length, input.length);
  for (let i = 0; i < lowered.length; i++) {
    assert.ok(Number.isFinite(lowered[i]));
    assert.ok(Math.abs(lowered[i]) <= 1.0);
  }

  // Bright warm shift (Zephyr ~ +1.0 semitones)
  const raised = shiftChannelPitchOLA(input, Math.pow(2, 1.0 / 12));
  assert.equal(raised.length, input.length);
  assert.ok(Number.isFinite(raised[4000]));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_LIVE_SKETCHES } from '../data/sampleSketches.ts';
import { EXTRA_BUILTIN_SKETCHES } from '../data/extraSketches.ts';
import { findCachedLessonMatch, normalizeTopicKey, toCacheSlug } from './topicCache.ts';

test('normalizeTopicKey ignores extra whitespace, casing, and Bengali/English punctuation', () => {
  assert.equal(
    normalizeTopicKey('  স্যাটেলাইট   কীভাবে চলে?! ', 'bn'),
    normalizeTopicKey('স্যাটেলাইট কীভাবে চলে।', 'bn')
  );
  assert.equal(
    normalizeTopicKey('How does PHOTOSYNTHESIS work?', 'en'),
    normalizeTopicKey('how does photosynthesis work!', 'en')
  );
});

test('toCacheSlug generates stable ASCII Firestore-safe document IDs', () => {
  const slug1 = toCacheSlug('স্যাটেলাইট কীভাবে চলে?', 'bn');
  const slug2 = toCacheSlug('স্যাটেলাইট   কীভাবে চলে।', 'bn');
  assert.equal(slug1, slug2);
  assert.match(slug1, /^[a-zA-Z0-9_-]+$/);
  assert.ok(slug1.length >= 6 && slug1.length <= 64);
});

test('findCachedLessonMatch matches sample lessons ignoring punctuation differences', () => {
  const match = findCachedLessonMatch(SAMPLE_LIVE_SKETCHES, 'স্যাটেলাইট কীভাবে চলে', 'bn');
  assert.ok(match);
  assert.equal(match.id, 'satellite-bn');
});

test('findCachedLessonMatch matches reworded Bengali and English questions via fuzzy keywords', () => {
  const rainMatch = findCachedLessonMatch(SAMPLE_LIVE_SKETCHES, 'বৃষ্টি কি এবং কিভাবে তৈরি হয় ব্যাখ্যা করো', 'bn');
  assert.ok(rainMatch);
  assert.equal(rainMatch.id, 'water-cycle-bn');

  const photoMatch = findCachedLessonMatch(SAMPLE_LIVE_SKETCHES, 'explain photosynthesis simply', 'en');
  assert.ok(photoMatch);
  assert.equal(photoMatch.id, 'photosynthesis-en');
});

test('findCachedLessonMatch matches Banglish typo query for Trigonometry', () => {
  const combined = [...SAMPLE_LIVE_SKETCHES, ...EXTRA_BUILTIN_SKETCHES];
  const trig = findCachedLessonMatch(combined, 'amake trigenometry bujhao', 'bn');
  assert.ok(trig);
  assert.equal(trig.id, 'trigonometry-bn');
  assert.equal(trig.steps.length, 4);
});

test('findCachedLessonMatch returns null for unknown prompts or empty input', () => {
  assert.equal(findCachedLessonMatch(SAMPLE_LIVE_SKETCHES, '   ', 'bn'), null);
  assert.equal(findCachedLessonMatch(SAMPLE_LIVE_SKETCHES, 'কোয়ান্টাম কম্পিউটার কীভাবে কাজ করে?', 'bn'), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProgressiveQueries,
  isConversationalPrompt,
  isRelevantWikiHit,
  normalizeBengaliUnicode,
  rankWikiCandidates,
  stripQuestionNoise,
} from './knowledgeFetcher';

test('isConversationalPrompt blocks casual chat phrases', () => {
  assert.equal(isConversationalPrompt('ami ki korbo'), true);
  assert.equal(isConversationalPrompt('amar mon valo nai'), true);
  assert.equal(isConversationalPrompt('tui kemon achis'), true);
  assert.equal(isConversationalPrompt('ki khobor'), true);
  assert.equal(isConversationalPrompt('kemon aso'), true);
  assert.equal(isConversationalPrompt('ami pora shuna korbo'), true);
  assert.equal(isConversationalPrompt('lol cdir bhai'), true);
  assert.equal(isConversationalPrompt('hi'), true);
  assert.equal(isConversationalPrompt('তুমি কে?'), true);
  assert.equal(isConversationalPrompt('ব্ল্যাক হোল কীভাবে কাজ করে?'), false);
  assert.equal(isConversationalPrompt('biman kivabe ure'), false);
});

test('stripQuestionNoise removes Bengali and English filler words', () => {
  assert.equal(stripQuestionNoise('রামধনু কীভাবে তৈরি হয়?'), 'রামধনু');
  assert.equal(stripQuestionNoise('How does water cycle work?'), 'water cycle');
  assert.equal(stripQuestionNoise('কীভাবে ওয়েবসাইট বানাবো?'), 'ওয়েবসাইট');
  assert.equal(stripQuestionNoise('কোষ বিভাজন কাকে বলে ও কত প্রকার?'), 'কোষ বিভাজন');
});

test('normalizeBengaliUnicode unifies decomposed nuqta forms', () => {
  assert.equal(normalizeBengaliUnicode('ওয়েবসাইট'), 'ওয়েবসাইট');
  assert.equal(normalizeBengaliUnicode('বাড়ী'), 'বা\u09A1\u09BCী');
});

test('isRelevantWikiHit rejects unrelated actor and mosque results', () => {
  assert.equal(isRelevantWikiHit('ami ki korbo', 'Niloy Alamgir', 'Bangladeshi actor'), false);
  assert.equal(
    isRelevantWikiHit('h2o ki', 'নাইট্রাস অ্যাসিড', 'নাইট্রাস অ্যাসিড একটি দুর্বল অ্যাসিড'),
    false
  );
  assert.equal(
    isRelevantWikiHit('bus kivabe chole', 'তুও কোতো নান আম্পেক মসজিদ', 'একটি প্রাচীন মসজিদ'),
    false
  );
});

test('isRelevantWikiHit accepts genuinely matching science articles', () => {
  assert.equal(isRelevantWikiHit('রংধনু কীভাবে তৈরি হয়?', 'রংধনু', 'রংধনু হলো আলোর বিচ্ছুরণ'), true);
  assert.equal(isRelevantWikiHit('black hole', 'Black hole', 'A black hole is a region of spacetime'), true);
  assert.equal(isRelevantWikiHit('পানি কী?', 'পানি', 'পানি একটি অজৈব যৌগ'), true);
});

test('rankWikiCandidates prefers exact Wi-Fi over Nest Wifi', () => {
  const ranked = rankWikiCandidates('how does wifi work', [
    { title: 'Nest Wifi', snippet: 'Google Nest Wifi is a line of mesh routers' },
    { title: 'Wi-Fi', snippet: 'Wi-Fi is a family of wireless network protocols' },
  ]);
  assert.equal(ranked[0].title, 'Wi-Fi');
});

test('buildProgressiveQueries breaks multi-word questions into safe fallbacks', () => {
  const q = buildProgressiveQueries('মাইটোকন্ড্রিয়ার গঠন ও কার্যপ্রণালী');
  assert.equal(q[0], 'মাইটোকন্ড্রিয়ার গঠন ও কার্যপ্রণালী');
  assert.ok(q.includes('মাইটোকন্ড্রিয়ার'));
});

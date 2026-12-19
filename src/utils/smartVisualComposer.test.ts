import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKnowledgeSketchLesson,
  buildKnowledgeTutorPayload,
  detectTopicDomain,
  detectVisualProfile,
  splitFactsIntoSentences,
} from './smartVisualComposer';
import { sanitizeLiveSketchLesson } from './liveSketchLogic';

test('detectTopicDomain classifies Bengali and English science topics accurately', () => {
  assert.equal(detectTopicDomain('ব্ল্যাক হোল কীভাবে কাজ করে?'), 'space');
  assert.equal(detectTopicDomain('রামধনু কীভাবে তৈরি হয়?'), 'optics_wave');
  assert.equal(detectTopicDomain('ওহমের সূত্র ও সার্কিট'), 'electricity');
  assert.equal(detectTopicDomain('How does DNA replication work?'), 'biology');
  assert.equal(detectTopicDomain('পরমাণুর গঠন'), 'chemistry');
  assert.equal(detectTopicDomain('ঘূর্ণিঝড় কীভাবে হয়?'), 'earth_weather');
  assert.equal(detectTopicDomain('কম্পিউটার কীভাবে কাজ করে?'), 'tech_ai');
  assert.equal(detectTopicDomain('নিউটনের গতি সূত্র'), 'physics_motion');
});

test('detectTopicDomain avoids false substring matches in Bengali prose', () => {
  assert.equal(
    detectTopicDomain('তুও কোতো নান আম্পেক মসজিদটি একটি প্রাচীন মসজিদ। বলাই বাহুল্য এর কাজের ধরন অনন্য।'),
    'general'
  );
  assert.equal(detectTopicDomain('ami ki korbo'), 'general');
  assert.equal(detectTopicDomain('bus kivabe chole'), 'general');
});

test('splitFactsIntoSentences splits Bengali দাঁড়ি cleanly and drops wiki citations', () => {
  const raw =
    'কৃষ্ণগহ্বর হলো মহাকাশের এমন একটি স্থান[1] যেখান থেকে আলোও বের হতে পারে না। এর মহাকর্ষ বল অত্যন্ত শক্তিশালী। বিজ্ঞানীরা একে ইভেন্ট হরাইজন দিয়ে চিহ্নিত করেন।';
  const facts = splitFactsIntoSentences(raw, 5);
  assert.equal(facts.length, 3);
  assert.equal(facts[0].includes('[1]'), false);
  assert.ok(facts[1].includes('মহাকর্ষ'));
});

test('buildKnowledgeSketchLesson creates a valid 5-step 2D+3D lesson for any random Bengali prompt', () => {
  const lesson = buildKnowledgeSketchLesson({
    question: 'ব্ল্যাক হোল কীভাবে কাজ করে?',
    language: 'bn',
    title: 'কৃষ্ণগহ্বর',
    summaryText:
      'কৃষ্ণগহ্বর মহাকাশের এমন একটি অঞ্চল যেখানে মহাকর্ষ বল অত্যন্ত প্রবল। এর সীমানাকে ঘটনা দিগন্ত বলা হয়।',
    extractText:
      'ঘটনা দিগন্ত পেরিয়ে গেলে আলোসহ কোনো কিছুই আর বাইরে ফিরে আসতে পারে না। বৃহৎ নক্ষত্রের মৃত্যুর ফলে কৃষ্ণগহ্বর সৃষ্টি হয়। চারপাশে গ্যাসের উজ্জ্বল বলয় তৈরি হতে দেখা যায়।',
    sourceUrl: 'https://bn.wikipedia.org/wiki/কৃষ্ণগহ্বর',
  });

  assert.equal(lesson.steps.length, 5);
  assert.equal(lesson.subjectTag, 'মহাকাশ ও পদার্থবিজ্ঞান');
  assert.ok(lesson.steps.every((s) => s.strokes.length >= 2 && Boolean(s.scene3d)));
  assert.ok(lesson.noteBullets.length >= 2);
  assert.ok(lesson.flashcards.length >= 2);

  // Confirm black hole NEVER includes a bogus satellite or sun object!
  for (const step of lesson.steps) {
    const shapes = (step.scene3d?.objects || []).map((o) => o.shape);
    assert.equal(shapes.includes('satellite'), false);
    assert.equal(shapes.includes('sun'), false);
  }
  assert.equal(lesson.formulas[0]?.expression, 'rₛ = 2GM / c²');

  // Confirm it passes the app's strict runtime sanitizer with zero data loss
  const sanitized = sanitizeLiveSketchLesson(lesson, lesson.question, 'bn');
  assert.equal(sanitized.steps.length, 5);
  assert.ok(sanitized.steps[0].scene3d?.backdropColor === '#090D16');
});

test('topic-specific visual profiles never reuse wrong props across topics', () => {
  assert.equal(detectVisualProfile('কৃষ্ণগহ্বর'), 'black_hole');
  assert.equal(detectVisualProfile('ফোন দিয়ে পিসি কন্ট্রোল'), 'remote_desktop');
  assert.equal(detectVisualProfile('পিথাগোরাসের উপপাদ্য'), 'geometry_pythagoras');
  assert.equal(detectVisualProfile('সোলার প্যানেল কীভাবে বিদ্যুৎ তৈরি করে?'), 'solar_panel_tech');

  const dna = buildKnowledgeSketchLesson({ question: 'DNA কীভাবে কাজ করে?', language: 'bn', title: 'ডিএনএ' });
  const cell = buildKnowledgeSketchLesson({ question: 'কোষ বিভাজন', language: 'bn', title: 'কোষ বিভাজন' });
  const heart = buildKnowledgeSketchLesson({ question: 'হৃৎপিণ্ড কীভাবে কাজ করে?', language: 'bn', title: 'হৃৎপিণ্ড' });
  for (const l of [dna, cell, heart]) {
    for (const s of l.steps) {
      assert.equal((s.scene3d?.objects || []).some((o) => o.shape === 'leaf'), false);
    }
  }

  const newton = buildKnowledgeSketchLesson({ question: 'নিউটনের গতির দ্বিতীয় সূত্র', language: 'bn', title: 'নিউটনের গতিসূত্র' });
  for (const s of newton.steps) {
    assert.equal((s.scene3d?.objects || []).some((o) => o.shape === 'rocket'), false);
  }

  const rd = buildKnowledgeSketchLesson({ question: 'ফোন দিয়ে পিসি কন্ট্রোল', language: 'bn', title: 'Remote desktop software' });
  for (const s of rd.steps) {
    assert.equal((s.scene3d?.objects || []).some((o) => o.shape === 'satellite' || o.shape === 'sun'), false);
  }
});

test('buildKnowledgeTutorPayload builds structured board commands and notes', () => {
  const payload = buildKnowledgeTutorPayload({
    question: 'How does a rainbow form?',
    language: 'en',
    title: 'Rainbow',
    summaryText: 'A rainbow is caused by reflection, refraction and dispersion of light in water droplets.',
  });
  assert.equal(payload.provider, 'knowledge');
  assert.ok(payload.boardCommands.length >= 4);
  assert.ok(payload.reply.includes('Rainbow') || payload.reply.includes('reflection'));
});

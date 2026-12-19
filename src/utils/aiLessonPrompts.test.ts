import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLiveSketchSystemPrompt,
  extractJsonObject,
  isValidLiveSketchPayload,
} from './aiLessonPrompts';

test('extractJsonObject parses raw JSON, markdown fenced JSON, and prose-wrapped JSON', () => {
  assert.deepEqual(extractJsonObject('{"title":"Bus","ok":true}'), { title: 'Bus', ok: true });
  assert.deepEqual(
    extractJsonObject('Here is the lesson:\n```json\n{"title":"Trigonometry","steps":[1,2]}\n```\nHope it helps!'),
    { title: 'Trigonometry', steps: [1, 2] }
  );
  assert.deepEqual(
    extractJsonObject('Sure! {"a":1,"b":[2,3,],} Done.'),
    { a: 1, b: [2, 3] }
  );
  assert.equal(extractJsonObject('not json at all'), null);
});

test('isValidLiveSketchPayload accepts genuine multi-step lessons and rejects empty/broken payloads', () => {
  const good = {
    title: 'বাস কীভাবে চলে?',
    steps: [
      { id: 's1', stepTitle: 'ইঞ্জিন', strokes: [{ id: 'a', kind: 'rect', color: '#1D4ED8' }] },
      { id: 's2', stepTitle: 'চাকা', strokes: [{ id: 'b', kind: 'circle', color: '#B45309' }] },
    ],
  };
  assert.equal(isValidLiveSketchPayload(good), true);
  assert.equal(isValidLiveSketchPayload({ title: 'Only title', steps: [] }), false);
  assert.equal(
    isValidLiveSketchPayload({ title: 'One step', steps: [{ strokes: [{ id: 'x' }] }] }),
    false
  );
  assert.equal(isValidLiveSketchPayload(null), false);
});

test('buildLiveSketchSystemPrompt instructs real Bengali and anti-clutter diagrams', () => {
  const bn = buildLiveSketchSystemPrompt('bn');
  assert.ok(bn.includes('Bengali'));
  assert.ok(bn.includes('Banglish'));
  assert.ok(bn.includes('600x440'));
  assert.ok(bn.includes('scene3d'));
});

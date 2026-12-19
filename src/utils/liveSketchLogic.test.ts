import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStepTimeline,
  estimateLabelBox,
  getActiveCaptionBeat,
  getCumulativeStaticStrokes,
  getPrimitiveLength,
  resolveLessonLabelCollisions,
  samplePrimitivePoint,
  sanitizeLiveSketchLesson,
} from './liveSketchLogic.ts';

test('sanitizeLiveSketchLesson clamps coordinates and builds safe fallback', () => {
  const out = sanitizeLiveSketchLesson(
    {
      title: 'Test Rocket',
      steps: [
        {
          stepTitle: 'Frame',
          captionBeats: ['Draws the fuselage.'],
          strokes: [
            { id: 's1', kind: 'line', x1: -100, y1: 100, x2: 999, y2: 200, color: 'badcolor' },
            { id: 'bad', kind: 'invalid_shape', color: '#000' },
          ],
        },
      ],
    },
    'How do rockets fly?',
    'en'
  );

  assert.equal(out.title, 'Test Rocket');
  assert.equal(out.steps.length, 1);
  assert.equal(out.steps[0].strokes.length, 1);
  assert.equal(out.steps[0].strokes[0].x1, 14);
  assert.equal(out.steps[0].strokes[0].x2, 586);
  assert.equal(out.steps[0].strokes[0].color, '#1D4ED8');
});

test('getCumulativeStaticStrokes respects clearPrevious flag', () => {
  const lesson = sanitizeLiveSketchLesson(
    {
      title: 'Multi',
      steps: [
        { stepTitle: 'A', captionBeats: ['a'], strokes: [{ id: 'a1', kind: 'line', x1: 20, y1: 20, x2: 50, y2: 50, color: '#1D4ED8' }] },
        { stepTitle: 'B', captionBeats: ['b'], strokes: [{ id: 'b1', kind: 'line', x1: 60, y1: 20, x2: 90, y2: 50, color: '#B45309' }] },
        { stepTitle: 'C', clearPrevious: true, captionBeats: ['c'], strokes: [{ id: 'c1', kind: 'circle', cx: 200, cy: 200, r: 30, color: '#15803D' }] },
        { stepTitle: 'D', captionBeats: ['d'], strokes: [{ id: 'd1', kind: 'label', x: 200, y: 260, text: 'hi', color: '#18181B' }] },
      ],
    },
    'Multi',
    'en'
  );

  assert.equal(getCumulativeStaticStrokes(lesson, 0).length, 0);
  assert.equal(getCumulativeStaticStrokes(lesson, 1).length, 1);
  assert.equal(getCumulativeStaticStrokes(lesson, 2).length, 0);
  assert.equal(getCumulativeStaticStrokes(lesson, 3).length, 1);
  assert.equal(getCumulativeStaticStrokes(lesson, 3)[0].id, 'c1');
});

test('samplePrimitivePoint and computeStepTimeline produce smooth progressive timing', () => {
  const line = { id: 'l', kind: 'line' as const, x1: 100, y1: 100, x2: 300, y2: 100, color: '#1D4ED8', durationMs: 500 };
  assert.equal(getPrimitiveLength(line), 200);
  assert.deepEqual(samplePrimitivePoint(line, 0.5), { x: 200, y: 100 });

  const tl = computeStepTimeline({
    id: 's1',
    stepTitle: 'Step 1',
    captionBeats: ['First sentence.', 'Second sentence here.'],
    strokes: [line],
  });
  assert.ok(tl.totalDurationMs >= tl.totalDrawMs);
  assert.equal(getActiveCaptionBeat(tl, 100), 'First sentence.');
  assert.equal(getActiveCaptionBeat(tl, tl.totalDurationMs - 10), 'Second sentence here.');
});

test('resolveLessonLabelCollisions separates stacked labels and keeps them inside bounds', () => {
  const resolved = resolveLessonLabelCollisions([
    {
      id: 's1',
      stepTitle: 'Crowded',
      captionBeats: ['Crowded labels test.'],
      teacherTip: 'Remember this trick!',
      strokes: [
        { id: 'l1', kind: 'label', x: 300, y: 220, text: 'পৃথিবী', color: '#1E3A8A', fontSize: 15, align: 'center' },
        { id: 'l2', kind: 'label', x: 300, y: 222, text: 'অভিকর্ষ (Fg)', color: '#DC2626', fontSize: 15, align: 'center' },
        { id: 'l3', kind: 'label', x: 305, y: 225, text: 'রেডিও সিগন্যাল', color: '#0369A1', fontSize: 14, align: 'center' },
      ],
    },
  ]);

  const labels = resolved[0].strokes;
  const boxes = labels.map((l) => estimateLabelBox(l));
  for (let i = 0; i < boxes.length; i += 1) {
    assert.ok(boxes[i].x1 >= 10 && boxes[i].x2 <= 590, `label ${i} horizontal bound`);
    assert.ok(boxes[i].y1 >= 10 && boxes[i].y2 <= 430, `label ${i} vertical bound`);
    for (let j = i + 1; j < boxes.length; j += 1) {
      const overlaps = !(
        boxes[i].x2 <= boxes[j].x1 ||
        boxes[j].x2 <= boxes[i].x1 ||
        boxes[i].y2 <= boxes[j].y1 ||
        boxes[j].y2 <= boxes[i].y1
      );
      assert.equal(overlaps, false, `labels ${i} and ${j} should not overlap`);
    }
  }
});

test('sanitizeLiveSketchLesson rescues overlapping bus spaghetti and switches dark backdrop to daylight', () => {
  const out = sanitizeLiveSketchLesson(
    {
      title: 'বাস কীভাবে চলে?',
      subjectTag: 'যান্ত্রিক শক্তি ও চালনা',
      steps: [
        {
          id: 's1',
          stepTitle: 'বাসের কাঠামো',
          captionBeats: ['বাসের বডি ও চাকা।'],
          strokes: [
            { id: 'r1', kind: 'rect', x: 220, y: 170, width: 120, height: 80, color: '#0284C7' },
            { id: 'c1', kind: 'circle', cx: 245, cy: 250, r: 22, color: '#1E293B' },
            { id: 'c2', kind: 'circle', cx: 315, cy: 250, r: 22, color: '#1E293B' },
            { id: 'l1', kind: 'label', x: 280, y: 150, text: 'বাস', color: '#1D4ED8' },
          ],
        },
        {
          id: 's2',
          stepTitle: 'ইঞ্জিন ও গিয়ার',
          captionBeats: ['গিয়ার গতি বদলায়।'],
          clearPrevious: false,
          scene3d: {
            id: 'sc2',
            title: 'ড্রাইভট্রেন',
            backdropColor: '#090D16',
            cameraAngle: 'orbit',
            objects: [
              { id: 'o1', label: 'ইঞ্জিন', shape: 'box', color: '#B45309', position: [0, 0, 0], scale: [1, 1, 1], animation: 'spin' },
              { id: 'o2', label: 'শাফ্ট', shape: 'cylinder', color: '#1E293B', position: [0.2, 0, 0], scale: [0.2, 1, 0.2], animation: 'spin' },
              { id: 'o3', label: 'চাকা', shape: 'cylinder', color: '#0F172A', position: [0.4, 0, 0], scale: [0.5, 0.5, 0.5], animation: 'spin' },
            ],
            flows: [],
          },
          strokes: [
            { id: 'r2', kind: 'rect', x: 225, y: 175, width: 110, height: 75, color: '#B45309' },
            { id: 'r3', kind: 'rect', x: 245, y: 185, width: 115, height: 65, color: '#0284C7' },
            { id: 'c3', kind: 'circle', cx: 260, cy: 215, r: 24, color: '#7C3AED' },
            { id: 'l2', kind: 'label', x: 255, y: 200, text: 'ইঞ্জিন', color: '#B45309' },
            { id: 'l3', kind: 'label', x: 310, y: 200, text: 'গিয়ার', color: '#0284C7' },
          ],
        },
      ],
    },
    'বাস কীভাবে চলে?',
    'bn'
  );

  const step2 = out.steps[1];
  assert.equal(step2.clearPrevious, true, 'cluttered cumulative step must reset canvas');
  assert.equal(step2.scene3d?.backdropColor, '#EEF2F6', 'bus must not render in dark outer space');
  const rects = step2.strokes.filter((s) => s.kind === 'rect');
  assert.ok(rects.length >= 3, 'clean schematic should create spaced flow boxes');
  // Every pair of rescued boxes must have zero overlap
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      const overlaps = !(
        (a.x ?? 0) + (a.width ?? 0) <= (b.x ?? 0) ||
        (b.x ?? 0) + (b.width ?? 0) <= (a.x ?? 0) ||
        (a.y ?? 0) + (a.height ?? 0) <= (b.y ?? 0) ||
        (b.y ?? 0) + (b.height ?? 0) <= (a.y ?? 0)
      );
      assert.equal(overlaps, false, `rescued schematic boxes ${i} and ${j} must never overlap`);
    }
  }
  const labels = step2.strokes.filter((s) => s.kind === 'label').map((s) => s.text);
  assert.ok(labels.includes('ইঞ্জিন'), 'must preserve AI concept labels');
  assert.ok(labels.includes('গিয়ার'), 'must preserve AI concept labels');
});

test('sanitizeLiveSketchLesson keeps dark backdrop for real space topics', () => {
  const out = sanitizeLiveSketchLesson(
    {
      title: 'ব্ল্যাক হোল কীভাবে কাজ করে?',
      subjectTag: 'মহাকাশ ও পদার্থবিজ্ঞান',
      steps: [
        {
          id: 's1',
          stepTitle: 'ইভেন্ট হরাইজন',
          captionBeats: ['আলোও বের হতে পারে না।'],
          scene3d: {
            id: 'sc1',
            title: 'কৃষ্ণগহ্বর',
            backdropColor: '#090D16',
            cameraAngle: 'hero',
            objects: [{ id: 'bh', label: 'ব্ল্যাক হোল', shape: 'sphere', color: '#05070B', position: [0, 0, 0], scale: [1, 1, 1], animation: 'spin' }],
            flows: [],
          },
          strokes: [
            { id: 'bh', kind: 'circle', cx: 300, cy: 220, r: 42, color: '#05070B', fill: '#05070B' },
            { id: 'ring', kind: 'circle', cx: 300, cy: 220, r: 95, color: '#F97316', dashed: true },
          ],
        },
      ],
    },
    'ব্ল্যাক হোল কী?',
    'bn'
  );

  assert.equal(out.steps[0].scene3d?.backdropColor, '#090D16');
  assert.equal(out.steps[0].strokes[0].kind, 'circle');
});


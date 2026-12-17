import test from 'node:test';
import assert from 'node:assert/strict';
import { Walkthrough, replayCommand } from '../web/walkthrough.js';
import { nearbyControl } from '../web/control-color.js';

test('a coarse point outside a named colored control moves onto its pixels only for a unique nearby match', () => {
  const width = 120, height = 160, pixels = new Uint8Array(width * height * 4);
  const disk = (cx, cy, radius, rgb) => {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
      if (Math.hypot(x + .5 - cx, y + .5 - cy) <= radius) pixels.set(rgb, 4 * (y * width + x));
  };
  disk(35, 79, 13, [70, 239, 83]);
  disk(86, 79, 13, [238, 77, 72]);
  const point = { label: 'Green START button', x: .345, y: .3665 };
  assert.deepEqual(nearbyControl(pixels, width, height, point, 'green'), { ...point, x: 35 / width, y: 79 / height });
  assert.equal(nearbyControl(pixels, width, height, point, 'red'), null);
  disk(46, 52, 5, [65, 220, 82]);
  assert.equal(nearbyControl(pixels, width, height, point, 'green'), null);
});

test('replay commands distinguish saved steps from a new camera question', () => {
  for (const text of ['Repeat the steps.', 'Could you go over the steps again?', 'Can you repeat what to do?',
    'Walk me through that again.', 'Please read back the instructions', 'Remind me what I should do.',
    'What do I do again?', 'Could you say that one more time?'])
    assert.equal(replayCommand(text), 'all', text);
  for (const [text, step] of [['Say it again', 'all'], ['Repeat step 2.', 2], ['What was the first step?', 1],
    ['Repeat the last step', 'last'], ['Can you show me step twenty five?', 25]])
    assert.equal(replayCommand(text), step, text);
  for (const text of ['How do I repeat a stitch?', 'Mark the repeat button', 'Repeat the pattern on the other side.', 'Where is the power button?'])
    assert.equal(replayCommand(text), null, text);
});

test('a step keeps the newest view first and retains the coordinates from each exact photo', () => {
  const walk = new Walkthrough(() => {});
  const save = (id, action, answer, x) => walk.save({ stepAction: action, answer, target: { x, y: .3, label: 'dial' } },
    { frameId: id, jpeg: 'jpeg' + id, question: 'How do I turn it on?' }, '12:00');
  assert.deepEqual(walk.context(), { step: 0, instruction: '' });
  save('a', 'new', 'Press power.', .2);
  save('b', 'same', 'Press the power button.', .8);
  assert.deepEqual(walk.context(), { step: 1, instruction: 'Press the power button.' });
  save('c', 'new', 'Turn the dial.', .4);
  save('c', 'new', 'Turn the dial clockwise.', .42);
  assert.equal(save('d', 'wait', 'Aim at the controls.', .5), null);
  assert.equal(save('e', 'done', 'Complete.', .5), null);
  assert.deepEqual(walk.steps.map(s => [s.number, s.photos.map(p => [p.id, p.target.x])]),
    [[1, [['b', .8], ['a', .2]]], [2, [['c', .42]]]]);
  walk.clear();
  assert.deepEqual(walk.steps, []);
});

test('automatic checks are single-shot, stay off before a goal and cannot fire after stopping', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(performance, 'now', () => 1000);
  const calls = [];
  const walk = new Walkthrough(q => calls.push(q));
  walk.start();
  walk.schedule();
  t.mock.timers.tick(10000);
  assert.deepEqual(calls, []);
  walk.captured('Where is power?');
  walk.schedule();
  t.mock.timers.tick(4990);
  assert.deepEqual(calls, []);
  t.mock.timers.tick(12);
  t.mock.timers.tick(15000);
  assert.deepEqual(calls, ['Where is power?']);
  walk.captured('Where is the dial?');
  walk.schedule();
  walk.pause();
  t.mock.timers.tick(10000);
  assert.deepEqual(calls, ['Where is power?']);
});

test('identical consecutive instructions share a number when the provider calls both new', () => {
  const walk = new Walkthrough(() => {});
  const save = (id, question, instruction, label, x) => walk.save({
    stepAction: 'new', answer: instruction, target: { label, x, y: .49 },
  }, { frameId: id, jpeg: 'image' + id, question }, '12:30');
  const q = 'Point to START.';
  assert.equal(save('a', q, 'Press the green START button.', 'Green START button', .29).number, 1);
  assert.equal(save('b', q, 'Press the green START button!', 'START', .30).number, 1);
  assert.deepEqual(walk.steps[0].photos.map(p => p.id), ['b', 'a']);
  assert.equal(save('c', 'Run the next test.', 'Press the green START button.', 'START', .29).number, 2);
  assert.equal(save('d', 'Run the next test.', 'Press the highlighted button.', 'Left channel', .23).number, 3);
  assert.equal(save('e', 'Run the next test.', 'Press the highlighted button.', 'Right channel', .75).number, 4);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import useInterviewVoice from '../src/hooks/useInterviewVoice.js';

async function setup(handsFree = false) {
  const window = new Window({ url: 'http://localhost:5173' });
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let recognition;
  let utterance;
  const answers = [];
  const errors = [];
  class Recognition {
    constructor() { recognition = this; }
    start() { this.onstart?.(); }
    stop() { this.onend?.(); }
    abort() { this.onend?.(); }
  }
  window.SpeechRecognition = Recognition;
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  window.speechSynthesis = { speak(value) { utterance = value; value.onstart?.(); }, cancel() {} };
  let voice;
  function Harness() { voice = useInterviewVoice({ handsFree, onAnswer: value => answers.push(value), onError: (...value) => errors.push(value) }); return null; }
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(Harness)));
  return { get voice() { return voice; }, get recognition() { return recognition; }, get utterance() { return utterance; }, answers, errors, cleanup: async () => { await act(async () => root.unmount()); await window.happyDOM.abort(); } };
}

test('speaks a question, listens, and submits one final spoken answer', async () => {
  const ctx = await setup();
  try {
    await act(async () => { assert.equal(ctx.voice.enable(), true); ctx.voice.speak('Tell me about your project.'); });
    assert.equal(ctx.utterance.text, 'Tell me about your project.');
    await act(async () => ctx.utterance.onend());
    assert.equal(ctx.voice.phase, 'listening');
    await act(async () => {
      const result = [{ transcript: 'I built a scheduler' }]; result.isFinal = true;
      ctx.recognition.onresult({ results: [result] });
      ctx.recognition.onend();
    });
    assert.deepEqual(ctx.answers, ['I built a scheduler']);
  } finally { await ctx.cleanup(); }
});

test('pausing voice discards an unfinished recognition without submitting', async () => {
  const ctx = await setup();
  try {
    await act(async () => { ctx.voice.enable(); ctx.voice.listen(); });
    await act(async () => ctx.voice.disable());
    assert.deepEqual(ctx.answers, []);
    assert.equal(ctx.voice.enabled, false);
  } finally { await ctx.cleanup(); }
});

test('microphone denial produces an actionable error without an answer', async () => {
  const ctx = await setup();
  try {
    await act(async () => { ctx.voice.enable(); ctx.voice.listen(); });
    await act(async () => { ctx.recognition.onerror({ error: 'not-allowed' }); ctx.recognition.onend(); });
    assert.match(ctx.errors[0][0], /denied/i);
    assert.deepEqual(ctx.answers, []);
    assert.equal(ctx.voice.phase, 'idle');
  } finally { await ctx.cleanup(); }
});

test('stopping without a final recognition keeps partial words for editing', async () => {
  const ctx = await setup();
  try {
    await act(async () => { ctx.voice.enable(); ctx.voice.listen(); });
    await act(async () => {
      const result = [{ transcript: 'partial answer' }]; result.isFinal = false;
      ctx.recognition.onresult({ results: [result] });
      ctx.voice.stopListening();
    });
    assert.deepEqual(ctx.answers, []);
    assert.equal(ctx.errors[0][1], 'partial answer');
  } finally { await ctx.cleanup(); }
});

test('voice review waits through recognition restarts and five seconds after resumed speech', async t => {
  const ctx = await setup(true);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const say = transcript => ctx.recognition.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] });
  try {
    await act(async () => { ctx.voice.enable(); ctx.voice.listen(); t.mock.timers.tick(6000); });
    assert.deepEqual(ctx.answers, []);
    await act(async () => { say('Hash map'); ctx.recognition.onend(); t.mock.timers.tick(4000); });
    await act(async () => { ctx.recognition.onspeechstart(); t.mock.timers.tick(2000); say('linear time'); t.mock.timers.tick(4999); });
    assert.deepEqual(ctx.answers, []);
    await act(async () => { t.mock.timers.tick(1); t.mock.timers.tick(6000); });
    assert.deepEqual(ctx.answers, ['Hash map linear time']);
  } finally { t.mock.timers.reset(); await ctx.cleanup(); }
});

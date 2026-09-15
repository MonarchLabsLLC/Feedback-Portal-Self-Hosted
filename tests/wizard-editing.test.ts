import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, wizardReducer } from '../src/components/wizard/wizard-context';

test('enhanced text and title edits reach the submitted version without changing the original', () => {
  let state = { ...initialState, rawDescription: 'Original reporter description', aiTitle: 'Generated title', aiBody: 'Generated body' };
  state = wizardReducer(state, { type: 'SET_AI_BODY', payload: 'Reporter corrected enhanced description' });
  state = wizardReducer(state, { type: 'SET_AI_TITLE', payload: 'Reporter title' });
  assert.equal(state.finalBody, 'Reporter corrected enhanced description');
  assert.equal(state.finalTitle, 'Reporter title');
  assert.equal(state.rawDescription, 'Original reporter description');
  assert.equal(state.useEnhanced, true);
  state = wizardReducer(state, { type: 'ENHANCE_ERROR', payload: 'Unavailable' });
  assert.equal(state.finalBody, 'Reporter corrected enhanced description');
  state = wizardReducer(state, { type: 'ENHANCE_SUCCESS', payload: { title: 'New title', body: 'New enhanced description', suggestions: [] } });
  assert.equal(state.finalTitle, 'New title');
  assert.equal(state.finalBody, 'New enhanced description');
  state = wizardReducer(state, { type: 'CHOOSE_VERSION', payload: 'original' });
  assert.equal(state.finalBody, 'Original reporter description');
});

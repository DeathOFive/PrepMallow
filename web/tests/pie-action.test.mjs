import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAction} from '../src/lib/pie-action.js';
test('accepts only the exact local tool IDs offered to the model',()=>{
  assert.deepEqual(parseAction('TOOL: resize-image\nI can resize it.', ['resize-image']),{slug:'resize-image',settings:{}});
  for(const answer of ['TOOL: unknown','TOOL: resize-image; rm -rf /','Use TOOL: resize-image','TOOL: resize-image extra','TOOL: ../../resize-image']) assert.equal(parseAction(answer,['resize-image']),null);
});

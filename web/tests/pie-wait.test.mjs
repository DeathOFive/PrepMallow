// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleReply,waitCaption,chatFacts } from '../src/lib/pie-wait.js';

test('Wait captions rotate without exposing progress or internal tool calls',()=>{
  for (const mode of ['chat','file','setup']) {
    assert.notEqual(waitCaption(mode,0),waitCaption(mode,1));
    assert.equal(waitCaption(mode,0),waitCaption(mode,4));
  }
  for(const text of ['T','TOOL','TOOL: pdf-word','POLL: a,b','Reading question · 22%','Reading answer…'])
    assert.equal(visibleReply(text),'');
  assert.equal(visibleReply('Try this.'),'Try this.');
});

test('Chat context stays small and contains the suggested action',()=>{
  const ids=Array.from({length:60},(_,n)=>'action-'+n);
  assert.equal(chatFacts('Hello',{},null,ids,'').includes('action-'),false);
  const facts=chatFacts('Turn my file into a PDF',{plan:{slug:'text-pdf'}},{facts:'TXT'},ids,'');
  assert.ok(facts.includes('text-pdf') && !facts.includes('action-9') && facts.length<160);
  assert.equal(chatFacts('Suggest tools',{poll:[{slug:'text-pdf'}]},{label:'TXT'},ids,''),'POLL_REQUEST TXT\ntext-pdf');
});

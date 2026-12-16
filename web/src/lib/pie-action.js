// SPDX-License-Identifier: GPL-3.0-only
// Model output is data, never code. Accept one exact tool ID from the advertised list.
export function parseAction(text, allowedIds) {
  const match = /^TOOL:\s*([a-z][a-z0-9-]{0,50})(?:\r?\n|$)/i.exec(text.trim());
  if (!match || !allowedIds.includes(match[1])) return null;
  return {slug:match[1],settings:{}};
}

// Only compact lists of distinct, compatible actions are valid polls.
export function parsePoll(text,ids){
  const match=/^POLL:[ \t]*([a-z0-9-]+(?:[ \t]*,[ \t]*[a-z0-9-]+){1,3})(?:\r?\n|$)/i.exec(text.trim());
  if(!match)return null;
  const actions=match[1].split(",").map(id=>id.trim());
  return new Set(actions).size===actions.length && actions.every(id=>ids.includes(id)) ? actions : null;
}

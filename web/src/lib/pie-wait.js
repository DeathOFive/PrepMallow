// SPDX-License-Identifier: GPL-3.0-only
// Never hold back a real result for the sake of an animation.
const lines = {
  chat: ["Baking a reply…", "Giving my last brain cell a pep talk.", "This meeting could’ve been a pastry.", "Still here. Just thinking in crumbs."],
  file: ["Getting the crumbs off your file…", "Making sure it’s not called final_final_v7.", "Straightening the paper clips.", "No printers were harmed."],
  setup: ["Warming up the oven…", "Finding my good scarf.", "Clocking in for the day.", "Getting the paper clips in line."]
};

export function waitCaption(mode, step) {
  return lines[mode][step % lines[mode].length];
}

// Keep internal progress and unfinished tool calls out of the conversation.
export function visibleReply(text) {
  const trimmed = text.trimStart();
  if (!trimmed || /^(?:reading (?:question|answer)|thinking on this device)\b/i.test(trimmed)) return "";
  if (["TOOL:", "POLL:"].some(code => code.startsWith(trimmed.toUpperCase()) || trimmed.toUpperCase().startsWith(code))) return "";
  return text;
}

export function chatFacts(question, local, context, ranked, setting) {
  if (local.poll) return "POLL_REQUEST " + context.label + "\n" + local.poll.map(t => t.slug).join(",");
  if (!context && /^(hi|hello|hey|hiya|thanks|thank you)( pie)?[.!? ]*$/i.test(question))
    return "Greet briefly. You help with files.";
  // Never seed normal conversation with fallback copy and unrelated tool IDs.
  if (local.uncertain || (!local.plan && !local.suggestions?.length))
    return [context?.facts,setting].filter(Boolean).join(" ").slice(0,500);
  // Specific facts first. The entire catalog remains available to the router.
  const ids = [...new Set([local.plan?.slug,...(local.suggestions || []),...ranked])].filter(Boolean).slice(0,6);
  return [context?.facts,setting,local.text?.slice(0,124),ids.length && "Tools "+ids.join(",")].filter(Boolean).join(" ").slice(0,500);
}

// Turns Claude Code's stream into the shell commands it ran, in order.
export function read(text) {
  const events = text.split('\n').filter(Boolean).flatMap((line) => {
    try {
      const [event, at] = line.split(/\t(?=\d+$)/);
      return [{ ...JSON.parse(event), at: Number(at) }];
    } catch {
      return [];
    }
  });
  const uses = new Map();
  for (const { type, message, at } of events) {
    if (!Array.isArray(message?.content)) continue;
    for (const part of message.content) {
      if (type === 'assistant' && part.type === 'tool_use') uses.set(part.id, { tool: part.name, input: part.input, began: at });
      if (type === 'user' && part.type === 'tool_result' && uses.has(part.tool_use_id))
        Object.assign(uses.get(part.tool_use_id), {
          ended: at,
          failed: Boolean(part.is_error), output: typeof part.content === 'string' ? part.content : (part.content ?? []).map((piece) => piece.text ?? '').join('\n') });
    }
  }
  const last = events.findLast((event) => event.type === 'result');
  const tools = [...uses.values()];
  return { tools, shell: tools.filter((use) => use.tool === 'Bash'), answer: last?.result ?? '', ended: last?.subtype === 'success', turns: last?.num_turns ?? 0 };
}

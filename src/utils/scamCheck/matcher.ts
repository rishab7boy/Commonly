export interface MatcherPattern<Id extends string | number = string> {
  id: Id;
  phrase: string;
}

interface TrieNode<Id extends string | number> {
  next: Map<string, number>;
  fail: number;
  out: MatcherPattern<Id>[];
}

// Aho-Corasick: finds every phrase in one pass over the text.
// Build: O(total phrase length). Search: O(text length + matches).
export function buildMatcher<Id extends string | number = string>(
  patterns: readonly MatcherPattern<Id>[]
): (text: string) => MatcherPattern<Id>[] {
  const nodes: TrieNode<Id>[] = [{ next: new Map(), fail: 0, out: [] }];

  // 1. Put all phrases into a trie
  for (const { phrase, id } of patterns) {
    let cur = 0;
    for (const ch of phrase) {
      if (!nodes[cur].next.has(ch)) {
        nodes[cur].next.set(ch, nodes.length);
        nodes.push({ next: new Map(), fail: 0, out: [] });
      }
      cur = nodes[cur].next.get(ch)!;
    }
    nodes[cur].out.push({ id, phrase });
  }

  // 2. Breadth-first search to set failure links
  const queue: number[] = [...nodes[0].next.values()];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const [ch, child] of nodes[cur].next) {
      let f = nodes[cur].fail;
      while (f && !nodes[f].next.has(ch)) f = nodes[f].fail;
      nodes[child].fail = nodes[f].next.get(ch) ?? 0;
      nodes[child].out.push(...nodes[nodes[child].fail].out);
      queue.push(child);
    }
  }

  // Letters, combining marks (Hindi matras) and digits are part of a word
  const isWord = (ch: string | undefined): boolean =>
    ch !== undefined && /[\p{L}\p{M}\p{N}]/u.test(ch);

  return function search(text: string): MatcherPattern<Id>[] {
    const chars = [...text];
    const found: MatcherPattern<Id>[] = [];
    let cur = 0;
    chars.forEach((ch, i) => {
      while (cur && !nodes[cur].next.has(ch)) cur = nodes[cur].fail;
      cur = nodes[cur].next.get(ch) ?? 0;
      for (const hit of nodes[cur].out) {
        const start = i - [...hit.phrase].length + 1;
        // whole words only, so "pin" does not match "shopping"
        if (!isWord(chars[start - 1]) && !isWord(chars[i + 1])) found.push(hit);
      }
    });
    return found;
  };
}

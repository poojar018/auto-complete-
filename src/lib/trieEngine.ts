import {cleanWordInput, isStrictCWord, type WordEntry} from './defaultData';

export interface TrieNode {
  char: string;
  prefix: string;
  frequency: number;
  children: Map<string, TrieNode>;
}

export interface AutocompleteMatch {
  word: string;
  score: number;
  frequency: number;
  editDistance?: number;
}

export interface EditDistanceMatrix {
  source: string;
  target: string;
  distance: number;
  matrix: number[][];
}

export interface AutocompleteResult {
  query: string;
  cleanedQuery: string | null;
  mode: 'prefix' | 'spellcheck' | 'empty' | 'invalid';
  traversalPath: string[];
  totalPrefixMatches: number;
  matches: AutocompleteMatch[];
  dpInspection: EditDistanceMatrix | null;
}

export interface BenchmarkResult {
  prefix: string;
  runs: number;
  dictionarySize: number;
  trieMatches: number;
  arrayMatches: number;
  trieMs: number;
  arrayMs: number;
  speedup: number;
}

export interface VisualTrieNode {
  id: string;
  char: string;
  prefix: string;
  frequency: number;
  depth: number;
  subtreeWords: number;
  onActivePath: boolean;
  children: VisualTrieNode[];
}

const MAX_LEN = 50;

export function computeEditDistance(a: string, b: string): EditDistanceMatrix {
  const la = Math.min(a.length, MAX_LEN - 1);
  const lb = Math.min(b.length, MAX_LEN - 1);
  const sa = a.slice(0, la);
  const sb = b.slice(0, lb);

  const d: number[][] = Array.from({length: la + 1}, () => Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) d[i][0] = i;
  for (let j = 0; j <= lb; j++) d[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      let best = d[i - 1][j - 1] + (sa[i - 1] !== sb[j - 1] ? 1 : 0);
      if (d[i - 1][j] + 1 < best) best = d[i - 1][j] + 1;
      if (d[i][j - 1] + 1 < best) best = d[i][j - 1] + 1;
      d[i][j] = best;
    }
  }

  return {
    source: sa,
    target: sb,
    distance: d[la][lb],
    matrix: d,
  };
}

function createNode(char = '', prefix = ''): TrieNode {
  return {
    char,
    prefix,
    frequency: 0,
    children: new Map<string, TrieNode>(),
  };
}

export class TrieEngine {
  public root: TrieNode;
  public totalWords = 0;
  public totalNodes = 1;

  constructor(entries: WordEntry[] = []) {
    this.root = createNode('root', '');
    for (const entry of entries) {
      this.insert(entry.word, entry.frequency);
    }
  }

  public insert(word: string, freq = 1): void {
    let node = this.root;
    let currentPrefix = '';

    for (const ch of word) {
      currentPrefix += ch;
      let child = node.children.get(ch);
      if (!child) {
        child = createNode(ch, currentPrefix);
        node.children.set(ch, child);
        this.totalNodes++;
      }
      node = child;
    }

    if (node.frequency === 0) {
      this.totalWords++;
    }
    node.frequency = Math.max(1, freq);
  }

  public removeWord(word: string): boolean {
    const path: Array<{parent: TrieNode; ch: string; node: TrieNode}> = [];
    let node = this.root;

    for (const ch of word) {
      const next = node.children.get(ch);
      if (!next) return false;
      path.push({parent: node, ch, node: next});
      node = next;
    }

    if (node.frequency === 0) return false;
    node.frequency = 0;
    this.totalWords--;

    // Prune orphaned leaf nodes so the visual Trie stays clean
    for (let i = path.length - 1; i >= 0; i--) {
      const step = path[i];
      if (step.node.frequency === 0 && step.node.children.size === 0) {
        step.parent.children.delete(step.ch);
        this.totalNodes--;
      } else {
        break;
      }
    }

    return true;
  }

  public findNode(prefix: string): {node: TrieNode | null; trace: string[]} {
    let node: TrieNode | undefined = this.root;
    const trace: string[] = [];

    for (const ch of prefix) {
      node = node.children.get(ch);
      if (!node) {
        return {node: null, trace};
      }
      trace.push(ch);
    }

    return {node, trace};
  }

  private walk(
    node: TrieNode,
    visitor: (word: string, freq: number) => void,
  ): void {
    if (node.frequency > 0) {
      visitor(node.prefix, node.frequency);
    }
    const keys = Array.from(node.children.keys()).sort((a, b) => a.localeCompare(b));
    for (const k of keys) {
      const child = node.children.get(k);
      if (child) this.walk(child, visitor);
    }
  }

  public getAllEntries(): WordEntry[] {
    const list: WordEntry[] = [];
    this.walk(this.root, (word, frequency) => {
      list.push({
        word,
        frequency,
        strictCompatible: isStrictCWord(word),
      });
    });
    return list;
  }

  public autocomplete(
    rawQuery: string,
    strictCMode = false,
    topN = 5,
  ): AutocompleteResult {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      return {
        query: rawQuery,
        cleanedQuery: '',
        mode: 'empty',
        traversalPath: [],
        totalPrefixMatches: 0,
        matches: [],
        dpInspection: null,
      };
    }

    const cleaned = cleanWordInput(rawQuery, strictCMode);
    if (!cleaned) {
      return {
        query: rawQuery,
        cleanedQuery: null,
        mode: 'invalid',
        traversalPath: [],
        totalPrefixMatches: 0,
        matches: [],
        dpInspection: null,
      };
    }

    const {node, trace} = this.findNode(cleaned);
    if (node) {
      const allMatches: AutocompleteMatch[] = [];
      this.walk(node, (word, freq) => {
        allMatches.push({word, score: freq, frequency: freq});
      });

      if (allMatches.length > 0) {
        allMatches.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
        return {
          query: rawQuery,
          cleanedQuery: cleaned,
          mode: 'prefix',
          traversalPath: trace,
          totalPrefixMatches: allMatches.length,
          matches: allMatches.slice(0, topN),
          dpInspection: null,
        };
      }
    }

    // Fallback: Edit-distance spellcheck (dist <= 2, score = 10 - dist)
    const fuzzyMatches: Array<AutocompleteMatch & {dp: EditDistanceMatrix}> = [];
    this.walk(this.root, (word, freq) => {
      const dp = computeEditDistance(cleaned, word);
      if (dp.distance <= 2) {
        fuzzyMatches.push({
          word,
          score: 10 - dp.distance,
          frequency: freq,
          editDistance: dp.distance,
          dp,
        });
      }
    });

    fuzzyMatches.sort(
      (a, b) =>
        b.score - a.score ||
        b.frequency - a.frequency ||
        a.word.localeCompare(b.word),
    );

    const topFuzzy = fuzzyMatches.slice(0, topN);
    return {
      query: rawQuery,
      cleanedQuery: cleaned,
      mode: 'spellcheck',
      traversalPath: trace,
      totalPrefixMatches: 0,
      matches: topFuzzy.map(({dp: _dp, ...rest}) => rest),
      dpInspection: topFuzzy[0]?.dp ?? null,
    };
  }

  public incrementFrequency(word: string): number | null {
    const {node} = this.findNode(word);
    if (!node || node.frequency === 0) return null;
    node.frequency += 1;
    return node.frequency;
  }

  public getVisualTree(
    focusPrefix = '',
    activeSearchPrefix = '',
    maxDepth = 7,
    maxChildrenPerNode = 10,
  ): VisualTrieNode | null {
    const cleanFocus = focusPrefix.toLowerCase();
    const startNode = cleanFocus ? this.findNode(cleanFocus).node : this.root;
    if (!startNode) return null;

    const cleanActive = activeSearchPrefix.toLowerCase();

    const build = (node: TrieNode, depth: number): VisualTrieNode => {
      let subtreeWords = node.frequency > 0 ? 1 : 0;
      const childNodes: VisualTrieNode[] = [];

      const sortedKeys = Array.from(node.children.keys()).sort((a, b) =>
        a.localeCompare(b),
      );

      for (const key of sortedKeys) {
        const child = node.children.get(key)!;
        if (depth < maxDepth && childNodes.length < maxChildrenPerNode) {
          const built = build(child, depth + 1);
          subtreeWords += built.subtreeWords;
          childNodes.push(built);
        } else {
          // Still count remaining words in deeper branches
          this.walk(child, () => {
            subtreeWords += 1;
          });
        }
      }

      const onActivePath =
        cleanActive.length > 0 &&
        (node.prefix === '' || cleanActive.startsWith(node.prefix));

      return {
        id: node.prefix || 'root',
        char: node.char || 'root',
        prefix: node.prefix,
        frequency: node.frequency,
        depth,
        subtreeWords,
        onActivePath,
        children: childNodes,
      };
    };

    return build(startNode, 0);
  }
}

export function runSpeedBenchmark(
  baseEngine: TrieEngine,
  prefix: string,
  runs = 10000,
  syntheticExtraWords = 0,
): BenchmarkResult {
  const cleanPrefix = prefix.trim().toLowerCase();
  const entries = baseEngine.getAllEntries();

  let testTrie = baseEngine;
  const wordArray: string[] = entries.map((e) => e.word);

  if (syntheticExtraWords > 0) {
    testTrie = new TrieEngine(entries);
    const prefixes = ['app', 'pro', 'dat', 'com', 'sys', 'stu', 'krish', 'web', 'net', 'alg'];
    for (let i = 0; i < syntheticExtraWords; i++) {
      const p = prefixes[i % prefixes.length];
      const suffix =
        String.fromCharCode(97 + ((i * 7) % 26)) +
        String.fromCharCode(97 + ((i * 13) % 26)) +
        String.fromCharCode(97 + ((i * 19) % 26)) +
        String.fromCharCode(97 + (Math.floor(i / 26) % 26));
      const synthetic = `${p}${suffix}`;
      testTrie.insert(synthetic, 1);
      wordArray.push(synthetic);
    }
  }

  let trieHits = 0;
  const countInSubtree = (node: TrieNode): number => {
    let total = node.frequency > 0 ? 1 : 0;
    for (const child of node.children.values()) {
      total += countInSubtree(child);
    }
    return total;
  };

  const t0 = performance.now();
  for (let r = 0; r < runs; r++) {
    const {node} = testTrie.findNode(cleanPrefix);
    trieHits = node ? countInSubtree(node) : 0;
  }
  const trieMs = Math.max(0.01, performance.now() - t0);

  let arrayHits = 0;
  const a0 = performance.now();
  for (let r = 0; r < runs; r++) {
    let hits = 0;
    for (let i = 0; i < wordArray.length; i++) {
      if (wordArray[i].startsWith(cleanPrefix)) {
        hits++;
      }
    }
    arrayHits = hits;
  }
  const arrayMs = Math.max(0.01, performance.now() - a0);

  return {
    prefix: cleanPrefix,
    runs,
    dictionarySize: wordArray.length,
    trieMatches: trieHits,
    arrayMatches: arrayHits,
    trieMs,
    arrayMs,
    speedup: arrayMs / trieMs,
  };
}

export function generateStandaloneHtml(wordsTxt: string): string {
  const escapedWords = JSON.stringify(wordsTxt);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Word Autocomplete</title>
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #f8fafc;
        color: #0f172a;
      }
      main {
        max-width: 640px;
        margin: 72px auto;
        padding: 0 24px;
      }
      h1 {
        font-size: 28px;
        font-weight: 600;
        margin: 0 0 8px;
        letter-spacing: -0.02em;
      }
      p {
        margin: 0 0 20px;
        font-size: 14px;
        color: #475569;
      }
      .box {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        overflow: hidden;
      }
      .input-wrap {
        position: relative;
      }
      input {
        width: 100%;
        border: 0;
        padding: 16px 44px 16px 18px;
        font-size: 16px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: #0f172a;
        outline: none;
      }
      .clear-btn {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        border: 0;
        background: transparent;
        color: #64748b;
        font-size: 18px;
        cursor: pointer;
        display: none;
      }
      .section-label {
        padding: 10px 18px;
        background: #f8fafc;
        border-top: 1px solid #e2e8f0;
        border-bottom: 1px solid #e2e8f0;
        font-size: 12px;
        font-weight: 500;
        color: #64748b;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      li + li {
        border-top: 1px solid #e2e8f0;
      }
      .match-btn {
        width: 100%;
        text-align: left;
        background: #ffffff;
        border: 0;
        padding: 14px 18px;
        font-size: 16px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: #0f172a;
        cursor: pointer;
      }
      .match-btn:hover {
        background: #f8fafc;
      }
      .prefix {
        color: #1d4ed8;
        font-weight: 600;
      }
      .empty {
        padding: 16px 18px;
        border-top: 1px solid #e2e8f0;
        font-size: 14px;
        color: #64748b;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>Word Autocomplete</h1>
      <p>Enter a word or prefix to view related matches.</p>
      <div class="box">
        <div class="input-wrap">
          <input id="wordInput" type="text" placeholder="Type a word..." autofocus />
          <button id="clearBtn" class="clear-btn" type="button" aria-label="Clear">&times;</button>
        </div>
        <div id="results"></div>
      </div>
    </main>
    <script>
      const DEFAULT_WORDS = ${escapedWords};
      const STORAGE_KEY = "autocomplete_standalone_words_v1";

      function parseWords(raw) {
        const map = new Map();
        raw.split(/\\r?\\n/).forEach((line) => {
          const t = line.trim();
          if (!t) return;
          const m = t.match(/^(.*?)\\s+(\\d+)$/);
          const w = (m ? m[1] : t).trim().replace(/\\s+/g, " ").toLowerCase();
          const f = m ? Math.max(1, parseInt(m[2], 10)) : 1;
          if (/^[a-z ]{1,49}$/.test(w)) map.set(w, Math.max(map.get(w) || 0, f));
        });
        return Array.from(map.entries()).map(([word, freq]) => ({ word, freq }));
      }

      let entries = parseWords(localStorage.getItem(STORAGE_KEY) || DEFAULT_WORDS);

      function buildTrie(list) {
        const root = { freq: 0, children: new Map() };
        for (const item of list) {
          let node = root;
          for (const ch of item.word) {
            if (!node.children.has(ch)) node.children.set(ch, { freq: 0, children: new Map() });
            node = node.children.get(ch);
          }
          node.freq = item.freq;
        }
        return root;
      }

      let root = buildTrie(entries);

      function editDistance(a, b) {
        const d = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
        for (let i = 0; i <= a.length; i++) d[i][0] = i;
        for (let j = 0; j <= b.length; j++) d[0][j] = j;
        for (let i = 1; i <= a.length; i++) {
          for (let j = 1; j <= b.length; j++) {
            let best = d[i - 1][j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0);
            if (d[i - 1][j] + 1 < best) best = d[i - 1][j] + 1;
            if (d[i][j - 1] + 1 < best) best = d[i][j - 1] + 1;
            d[i][j] = best;
          }
        }
        return d[a.length][b.length];
      }

      function search(raw) {
        const q = raw.trim().replace(/\\s+/g, " ").toLowerCase();
        if (!q) return { mode: "empty", matches: [] };
        if (!/^[a-z ]{1,49}$/.test(q)) return { mode: "invalid", matches: [] };

        let node = root;
        for (const ch of q) {
          node = node.children.get(ch);
          if (!node) break;
        }
        const matches = [];
        if (node) {
          (function walk(n, prefix) {
            if (n.freq > 0) matches.push({ word: prefix, score: n.freq });
            Array.from(n.children.keys()).sort().forEach((k) => walk(n.children.get(k), prefix + k));
          })(node, q);
        }
        if (matches.length > 0) {
          matches.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
          return { mode: "prefix", query: q, matches: matches.slice(0, 5) };
        }

        const fuzzy = [];
        entries.forEach((e) => {
          const dist = editDistance(q, e.word);
          if (dist <= 2) fuzzy.push({ word: e.word, score: 10 - dist, freq: e.freq });
        });
        fuzzy.sort((a, b) => b.score - a.score || b.freq - a.freq || a.word.localeCompare(b.word));
        return { mode: "spellcheck", query: q, matches: fuzzy.slice(0, 5) };
      }

      const inputEl = document.getElementById("wordInput");
      const clearBtn = document.getElementById("clearBtn");
      const resultsEl = document.getElementById("results");

      function render() {
        const val = inputEl.value;
        clearBtn.style.display = val ? "block" : "none";
        const res = search(val);
        if (res.mode === "empty") { resultsEl.innerHTML = ""; return; }
        if (res.mode === "invalid") { resultsEl.innerHTML = '<div class="empty">Use letters a–z and spaces only.</div>'; return; }
        if (res.matches.length === 0) { resultsEl.innerHTML = '<div class="empty">No related words found.</div>'; return; }

        const label = res.mode === "spellcheck" ? "Did you mean" : "Related words";
        let html = '<div class="section-label">' + label + '</div><ul>';
        res.matches.forEach((m) => {
          const isPrefix = res.mode === "prefix" && m.word.startsWith(res.query);
          const content = isPrefix
            ? '<span class="prefix">' + m.word.slice(0, res.query.length) + '</span>' + m.word.slice(res.query.length)
            : m.word;
          html += '<li><button class="match-btn" type="button" data-word="' + m.word + '">' + content + '</button></li>';
        });
        html += '</ul>';
        resultsEl.innerHTML = html;

        resultsEl.querySelectorAll(".match-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const w = btn.getAttribute("data-word");
            entries = entries.map((e) => (e.word === w ? { word: e.word, freq: e.freq + 1 } : e));
            localStorage.setItem(STORAGE_KEY, entries.map((e) => e.word + " " + e.freq).join("\\n"));
            root = buildTrie(entries);
            inputEl.value = w;
            render();
          });
        });
      }

      inputEl.addEventListener("input", render);
      clearBtn.addEventListener("click", () => { inputEl.value = ""; inputEl.focus(); render(); });
    </script>
  </body>
</html>
`;
}

export function generateProjectReadme(): string {
  return `# Word Autocomplete — Web Project

A web-based port of the C Trie Autocomplete Engine (\`c-original/autocomplete.c\`) featuring a minimalist interface with only the word input and related words displayed.

## Option 1: Open Instantly in Any Browser (No Setup)

Extract this ZIP file and double-click:
- \`standalone.html\`

## Option 2: Run the Full React + Vite Project Locally

\`\`\`bash
npm install
npm run dev
\`\`\`

Then open \`http://localhost:3000\` in your browser.

## Included Files

- \`standalone.html\` — Zero-build standalone HTML version you can open directly
- \`src/\` — React + TypeScript + Tailwind CSS source code
- \`words.txt\` — Active lexicon dataset
- \`c-original/\` — Your original \`autocomplete.c\`, \`words.txt\`, and \`commands.txt\`
`;
}

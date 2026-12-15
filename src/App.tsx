import {Check, Download, Search, X} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {
  ORIGINAL_WORDS_TXT,
  parseWordsTxt,
  serializeWordsTxt,
  type WordEntry,
} from './lib/defaultData';
import {TrieEngine} from './lib/trieEngine';
import {downloadProjectZip} from './lib/zipExporter';

const STORAGE_KEY = 'lexitrie_words_v1';

export default function App() {
  const [entries, setEntries] = useState<WordEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = parseWordsTxt(saved, false);
        if (parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to bundled words.txt
    }
    return parseWordsTxt(ORIGINAL_WORDS_TXT, false);
  });

  const [query, setQuery] = useState('');
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const engine = useMemo(() => new TrieEngine(entries), [entries]);
  const currentWordsTxt = useMemo(() => serializeWordsTxt(entries), [entries]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, currentWordsTxt);
    } catch {
      // Ignore storage errors
    }
  }, [currentWordsTxt]);

  const result = useMemo(
    () => engine.autocomplete(query, false, 5),
    [engine, query],
  );

  const showToast = (msg: string) => {
    setToastText(msg);
    setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const handleSelectWord = (word: string) => {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.word === word ? {...entry, frequency: entry.frequency + 1} : entry,
      ),
    );
    setQuery(word);
  };

  const handleDownloadZip = async () => {
    if (isExportingZip) return;
    setIsExportingZip(true);
    try {
      const {fileCount} = await downloadProjectZip(currentWordsTxt);
      showToast(`Downloaded autocomplete-web-project.zip (${fileCount} files)`);
    } catch {
      showToast('Could not generate ZIP archive.');
    } finally {
      setIsExportingZip(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Autocomplete
          </span>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={isExportingZip}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isExportingZip ? 'Building ZIP...' : 'Download ZIP'}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-6 pt-16 pb-20">
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900">
              Word Autocomplete
            </h1>
            <p className="text-sm text-slate-600">
              Enter a word or prefix to view related matches.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="relative">
              <Search
                className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && result.matches.length > 0) {
                    e.preventDefault();
                    handleSelectWord(result.matches[0].word);
                  }
                }}
                placeholder="Type a word..."
                aria-label="Enter a word"
                autoFocus
                className="w-full pl-12 pr-11 py-4 text-base font-mono bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear word"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {query.trim().length > 0 && (
              <div className="border-t border-slate-200">
                {result.mode === 'invalid' ? (
                  <div className="px-5 py-4 text-sm text-slate-500">
                    Use letters a–z and spaces only.
                  </div>
                ) : result.matches.length === 0 ? (
                  <div className="px-5 py-4 text-sm text-slate-500">
                    No related words found.
                  </div>
                ) : (
                  <div>
                    <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                      {result.mode === 'spellcheck' ? 'Did you mean' : 'Related words'}
                    </div>
                    <ul className="divide-y divide-slate-200">
                      {result.matches.map((match) => {
                        const cleaned = result.cleanedQuery ?? '';
                        const isPrefix =
                          result.mode === 'prefix' && match.word.startsWith(cleaned);
                        return (
                          <li key={match.word}>
                            <button
                              type="button"
                              onClick={() => handleSelectWord(match.word)}
                              className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              <span className="font-mono text-base text-slate-900 truncate">
                                {isPrefix ? (
                                  <>
                                    <span className="font-semibold text-blue-700">
                                      {match.word.slice(0, cleaned.length)}
                                    </span>
                                    <span>{match.word.slice(cleaned.length)}</span>
                                  </>
                                ) : (
                                  match.word
                                )}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastText}</span>
        </div>
      )}
    </div>
  );
}

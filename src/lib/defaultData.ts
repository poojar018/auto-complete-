export interface WordEntry {
  word: string;
  frequency: number;
  strictCompatible: boolean;
}

export const ORIGINAL_WORDS_TXT = `ant 1
app 1
apple 1
application 1
apply 1
banana 1
band 1
bank 1
car 1
card 2
care 1
cart 1
cat 1
code 1
coding 1
college 1
compile 1
compiler 1
computer 1
data 1
database 1
pooja 1
program 2
programming 2
student 1
study 1
system 1
c programming language 1
computer programming 1
data manipulation 1
data analysis 1
python 1
maths 1
science 1
English 1
environmental science 1
social 1
social studies 1
reels 1
Instagram 1
WhatsApp 1
WhatsApp web 1
snapchat 1
facebook 1
twitter 1
krishna 1
hare krishna 1
mukundha 1
kannayya 1
little krishna 1`;

export function isStrictCWord(word: string): boolean {
  return /^[a-z]{1,49}$/.test(word);
}

export function cleanWordInput(raw: string, strictCMode: boolean): string | null {
  const normalized = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  if (normalized.length === 0 || normalized.length >= 50) {
    return null;
  }
  if (strictCMode) {
    return /^[a-z]+$/.test(normalized) ? normalized : null;
  }
  return /^[a-z ]+$/.test(normalized) ? normalized : null;
}

export function parseWordsTxt(rawText: string, strictCMode = false): WordEntry[] {
  const map = new Map<string, number>();
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Match trailing integer frequency (supports multi-word phrases like "hare krishna 1")
    const match = line.match(/^(.*?)\s+(\d+)$/);
    const rawWord = match ? match[1] : line;
    const freq = match ? Math.max(1, parseInt(match[2], 10)) : 1;

    const cleaned = cleanWordInput(rawWord, strictCMode);
    if (!cleaned) continue;

    map.set(cleaned, Math.max(map.get(cleaned) ?? 0, freq));
  }

  return Array.from(map.entries())
    .map(([word, frequency]) => ({
      word,
      frequency,
      strictCompatible: isStrictCWord(word),
    }))
    .sort((a, b) => a.word.localeCompare(b.word));
}

export function serializeWordsTxt(entries: WordEntry[]): string {
  return entries
    .slice()
    .sort((a, b) => a.word.localeCompare(b.word))
    .map((e) => `${e.word} ${e.frequency}`)
    .join('\n') + '\n';
}

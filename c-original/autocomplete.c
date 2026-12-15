/* Autocomplete Engine - C mini project (Trie + ranking + file handling) */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <time.h>

#define ALPHA 26
#define MAXLEN 50          /* longest word + 1 */
#define TOP 5
#define DATAFILE "words.txt"

typedef struct TrieNode {
    struct TrieNode *child[ALPHA];
    int frequency;         /* 0 means no word ends here */
} TrieNode;

typedef struct {
    char word[MAXLEN];
    int score;
} Match;

static TrieNode *root;
static int totalWords = 0;

/* ---------- Helpers ---------- */
static TrieNode *newNode(void) {
    TrieNode *n = calloc(1, sizeof(TrieNode));
    if (!n) { printf("Out of memory\n"); exit(1); }
    return n;
}

/* Reads one line; exits cleanly if input ends */
static void readLine(const char *prompt, char *buf, int size) {
    printf("%s", prompt);
    fflush(stdout);
    if (!fgets(buf, size, stdin)) { printf("\n"); exit(0); }
    if (!strchr(buf, '\n')) {            /* discard the extra input */
        int c;
        while ((c = getchar()) != '\n' && c != EOF) { }
    }
    buf[strcspn(buf, "\r\n")] = '\0';
}

/* Lowercases the word; returns 0 if it is not purely a-z */
static int clean(char *s) {
    size_t i, len = strlen(s);
    if (len == 0 || len >= MAXLEN) return 0;
    for (i = 0; i < len; i++) {
        s[i] = (char)tolower((unsigned char)s[i]);
        if (s[i] < 'a' || s[i] > 'z') return 0;
    }
    return 1;
}

/* ---------- Trie operations ---------- */
static TrieNode *findNode(const char *s) {
    TrieNode *n = root;
    for (; *s && n; s++) n = n->child[*s - 'a'];
    return n;
}

static void insert(const char *word, int freq) {
    TrieNode *n = root;
    for (; *word; word++) {
        int i = *word - 'a';
        if (!n->child[i]) n->child[i] = newNode();
        n = n->child[i];
    }
    if (n->frequency == 0) totalWords++;
    n->frequency = freq;
}

static int removeWord(const char *word) {
    TrieNode *n = findNode(word);
    if (!n || n->frequency == 0) return 0;
    n->frequency = 0;      /* node stays, word is no longer marked */
    totalWords--;
    return 1;
}

/* Depth-first walk: calls visit() for every word below a node */
typedef void (*Visitor)(const char *word, int freq, void *data);

static void walk(TrieNode *n, char *buf, int depth, Visitor visit, void *data) {
    int i;
    if (n->frequency > 0) {
        buf[depth] = '\0';
        visit(buf, n->frequency, data);
    }
    for (i = 0; i < ALPHA; i++) {
        if (n->child[i]) {
            buf[depth] = (char)('a' + i);
            walk(n->child[i], buf, depth + 1, visit, data);
        }
    }
}

/* ---------- Ranking ---------- */
typedef struct {
    Match list[TOP];
    int count;
} TopList;

/* Keeps the list sorted, highest score first */
static void addTop(TopList *t, const char *word, int score) {
    int i = t->count;
    if (i == TOP) {
        if (score <= t->list[TOP - 1].score) return;
        i = TOP - 1;
    } else {
        t->count++;
    }
    while (i > 0 && t->list[i - 1].score < score) {
        t->list[i] = t->list[i - 1];
        i--;
    }
    strcpy(t->list[i].word, word);
    t->list[i].score = score;
}

static void collectTop(const char *word, int freq, void *data) {
    addTop((TopList *)data, word, freq);
}

/* ---------- Spelling suggestions (edit distance) ---------- */
static int editDistance(const char *a, const char *b) {
    int d[MAXLEN][MAXLEN];
    int i, j, la = (int)strlen(a), lb = (int)strlen(b);
    for (i = 0; i <= la; i++) d[i][0] = i;
    for (j = 0; j <= lb; j++) d[0][j] = j;
    for (i = 1; i <= la; i++) {
        for (j = 1; j <= lb; j++) {
            int best = d[i - 1][j - 1] + (a[i - 1] != b[j - 1]);
            if (d[i - 1][j] + 1 < best) best = d[i - 1][j] + 1;
            if (d[i][j - 1] + 1 < best) best = d[i][j - 1] + 1;
            d[i][j] = best;
        }
    }
    return d[la][lb];
}

typedef struct {
    const char *target;
    TopList top;
} Spell;

static void collectSimilar(const char *word, int freq, void *data) {
    Spell *s = data;
    int dist = editDistance(s->target, word);
    (void)freq;
    if (dist <= 2) addTop(&s->top, word, 10 - dist);
}

/* ---------- File handling ---------- */
static void writeWord(const char *word, int freq, void *data) {
    fprintf((FILE *)data, "%s %d\n", word, freq);
}

static void save(void) {
    char buf[MAXLEN];
    FILE *fp = fopen(DATAFILE, "w");
    if (!fp) { printf("Warning: could not save to %s\n", DATAFILE); return; }
    walk(root, buf, 0, writeWord, fp);
    fclose(fp);
}

static void load(void) {
    static const char *defaults[] = {
        "apple", "application", "apply", "app", "ant", "banana", "band",
        "bank", "car", "card", "care", "cart", "cat", "code", "coding",
        "college", "compile", "compiler", "computer", "data", "database",
        "program", "programming", "project", "student", "study", "system"
    };
    char word[MAXLEN];
    int freq;
    size_t i;
    FILE *fp = fopen(DATAFILE, "r");

    if (fp) {
        while (fscanf(fp, "%49s %d", word, &freq) == 2)
            if (clean(word) && freq > 0) insert(word, freq);
        fclose(fp);
    } else {                      /* first run */
        for (i = 0; i < sizeof defaults / sizeof defaults[0]; i++)
            insert(defaults[i], 1);
        save();
    }
}

/* ---------- Menu actions ---------- */
static void autocomplete(void) {
    char text[MAXLEN], buf[MAXLEN], choice[10];
    TopList top = {0};
    TrieNode *n;
    int i, pick;

    readLine("Type a prefix: ", text, sizeof text);
    if (!clean(text)) { printf("Use letters a-z only.\n"); return; }

    n = findNode(text);
    if (n) {
        strcpy(buf, text);
        walk(n, buf, (int)strlen(text), collectTop, &top);
    }
    if (top.count == 0) {
        Spell s = {0};
        s.target = text;
        walk(root, buf, 0, collectSimilar, &s);
        if (s.top.count == 0) { printf("No suggestions found.\n"); return; }
        printf("No match. Did you mean:\n");
        top = s.top;
    }
    for (i = 0; i < top.count; i++)
        printf("  %d. %s\n", i + 1, top.list[i].word);

    readLine("Pick a number (0 to skip): ", choice, sizeof choice);
    pick = atoi(choice);
    if (pick >= 1 && pick <= top.count) {
        TrieNode *w = findNode(top.list[pick - 1].word);
        w->frequency++;
        save();
        printf("Selected '%s' (score %d)\n", top.list[pick - 1].word, w->frequency);
    }
}

static void addOrDelete(int adding) {
    char word[MAXLEN];
    TrieNode *n;

    readLine("Enter word: ", word, sizeof word);
    if (!clean(word)) { printf("Use letters a-z only.\n"); return; }

    if (adding) {
        n = findNode(word);
        if (n && n->frequency > 0) { printf("Word already exists.\n"); return; }
        insert(word, 1);
        printf("Added.\n");
    } else {
        if (!removeWord(word)) { printf("Word not found.\n"); return; }
        printf("Deleted.\n");
    }
    save();
}

static void printWord(const char *word, int freq, void *data) {
    (void)data;
    printf("  %-20s %d\n", word, freq);
}

typedef struct {
    char (*words)[MAXLEN];
    int count;
} WordArray;

static void toArray(const char *word, int freq, void *data) {
    WordArray *a = data;
    (void)freq;
    strcpy(a->words[a->count++], word);
}

static void countWord(const char *word, int freq, void *data) {
    (void)word;
    (void)freq;
    (*(int *)data)++;
}

static void compareSpeed(void) {
    const int RUNS = 10000;
    char prefix[MAXLEN], buf[MAXLEN];
    WordArray a = {0};
    int r, i, trieHits = 0, arrayHits = 0;
    size_t len;
    clock_t start;
    double trieMs, arrayMs;

    readLine("Prefix to test: ", prefix, sizeof prefix);
    if (!clean(prefix)) { printf("Use letters a-z only.\n"); return; }
    len = strlen(prefix);

    a.words = malloc((size_t)(totalWords + 1) * MAXLEN);
    if (!a.words) { printf("Out of memory\n"); return; }
    walk(root, buf, 0, toArray, &a);

    start = clock();
    for (r = 0; r < RUNS; r++) {
        TrieNode *n = findNode(prefix);
        trieHits = 0;
        if (n) {
            strcpy(buf, prefix);
            walk(n, buf, (int)len, countWord, &trieHits);
        }
    }
    trieMs = 1000.0 * (clock() - start) / CLOCKS_PER_SEC;

    start = clock();
    for (r = 0; r < RUNS; r++) {
        arrayHits = 0;
        for (i = 0; i < a.count; i++)
            if (strncmp(a.words[i], prefix, len) == 0) arrayHits++;
    }
    arrayMs = 1000.0 * (clock() - start) / CLOCKS_PER_SEC;

    printf("%d searches over %d words\n", RUNS, a.count);
    printf("  Trie : %d matches, %.2f ms\n", trieHits, trieMs);
    printf("  Array: %d matches, %.2f ms\n", arrayHits, arrayMs);
    free(a.words);
}

static void freeTrie(TrieNode *n) {
    int i;
    if (!n) return;
    for (i = 0; i < ALPHA; i++) freeTrie(n->child[i]);
    free(n);
}

int main(void) {
    char choice[10], buf[MAXLEN];

    root = newNode();
    load();

    for (;;) {
        printf("\n===== AUTOCOMPLETE ENGINE (%d words) =====\n", totalWords);
        printf("1. Autocomplete\n2. Add word\n3. Delete word\n");
        printf("4. Show all words\n5. Trie vs Array speed\n0. Exit\n");
        readLine("Choice: ", choice, sizeof choice);

        if      (strcmp(choice, "1") == 0) autocomplete();
        else if (strcmp(choice, "2") == 0) addOrDelete(1);
        else if (strcmp(choice, "3") == 0) addOrDelete(0);
        else if (strcmp(choice, "4") == 0) walk(root, buf, 0, printWord, NULL);
        else if (strcmp(choice, "5") == 0) compareSpeed();
        else if (strcmp(choice, "0") == 0) break;
        else printf("Invalid choice.\n");
    }

    freeTrie(root);
    printf("Goodbye!\n");
    return 0;
}

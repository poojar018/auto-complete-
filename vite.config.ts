import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function collectDirFiles(
  rootDir: string,
  relDir: string,
  results: Array<{path: string; content: string}>,
): void {
  const fullDir = path.resolve(rootDir, relDir);
  if (!fs.existsSync(fullDir)) return;
  const entries = fs.readdirSync(fullDir, {withFileTypes: true});
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }
    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectDirFiles(rootDir, relPath, results);
    } else if (entry.isFile()) {
      if (/\.(ts|tsx|css|html|json|md|c|txt)$/i.test(entry.name)) {
        results.push({
          path: relPath,
          content: fs.readFileSync(path.resolve(rootDir, relPath), 'utf8'),
        });
      }
    }
  }
}

function projectBundlePlugin(): Plugin {
  const virtualId = 'virtual:project-bundle';
  const resolvedVirtualId = '\0' + virtualId;

  return {
    name: 'project-bundle-plugin',
    resolveId(id) {
      if (id === virtualId) return resolvedVirtualId;
    },
    load(id) {
      if (id !== resolvedVirtualId) return;
      const rootDir = __dirname;
      const files: Array<{path: string; content: string}> = [];

      const rootFiles = ['index.html', 'package.json', 'tsconfig.json', 'vite.config.ts', '.env.example', '.gitignore', 'metadata.json'];
      for (const file of rootFiles) {
        const full = path.resolve(rootDir, file);
        if (fs.existsSync(full)) {
          files.push({path: file, content: fs.readFileSync(full, 'utf8')});
        }
      }

      collectDirFiles(rootDir, 'src', files);

      const originalMappings: Array<{sources: string[]; target: string}> = [
        {sources: ['public/assets/aistudio/autocomplete_48c25099.c', 'c-original/autocomplete.c'], target: 'c-original/autocomplete.c'},
        {sources: ['public/assets/aistudio/words_71ce1cad.txt', 'c-original/words.txt'], target: 'c-original/words.txt'},
        {sources: ['public/assets/aistudio/autocomplete_project_commands_execu_62db0f59.txt', 'c-original/commands.txt'], target: 'c-original/commands.txt'},
      ];

      for (const item of originalMappings) {
        for (const srcPath of item.sources) {
          const full = path.resolve(rootDir, srcPath);
          if (fs.existsSync(full)) {
            files.push({path: item.target, content: fs.readFileSync(full, 'utf8')});
            break;
          }
        }
      }

      files.sort((a, b) => a.path.localeCompare(b.path));
      return `export const projectFiles = ${JSON.stringify(files)};`;
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      projectBundlePlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

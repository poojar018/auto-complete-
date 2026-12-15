import JSZip from 'jszip';
import {projectFiles, type ProjectBundleFile} from 'virtual:project-bundle';
import {ORIGINAL_WORDS_TXT} from './defaultData';
import {generateProjectReadme, generateStandaloneHtml} from './standaloneTemplate';

export function buildExportFileList(currentWordsTxt: string): ProjectBundleFile[] {
  const files: ProjectBundleFile[] = projectFiles.map((file) => ({...file}));

  files.push({
    path: 'words.txt',
    content: currentWordsTxt || ORIGINAL_WORDS_TXT,
  });

  files.push({
    path: 'standalone.html',
    content: generateStandaloneHtml(currentWordsTxt || ORIGINAL_WORDS_TXT),
  });

  files.push({
    path: 'README.md',
    content: generateProjectReadme(),
  });

  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export async function downloadProjectZip(
  currentWordsTxt: string,
): Promise<{fileCount: number; blobSize: number}> {
  const zip = new JSZip();
  const rootFolder = zip.folder('autocomplete-web-project');
  if (!rootFolder) {
    throw new Error('Could not initialize ZIP archive.');
  }

  const files = buildExportFileList(currentWordsTxt);
  for (const file of files) {
    rootFolder.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'autocomplete-web-project.zip';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {fileCount: files.length, blobSize: blob.size};
}

/// <reference types="vite/client" />

declare module 'virtual:project-bundle' {
  export interface ProjectBundleFile {
    path: string;
    content: string;
  }
  export const projectFiles: ProjectBundleFile[];
}

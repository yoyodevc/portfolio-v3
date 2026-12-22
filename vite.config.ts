import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import mdx from '@mdx-js/rollup';
import remarkGfm from 'remark-gfm';
import remarkFrontmatter from 'remark-frontmatter';
import remarkMdxFrontmatter from 'remark-mdx-frontmatter';
import rehypeSlug from 'rehype-slug';
import { parse } from 'yaml';
import { rehypeTodo } from './src/lib/rehype-todo.mjs';

const md = mdx({ remarkPlugins: [remarkGfm, remarkFrontmatter, remarkMdxFrontmatter], rehypePlugins: [rehypeSlug, rehypeTodo] });
// "?meta" gives the facts about a case study without its body, so the home page can list the work
// without downloading the full text of every case study.
const transform = md.transform!;
md.transform = function (code, id) {
  if (!id.endsWith('.mdx?meta')) return (transform as Function).call(this, code, id);
  const source = readFileSync(id.replace('?meta', ''), 'utf8');
  const frontmatter = parse(source.match(/^---\n([\s\S]+?)\n---/)![1]);
  const meta = {
    ...frontmatter,
    headings: [...source.matchAll(/^## (.+?)\s*$/gm)].map((h) => h[1]),
    hasFig1: source.includes('figure="Fig. 1"'),
    showsLead: source.includes(`src="${frontmatter.screenshot.src}"`),
  };
  return { code: `export default ${JSON.stringify(meta)}`, map: null };
};

export default defineConfig(({ isPreview }) => ({
  // Preview serves the prerendered files as Netlify would; dev falls back to index.html for any path.
  appType: isPreview ? "mpa" : "spa",
  plugins: [
    { enforce: "pre", ...md },
    react(),
  ],
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
}));

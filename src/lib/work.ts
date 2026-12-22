import type { MDXProps } from 'mdx/types';
import type { ComponentType } from 'react';

export type Work = {
  id: string; title: string; summary: string; role: string; roleNote?: string; timeline: string; year: string;
  stack: string[]; links?: { label: string; href?: string }[];
  screenshot: { src?: string; caption: string };
  order: number; headings: string[];
  /** The body already has a "Fig. 1", or already shows the lead screenshot. */
  hasFig1: boolean; showsLead: boolean;
};

type Meta = Omit<Work, 'id'>;
const metas = import.meta.glob<Meta>('../content/work/*.mdx', { eager: true, query: '?meta', import: 'default' });
const idOf = (path: string) => path.split('/').pop()!.replace('.mdx', '');

export const work: Work[] = Object.entries(metas)
  .map(([path, meta]) => ({ ...meta, id: idOf(path) }))
  .sort((a, b) => a.order - b.order);

// The text of a case study is its own download. Load it before rendering its page.
const loaders = import.meta.glob<ComponentType<MDXProps>>('../content/work/*.mdx', { import: 'default' });
export const bodies: Record<string, ComponentType<MDXProps>> = {};
export async function loadBody(id?: string) {
  const path = Object.keys(loaders).find((p) => idOf(p) === id);
  if (path && id) bodies[id] = await loaders[path]();
}

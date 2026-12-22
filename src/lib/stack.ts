// The tech stack section. Only tools named somewhere in the case studies, "Smaller things",
// experience or "How I work". Edit the groups freely.
export const stackGroups: { label: string; tools: string[] }[] = [
  { label: 'Frontend', tools: ['React', 'TypeScript', 'Vite', 'React Three Fiber', 'Zustand', 'Leaflet', 'PWA'] },
  { label: 'Mobile', tools: ['React Native', 'Expo', 'Flutter'] },
  { label: 'Backend', tools: ['Laravel', 'PHP', 'Node.js', 'Express', 'Prisma', 'JWT'] },
  { label: 'Data', tools: ['MySQL', 'MariaDB', 'PostgreSQL', 'Supabase', 'MongoDB', 'Firebase'] },
  { label: 'Infra and tools', tools: ['Docker', 'NGINX', 'Netlify', 'GitHub'] },
  { label: 'AI tools', tools: ['Claude Code', 'ChatGPT Codex', 'Higgsfield'] },
];

// Logos are symbols in public/icons.svg, named after the tool. These have none there.
const plain = ['Zustand', 'ChatGPT Codex', 'Higgsfield'];
export const logo = (name: string) => plain.includes(name) ? null : name.replace(' Native', '').toLowerCase().replace(/[^a-z]+/g, '-');

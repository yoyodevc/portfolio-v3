// Home page copy. Edit text here.
export const now = 'Now: getting DRRMO EAMS ready for deployment and its field test. Updated December 2026.';

// Smaller things. `live` and `shot` are optional: an entry with a shot shows it as a picture. Shots live in public/images/smaller/.
export type Small = { name: string; repo: string; live?: string; shot?: string; text: string; stack: string[] };

export const smaller: Small[] = [
  {
    name: 'Pokémon Battle Simulator',
    repo: 'https://github.com/yoyodevc/Pokemon-Battle-Simulator',
    live: 'https://pokemon-battle-simulator-jfl.netlify.app/',
    shot: '/images/smaller/pokemon-battle-simulator.jpg',
    text: "a pure TypeScript battle engine with a seedable PRNG so tests assert exact results, plus an API client with a 7-day IndexedDB cache, request dedup, a 6-request concurrency cap and retry with backoff to respect PokéAPI's fair-use rules.",
    stack: ['React', 'TypeScript', 'Firebase', 'Netlify Functions'],
  },
  {
    name: 'Moby Dick, scene by scene',
    repo: 'https://github.com/yoyodevc/moby-dick',
    live: 'https://jlf-moby-dick.netlify.app/',
    shot: '/images/smaller/moby-dick.jpg',
    text: 'fifteen cut-away dioramas of Moby-Dick on one printed risograph sheet, all drawn in code on a single Canvas 2D element, with no images, fonts or libraries. A four-ink halftone pass with misregistration prints the sheet in on load, then a tour pans and zooms between the scenes.',
    stack: ['JavaScript', 'Canvas 2D', 'One HTML file'],
  },
  {
    name: 'Keld Sounding 300',
    repo: 'https://github.com/yoyodevc/keld-sounding',
    live: 'https://jfl-keld-3d.netlify.app/',
    shot: '/images/smaller/keld-sounding.jpg',
    text: 'a scroll-driven product page for a 300 m dive watch. The watch is modelled in code, in millimetres, and goes from technical drawing to solid steel as you descend past a depth gauge, then comes apart part by part. Textures are drawn procedurally.',
    stack: ['Three.js', 'WebGL', 'Lenis', 'One HTML file'],
  },
  {
    name: 'ChatLab',
    repo: 'https://github.com/yoyodevc/chatlab',
    text: 'WebSocket chat behind an NGINX gateway with rate limits, versioned APIs, JWT auth and role-based permissions.',
    stack: ['Node', 'NGINX', 'Docker'],
  },
  {
    name: 'Student Records API',
    repo: 'https://github.com/yoyodevc/mit202-student-records-api',
    text: 'Laravel REST API on MySQL and Supabase PostgreSQL.',
    stack: ['PHP', 'Laravel', 'MySQL', 'PostgreSQL'],
  },
];

export const howIWork =
  "I plan before I code. For DRRMO EAMS I wrote the project plan, module boundaries, database design, security checklist and a 53-story backlog before the first feature. I keep PRs small, one story each, with tests and CI on every change. I use AI coding tools, mainly Claude Code, inside that structure: one session per module, scoped to its own folders, with rules it can't break. I write things down so someone else can pick the work up, which is also most of what remote work is.";

// The four facts beside "How I work", each taken from the paragraph above. Edit or remove freely.
// `words` is the part of the paragraph a fact points back to; it has to match the paragraph exactly.
export const howFacts = [
  { words: 'a 53-story backlog before the first feature', big: '53', text: 'stories in the DRRMO EAMS backlog, written before the first feature' },
  { words: 'I keep PRs small, one story each', big: '1', text: 'story per PR, kept small' },
  { words: 'with tests and CI on every change', big: 'CI', text: 'and tests on every change' },
  { words: 'one session per module, scoped to its own folders', big: '1', text: 'Claude Code session per module, scoped to its own folders' },
];

export const teaching =
  "I taught OOP, Fundamentals of Database Systems, DSA, Computer Programming 2 and IoT at ZPPSU. I also mentored student teams for hackathons and advised the campus publication.";

export const experience = [
  {
    role: 'College Instructor / Visiting Lecturer',
    where: 'Zamboanga Peninsula Polytechnic State University',
    when: 'Aug 2025 to Dec 2026',
    place: 'Zamboanga, PH',
    text: 'Taught OOP, Fundamentals of Database Systems, DSA, Computer Programming 2 and IoT. Publication adviser, hackathon mentor, esports coach, contributed to faculty system projects.',
  },
  {
    role: 'Freelance Developer',
    where: '',
    when: '2025 to present',
    place: 'remote',
    text: 'Small web and mobile apps for clients, solo and with small teams: React and Flutter front ends, Express and PHP back ends, MongoDB and MySQL, IoT integrations.',
  },
];

export const education = [
  {
    degree: 'Master in Information Technology',
    where: 'Western Mindanao State University',
    when: 'in progress, expected May 2028',
    text: 'DRRMO EAMS is my project in this program.',
  },
  {
    degree: 'BS Information Technology',
    where: 'Western Mindanao State University',
    when: '2021 to 2025',
    text: 'Best Capstone Award for Hatchify, a real-time egg incubator monitoring and alert system (mobile app and IoT hardware), done with WMSU-WESMAARDEC.',
  },
];

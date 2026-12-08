/**
 * Skill vocabulary used by the offline (no-AI) extractors and by the matcher to
 * normalise skill names ("ReactJS" == "React"). Canonical name first, then aliases.
 * This is a recognition list only — it is never used to ADD skills to a profile.
 */

const TECH: string[][] = [
  // Languages
  ["JavaScript", "js", "ecmascript", "es6"], ["TypeScript", "ts"], ["Python", "python3"], ["Java"], ["Kotlin"], ["Scala"],
  ["C", "c language"], ["C++", "cpp"], ["C#", "csharp", "c sharp"], ["Go", "golang"], ["Rust"], ["Ruby"], ["PHP"], ["Swift"],
  ["Objective-C"], ["R", "r language"], ["MATLAB"], ["Perl"], ["Dart"], ["Elixir"], ["Haskell"], ["Clojure"], ["Lua"],
  ["Bash", "shell scripting", "shell", "bash scripting"], ["PowerShell"], ["SQL"], ["PL/SQL", "plsql"], ["T-SQL", "tsql"],
  ["HTML", "html5"], ["CSS", "css3"], ["Sass", "scss"], ["GraphQL"], ["Solidity"], ["VBA"], ["COBOL"], ["Deluge"],
  // Frontend
  ["React", "react.js", "reactjs"], ["Next.js", "nextjs", "next js"], ["Vue.js", "vue", "vuejs"], ["Nuxt", "nuxt.js"],
  ["Angular", "angularjs", "angular.js"], ["Svelte", "sveltekit"], ["Redux"], ["Tailwind CSS", "tailwind", "tailwindcss"],
  ["Bootstrap"], ["Material UI", "mui"], ["jQuery"], ["Webpack"], ["Vite"], ["React Native"], ["Flutter"], ["Expo"],
  ["Storybook"], ["Three.js", "threejs"], ["D3.js", "d3"],
  // Backend
  ["Node.js", "node", "nodejs", "node js"], ["Express", "express.js", "expressjs"], ["NestJS", "nest.js"], ["Django"],
  ["Flask"], ["FastAPI"], ["Spring Boot", "spring", "springboot"], ["Ruby on Rails", "rails"], ["Laravel"], [".NET", "dotnet", "asp.net", ".net core"],
  ["gRPC"], ["REST APIs", "rest", "restful", "rest api", "restful apis", "rest apis"], ["Microservices", "microservice"],
  ["WebSockets", "websocket"], ["Kafka", "apache kafka"], ["RabbitMQ"], ["Celery"], ["Redis"], ["Elasticsearch", "elastic search"],
  // Data stores
  ["PostgreSQL", "postgres", "postgresql"], ["MySQL"], ["SQLite"], ["MongoDB", "mongo"], ["DynamoDB"], ["Cassandra"],
  ["Oracle Database", "oracle db"], ["SQL Server", "mssql", "microsoft sql server"], ["Supabase"], ["Firebase"], ["Snowflake"],
  ["BigQuery"], ["Redshift"], ["Databricks"],
  // Cloud & DevOps
  ["AWS", "amazon web services"], ["Azure", "microsoft azure"], ["Google Cloud", "gcp", "google cloud platform"],
  ["Docker"], ["Kubernetes", "k8s"], ["Terraform"], ["Ansible"], ["Jenkins"], ["GitHub Actions"], ["GitLab CI", "gitlab ci/cd"],
  ["CI/CD", "ci cd", "continuous integration"], ["Linux"], ["Nginx"], ["Serverless"], ["AWS Lambda", "lambda"], ["Vercel"],
  ["Prometheus"], ["Grafana"], ["Datadog"], ["Git"], ["Helm"],
  // Data / ML
  ["Machine Learning", "ml"], ["Deep Learning"], ["NLP", "natural language processing"], ["Computer Vision"],
  ["TensorFlow"], ["PyTorch"], ["scikit-learn", "sklearn"], ["Pandas"], ["NumPy"], ["Spark", "apache spark", "pyspark"],
  ["Airflow", "apache airflow"], ["dbt"], ["ETL"], ["Data Analysis", "data analytics"], ["Data Visualization"],
  ["Power BI", "powerbi"], ["Tableau"], ["Excel", "microsoft excel", "ms excel"], ["Statistics"], ["LLMs", "large language models", "llm"],
  ["Generative AI", "genai", "gen ai"], ["Prompt Engineering"], ["LangChain"], ["RAG", "retrieval augmented generation"],
  ["Hugging Face", "huggingface"], ["OpenCV"], ["Jupyter"],
  // Testing / quality
  ["Jest"], ["Vitest"], ["Cypress"], ["Playwright"], ["Selenium"], ["JUnit"], ["pytest"], ["Unit Testing"], ["TDD", "test driven development"],
  // Practices / tools
  ["Agile"], ["Scrum"], ["Kanban"], ["Jira"], ["Confluence"], ["Figma"], ["System Design"], ["OOP", "object oriented programming"],
  ["Data Structures"], ["Algorithms"], ["Security", "application security", "cybersecurity"], ["OAuth"], ["SEO"],
  ["Salesforce"], ["SAP"], ["Zoho CRM", "zoho"], ["HubSpot"], ["ServiceNow"], ["Shopify"], ["WordPress"],
  ["Product Management"], ["Project Management"], ["Business Analysis"], ["UX Design", "ux"], ["UI Design", "ui"],
  ["Digital Marketing"], ["Accounting"], ["Financial Modeling"], ["Six Sigma"], ["ITIL"],
];

const SOFT: string[][] = [
  ["Communication", "communication skills", "verbal communication", "written communication"], ["Leadership", "team leadership"],
  ["Teamwork", "team player", "collaboration", "collaborative"], ["Problem Solving", "problem-solving"], ["Mentoring", "coaching"],
  ["Stakeholder Management"], ["Time Management"], ["Critical Thinking"], ["Adaptability"], ["Attention to Detail", "detail-oriented", "detail oriented"],
  ["Ownership"], ["Presentation Skills", "presenting"], ["Negotiation"], ["Customer Focus", "customer service"], ["Creativity"],
  ["Analytical Skills", "analytical thinking", "analytical"], ["Decision Making"], ["Conflict Resolution"],
];

export interface SkillEntry {
  canonical: string;
  aliases: string[];
  kind: "technical" | "soft";
}

export const SKILLS: SkillEntry[] = [
  ...TECH.map(([c, ...a]) => ({ canonical: c, aliases: a, kind: "technical" as const })),
  ...SOFT.map(([c, ...a]) => ({ canonical: c, aliases: a, kind: "soft" as const })),
];

const ALIAS_INDEX = new Map<string, SkillEntry>();
for (const s of SKILLS) {
  ALIAS_INDEX.set(normaliseKey(s.canonical), s);
  for (const a of s.aliases) ALIAS_INDEX.set(normaliseKey(a), s);
}

export function normaliseKey(s: string) {
  return s.toLowerCase().replace(/[’']/g, "").replace(/\s+/g, " ").trim();
}

/** Map any skill string to its canonical form when known; otherwise return trimmed input. */
export function canonicalSkill(s: string): string {
  const hit = ALIAS_INDEX.get(normaliseKey(s));
  return hit ? hit.canonical : s.trim();
}

export function skillKind(s: string): "technical" | "soft" | "unknown" {
  return ALIAS_INDEX.get(normaliseKey(s))?.kind ?? "unknown";
}

/** Compare two skill names using canonicalisation. */
export function sameSkill(a: string, b: string) {
  return normaliseKey(canonicalSkill(a)) === normaliseKey(canonicalSkill(b));
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PATTERNS: { entry: SkillEntry; re: RegExp }[] = SKILLS.flatMap((entry) =>
  [entry.canonical, ...entry.aliases]
    // very short / ambiguous tokens are only matched in their exact canonical case later
    .filter((t) => t.length > 1 || entry.canonical === t)
    .map((term) => ({
      entry,
      re: new RegExp(`(^|[^A-Za-z0-9+#.])${escapeRe(term)}(?=$|[^A-Za-z0-9+#]|\\.(\\s|$))`, term.length <= 2 ? "" : "i"),
    })),
);

/** Find known skills mentioned anywhere in free text. Order = order of first mention. */
export function findSkillsInText(text: string, kind?: "technical" | "soft"): string[] {
  const found = new Map<string, number>();
  for (const { entry, re } of PATTERNS) {
    if (kind && entry.kind !== kind) continue;
    if (found.has(entry.canonical)) continue;
    // Single-letter languages (C, R) are only accepted inside skill lists, see cv.ts
    if (entry.canonical.length === 1) continue;
    const m = re.exec(text);
    if (m) found.set(entry.canonical, m.index);
  }
  return [...found.entries()].sort((a, b) => a[1] - b[1]).map(([k]) => k);
}

export function uniqueSkills(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const s = canonicalSkill(raw);
    const k = normaliseKey(s);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

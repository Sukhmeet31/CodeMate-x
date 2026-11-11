export const LIMITS = { files: 120, fileBytes: 128 * 1024, totalBytes: 3 * 1024 * 1024 };
const encoder = new TextEncoder();
const excludedParts =
  /(^|\/)(node_modules|\.git|dist|build|coverage|\.next|\.venv|vendor|\.cache)(\/|$)/i;
const secretName =
  /(^|\/)(\.env(?!\.example$|\.sample$)[^/]*|[^/]*(?:credentials|secrets?)[^/]*|id_rsa|id_ed25519)$|\.(pem|key|p12|pfx)$/i;
const textName =
  /\.(js|jsx|ts|tsx|mjs|cjs|json|html|css|scss|sass|less|md|mdx|txt|yml|yaml|toml|py|go|rs|java|sql|vue|svelte|sh|rb|php|c|cpp|h|xml|svg)$/i;
const lockName = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/;
export const byteLength = (text) => encoder.encode(text).length;
export const containsPrivateKey = (text) =>
  /-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----/.test(text);

export function safePath(path) {
  if (
    typeof path !== 'string' ||
    !path ||
    path.length > 300 ||
    /[\x00-\x1f:]/.test(path) ||
    path.startsWith('/') ||
    path.startsWith('\\') ||
    path.split(/[\\/]/).some((p) => !p || p === '.' || p === '..')
  )
    throw new Error('Invalid source file path.');
  return path.replaceAll('\\', '/');
}

export function isSourcePath(path) {
  return (
    !excludedParts.test(path) &&
    !secretName.test(path) &&
    !lockName.test(path) &&
    (textName.test(path) ||
      /(^|\/)(Dockerfile|Makefile|\.gitignore|\.env\.example|\.env\.sample)$/i.test(path))
  );
}

export function normalizeFiles(input) {
  if (!Array.isArray(input) || input.length > 20000)
    throw new Error('Choose a smaller project folder.');
  const files = [];
  const paths = new Set();
  let excluded = 0;
  let total = 0;
  for (const entry of input) {
    const path = safePath(entry?.path);
    if (!isSourcePath(path)) {
      excluded++;
      continue;
    }
    if (typeof entry.content !== 'string') throw new Error(`Expected text in ${path}.`);
    const bytes = byteLength(entry.content);
    if (
      bytes > LIMITS.fileBytes ||
      entry.content.includes('\0') ||
      containsPrivateKey(entry.content)
    ) {
      excluded++;
      continue;
    }
    if (paths.has(path)) throw new Error(`Duplicate file path: ${path}`);
    paths.add(path);
    total += bytes;
    if (total > LIMITS.totalBytes)
      throw new Error('Projects can contain up to 3 MiB of source text.');
    files.push({ path, content: entry.content });
    if (files.length > LIMITS.files) throw new Error('Import up to 120 source files at a time.');
  }
  if (!files.length)
    throw new Error(
      'No supported source files found. Choose a folder containing code or documentation.',
    );
  return { files: files.sort((a, b) => a.path.localeCompare(b.path)), excluded, totalBytes: total };
}

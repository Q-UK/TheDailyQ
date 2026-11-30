// Bundles the API into a single file and stages a self-contained deploy
// folder (.deploy/api) so SWA doesn't need to run npm install on workspaces.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const out = '../.deploy/api';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  entryPoints: ['src/main.ts'],
  outfile: `${out}/dist/main.js`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  // Provided by the Functions worker at runtime.
  external: ['@azure/functions-core'],
  // Some bundled CJS deps call require(); give ESM output a working one.
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
});

cpSync('host.json', `${out}/host.json`);
writeFileSync(
  `${out}/package.json`,
  JSON.stringify({ name: 'qualco-wordle-api', type: 'module', main: 'dist/main.js' }, null, 2),
);
console.log(`API staged in ${out}`);

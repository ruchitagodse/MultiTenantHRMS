// Node's native TypeScript support lets these service tests run without a build
// subprocess. Resolve the same @ alias and extensionless imports as Next.js.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
registerHooks({
  resolve(specifier, context, nextResolve) {
    const candidate = specifier.startsWith('@/')
      ? pathToFileURL(resolve(root, 'src', specifier.slice(2))).href
      : specifier.startsWith('.') ? new URL(specifier, context.parentURL).href : null;
    if (candidate) {
      for (const suffix of ['', '.ts', '/index.ts']) {
        const url = `${candidate}${suffix}`;
        if (existsSync(fileURLToPath(url)) && /\.(?:m?[jt]s)$/.test(url)) return nextResolve(url, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

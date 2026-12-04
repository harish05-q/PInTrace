import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import postcss from 'postcss';

const require = createRequire(import.meta.url);
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--noEmit', '--noUnusedLocals',
  '--noUnusedParameters', '--noFallthroughCasesInSwitch', '--forceConsistentCasingInFileNames'], {stdio:'inherit'});
for (const file of readdirSync('app').filter(file => file.endsWith('.css'))) {
  postcss.parse(readFileSync('app/'+file,'utf8'),{from:'app/'+file});
}
console.log('Frontend lint passed (strict TypeScript checks and CSS parsing).');

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, relative, dirname } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const files = [...new Set(execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean))];
const failures = [];
for (const file of files) {
  if (/(^|\/)(node_modules|dist|coverage|\.git)(\/|$)|\.(pem|key|log|csv|xlsx|bak|sql\.gz)$|ethereal_links|service.account.*\.json|credentials.*\.json/i.test(file)) failures.push(`${file}: forbidden artifact`);
  if (/(^|\/)\.env(?:\.|$)/.test(file) && !file.endsWith('.example')) failures.push(`${file}: local environment file`);
  const content = readFileSync(resolve(root, file), 'utf8');
  const corporate = new RegExp(['kyanon', 'digital'].join('\.'), 'i');
  if (corporate.test(content)) failures.push(`${file}: original organization reference`);
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content) && !file.startsWith('api/test/')) failures.push(`${file}: private key material`);
  if (/https:\/\/ethereal\.email\/message\//.test(content)) failures.push(`${file}: email preview link`);
  if (process.argv.includes('--export')) {
    const target = resolve(root, '.verification/shareable', file);
    if (relative(resolve(root, '.verification/shareable'), target).startsWith('..')) throw new Error('Invalid export path');
    mkdirSync(dirname(target), { recursive: true }); copyFileSync(resolve(root, file), target);
  }
}
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else console.log(`Shareable checks passed: ${files.length} files. Local env, dependencies, artifacts and original history excluded. Run a dedicated secret scanner before publishing.`);

// CHECK 15: nothing in the repository that only works on one computer (1.19.25). A link committed by
// mistake (resources/models → a path on the computer that made it) broke the model download every
// installer build needs. Links are refused; so are the speech models and other downloads.
import { execFileSync } from 'child_process';

const files = execFileSync('git', ['ls-files', '-s'], { encoding: 'utf8' }).trim().split('\n');
const links = files.filter((l) => l.startsWith('120000 ')).map((l) => l.split('\t')[1]);
const downloads = files.map((l) => l.split('\t')[1]).filter((f) => /^resources\/models(\/|$)/.test(f));
const problems = [
  ...links.map((f) => `${f} is a link to somewhere on one computer; commit the file itself, or nothing`),
  ...downloads.map((f) => `${f} is downloaded by npm run models; it must not be committed`),
];
if (problems.length) {
  console.error(`❌ ${problems.length} file(s) that only work on one computer:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`✅ ${files.length} files, none that only work on one computer`);

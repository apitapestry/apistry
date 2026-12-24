import AdmZip from 'adm-zip';
import { execFileSync } from 'node:child_process';
import { copyFile, cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const outputDir = 'dist-lambda';
const stagingDir = path.join(outputDir, 'package');
const zipPath = path.join(outputDir, 'apistry-lambda.zip');

await rm(stagingDir, { recursive: true, force: true });
await mkdir(stagingDir, { recursive: true });

await cp('dist', path.join(stagingDir, 'dist'), { recursive: true });
await cp('docs-site/static/contracts', path.join(stagingDir, 'contracts'), { recursive: true });
await copyFile('package.json', path.join(stagingDir, 'package.json'));
await copyFile('package-lock.json', path.join(stagingDir, 'package-lock.json'));
await writeFile(path.join(stagingDir, 'index.js'), "export { handler } from './dist/index.js';\n");

execFileSync('npm', ['ci', '--omit=dev'], {
    cwd: stagingDir,
    stdio: 'inherit'
});

const zip = new AdmZip();
zip.addLocalFolder(stagingDir);
zip.writeZip(zipPath);

console.log(`Lambda package created: ${zipPath}`);

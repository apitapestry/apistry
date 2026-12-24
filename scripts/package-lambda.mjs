import { execFileSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { copyFile, cp, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';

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

const entries = await readdir(stagingDir, { recursive: true, withFileTypes: true });
const zip = new yazl.ZipFile();
zip.on('error', error => zip.outputStream.destroy(error));

for (const entry of entries) {
    const filePath = path.join(entry.parentPath, entry.name);
    const archivePath = path.relative(stagingDir, filePath).split(path.sep).join('/');
    if (entry.isDirectory()) {
        zip.addEmptyDirectory(archivePath);
    } else {
        zip.addFile(filePath, archivePath);
    }
}

const temporaryZipPath = `${zipPath}.tmp`;
try {
    zip.end();
    await pipeline(zip.outputStream, createWriteStream(temporaryZipPath));
    await rename(temporaryZipPath, zipPath);
} finally {
    await rm(temporaryZipPath, { force: true });
}

console.log(`Lambda package created: ${zipPath}`);

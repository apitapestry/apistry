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
await rm(path.join(stagingDir, 'dist', 'db', 'sqlite'), { recursive: true, force: true });
await cp('docs-site/static/contracts', path.join(stagingDir, 'contracts'), { recursive: true });
await copyFile('package.json', path.join(stagingDir, 'package.json'));
await copyFile('package-lock.json', path.join(stagingDir, 'package-lock.json'));
await writeFile(path.join(stagingDir, 'index.js'), "export { handler } from './dist/index.js';\n");

// Install production dependencies and remove SQLite from the staged manifest and lockfile.
execFileSync('npm', ['uninstall', 'better-sqlite3', '--omit=dev'], {
    cwd: stagingDir,
    stdio: 'inherit'
});

const modulesDir = path.join(stagingDir, 'node_modules');

// Exclude development fixtures and browser bundles unused by the server's Node.js imports.
const developmentPaths = [
    'fastify/test',
    'fastify/examples',
    '@fastify/static/test',
    '@fastify/static/example',
    '@fastify/swagger-ui/node_modules/@fastify/static/test',
    '@fastify/swagger-ui/node_modules/@fastify/static/example',
    'pino/test',
    'pino/benchmarks',
    'libphonenumber-js/bundle'
];
await Promise.all(developmentPaths.map(target => rm(path.join(modulesDir, target), { recursive: true, force: true })));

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

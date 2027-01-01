import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { handler } from '../../src/index.js';
import { useTestServer } from './server.js';

const contract = 'docs-site/static/contracts/recipes.v1.yaml';
const harness = useTestServer(contract, { logLevel: 'silent' });
const fixtures = [
    ['techgalaxy.jpg', 'image/jpeg'],
    ['cars-api.png', 'image/png']
];
let server;

beforeAll(async () => {
    await harness.setup();
    server = harness.getServer();
});
afterAll(harness.teardown);

async function uploadRequest(filename, type, bytes) {
    const form = new FormData();
    form.set('altText', filename);
    if (bytes) form.set('file', new Blob([bytes], { type }), filename);
    const body = new Response(form);
    return {
        method: 'POST',
        url: '/v1/images',
        headers: { 'content-type': body.headers.get('content-type') },
        payload: Buffer.from(await body.arrayBuffer())
    };
}

async function upload(filename, type, bytes) {
    return server.inject(await uploadRequest(filename, type, bytes));
}

it.each(fixtures)('stores %s and exposes its metadata separately from the original bytes', async (filename, type) => {
    const bytes = await readFile(`docs-site/static/images/${filename}`);
    const result = await upload(filename, type, bytes);
    expect(result.statusCode).toBe(201);
    const image = result.json();
    expect(image.imageId).toMatch(/^[0-9a-f-]{36}$/);
    expect(image).toEqual({
        imageId: image.imageId,
        src: `/v1/images/${image.imageId}`,
        contentType: type,
        altText: filename
    });

    const list = await server.inject('/v1/images?altText=*' + filename.toUpperCase());
    expect(list.json()).toEqual({ contentRange: 'items 0-0/1', results: [image] });
    const metadata = await server.inject({ url: image.src, headers: { accept: 'application/json' } });
    expect(metadata.json()).toEqual(image);
    const download = await server.inject(image.src);
    expect(download.headers['content-type']).toBe(type);
    expect(download.rawPayload.equals(bytes)).toBe(true);
    const unsupported = await server.inject({ url: image.src, headers: { accept: 'text/plain' } });
    expect(unsupported.statusCode).toBe(406);
});

it.for([
    ['default configuration', undefined, undefined],
    ['SQLite via DB_CONN', 'sqlite://IN-MEMORY-DB', undefined],
    ['SQLite via CONFIG', undefined, 'tests/fixtures/apistry-cli.config.yml']
])('requires a Lambda database for %s', async ([_label, dbConnection, config], { onTestFinished }) => {
    onTestFinished(() => vi.unstubAllEnvs());
    vi.stubEnv('DB_CONN', dbConnection);
    vi.stubEnv('CONFIG', config);

    await expect(handler({}, {})).rejects.toThrow('Lambda requires a PostgreSQL or MongoDB connection.');
});

it.for(fixtures)('preserves %s through the Lambda proxy', async ([filename, type], { onTestFinished }) => {
    onTestFinished(() => vi.unstubAllEnvs());
    vi.stubEnv('CONTRACT', contract);
    // Reuse the adapter initialized by the in-memory test harness.
    vi.stubEnv('DB_CONN', 'postgresql://localhost/apistry');
    vi.stubEnv('LOG_LEVEL', 'silent');
    vi.stubEnv('CONFIG', undefined);
    vi.stubEnv('API_KEY', undefined);
    const bytes = await readFile(`docs-site/static/images/${filename}`);
    const request = await uploadRequest(filename, type, bytes);
    const created = await handler({
        version: '2.0',
        rawPath: request.url,
        requestContext: { http: { method: request.method } },
        headers: request.headers,
        isBase64Encoded: true,
        body: request.payload.toString('base64')
    }, {});
    expect(created.statusCode).toBe(201);
    expect(created.isBase64Encoded).toBe(false);
    const download = await handler({
        version: '2.0',
        rawPath: JSON.parse(created.body).src,
        requestContext: { http: { method: 'GET' } },
        headers: { accept: 'image/avif,image/webp,image/*,*/*;q=0.8' }
    }, {});
    expect(download.statusCode).toBe(200);
    expect(download.headers['content-type']).toBe(type);
    expect(download.isBase64Encoded).toBe(true);
    expect(Buffer.from(download.body, 'base64').equals(bytes)).toBe(true);
});

it('rejects missing, mislabeled and unsupported files without persisting them', async () => {
    expect((await upload('invalid')).statusCode).toBe(400);
    expect((await upload('invalid', 'image/jpeg', 'not an image')).statusCode).toBe(400);
    expect((await upload('invalid', 'text/plain', 'text')).statusCode).toBe(415);
    expect((await server.inject('/v1/images?altText=invalid')).json()).toEqual({ results: [] });
});

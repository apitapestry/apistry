import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Preflight requests never need a database connection.
vi.mock('../../src/db/index.js', () => ({ initDb: vi.fn() }));

beforeEach(() => {
    vi.resetModules(); // Each case starts a new Lambda proxy.
    vi.stubEnv('CONTRACT', 'docs-site/static/contracts/recipes.v1.yaml');
    vi.stubEnv('DB_CONN', 'postgresql://localhost/apistry');
    vi.stubEnv('API_KEY', 'test-key');
    vi.stubEnv('LOG_LEVEL', 'silent');
    vi.stubEnv('CONFIG', undefined);
    vi.stubEnv('CORS_ORIGINS', undefined);
    vi.stubEnv('CORS_METHODS', undefined);
    vi.stubEnv('CORS_ALLOWED_HEADERS', undefined);
});

afterEach(() => vi.unstubAllEnvs());

async function preflight(origin = 'https://www.apistry.net') {
    const { handler } = await import('../../src/index.js');
    return handler({
        version: '2.0',
        rawPath: '/v1/recipes/9bfe52ee-cc9e-439e-92e4-6e4090ff5dfc',
        requestContext: { http: { method: 'OPTIONS' } },
        headers: {
            origin,
            'access-control-request-method': 'PATCH',
            'access-control-request-headers': 'apikey,content-type'
        }
    }, {});
}

it('allows recipe edits only from configured origins during preflight', async () => {
    vi.stubEnv('CORS_ORIGINS', 'https://example.org, https://www.apistry.net ');
    vi.stubEnv('CORS_METHODS', 'GET,HEAD, POST, PATCH,DELETE');
    vi.stubEnv('CORS_ALLOWED_HEADERS', 'Content-Type,Authorization, apiKey');
    const response = await preflight();
    expect(response.statusCode).toBe(204);
    expect(response.headers).toMatchObject({
        'access-control-allow-origin': 'https://www.apistry.net',
        'access-control-allow-methods': 'GET, HEAD, POST, PATCH, DELETE',
        'access-control-allow-headers': 'Content-Type, Authorization, apiKey'
    });
    const denied = await preflight('https://other.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
});

it.each([undefined, 'https://www.apistry.net'])('keeps default methods and headers with CORS_ORIGINS=%s', async origins => {
    vi.stubEnv('CORS_ORIGINS', origins);
    const response = await preflight();
    expect(response.headers).toMatchObject({
        'access-control-allow-origin': 'https://www.apistry.net',
        'access-control-allow-methods': 'GET, HEAD, POST',
        'access-control-allow-headers': 'Content-Type, Authorization'
    });
});

it('rejects empty list entries at startup', async () => {
    vi.stubEnv('CORS_ORIGINS', 'https://www.apistry.net, ');
    await expect(preflight()).rejects.toThrow('CORS_ORIGINS');
});

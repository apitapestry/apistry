import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getCorsConfig } from '../../src/utils/configHelpers.js';
import { useTestServer } from './server.js';

const CONTRACT_PATH = 'tests/cars.v1.yaml';
const ALLOWED_ORIGIN = 'http://localhost:8080';
const harness = useTestServer(CONTRACT_PATH, {
    cors: getCorsConfig({
        origins: [ALLOWED_ORIGIN, 'null'],
        methods: ['GET', 'HEAD', 'POST', 'PATCH'],
        allowedHeaders: ['Content-Type', 'Authorization', 'apiKey']
    })
});

let server;

beforeAll(async () => {
    await harness.setup();
    server = harness.getServer();
});

afterAll(async () => {
    await harness.teardown();
});

describe('CORS responses', () => {
    it('returns access-control headers for allowed origins on normal requests', async () => {
        const res = await server.inject({
            method: 'GET',
            url: '/v1/cars?color=Testing',
            headers: {
                origin: ALLOWED_ORIGIN
            }
        });

        expect(res.statusCode).toBe(200);
        expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
        expect(res.headers['vary']).toContain('Origin');
    });

    it('handles preflight requests for allowed origins', async () => {
        const res = await server.inject({
            method: 'OPTIONS',
            url: '/v1/cars',
            headers: {
                origin: ALLOWED_ORIGIN,
                'access-control-request-method': 'GET'
            }
        });

        expect(res.statusCode).toBe(204);
        expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    });

    it('allows a file page to preflight an authenticated JSON PATCH', async () => {
        const res = await server.inject({
            method: 'OPTIONS',
            url: '/v1/cars',
            headers: {
                origin: 'null',
                'access-control-request-method': 'PATCH',
                'access-control-request-headers': 'apikey,content-type'
            }
        });

        expect(res.statusCode).toBe(204);
        expect(res.headers['access-control-allow-origin']).toBe('null');
        expect(res.headers['access-control-allow-methods'].split(/,\s*/)).toContain('PATCH');
        expect(res.headers['access-control-allow-headers'].toLowerCase().split(/,\s*/))
            .toEqual(expect.arrayContaining(['apikey', 'content-type']));
    });

    it('does not allow origins outside the allowlist', async () => {
        const res = await server.inject({
            method: 'GET',
            url: '/v1/cars?color=Testing',
            headers: {
                origin: 'http://evil.example'
            }
        });

        expect(res.statusCode).toBe(200);
        expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
});

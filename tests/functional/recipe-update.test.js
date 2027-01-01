import { afterAll, beforeAll, expect, it } from 'vitest';
import { useTestServer } from './server.js';

const harness = useTestServer('docs-site/static/contracts/recipes.v1.yaml', { logLevel: 'silent' });
let server;

beforeAll(async () => {
    await harness.setup();
    server = harness.getServer();
});
afterAll(harness.teardown);

it('patches only supplied recipe fields and preserves the ID', async () => {
    const payload = {
        title: 'Pancakes',
        submittedBy: 'Family Kitchen',
        category: ['breakfast', 'brunch'],
        ingredients: [{ description: '1 cup flour' }],
        steps: [{ instruction: 'Mix the batter.' }]
    };
    const created = await server.inject({ method: 'POST', url: '/v1/recipes', payload });
    expect(created.statusCode).toBe(201);
    const recipe = created.json();
    const url = `/v1/recipes/${recipe.recipeId}`;
    const changes = { category: ['desserts'], submittedBy: 'A. Cook' };
    const updated = await server.inject({ method: 'PATCH', url, payload: changes });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toEqual({ ...recipe, ...changes });
    expect((await server.inject(url)).json()).toEqual(updated.json());
    expect((await server.inject({ method: 'PUT', url, payload })).statusCode).toBe(404);
});

it.each([{}, { ingredients: [] }, { category: ['unknown'] }, { submittedBy: '   ' }])('rejects invalid recipe patches %j', async payload => {
    const url = '/v1/recipes/4ab09622-bcad-4013-9182-2b75d9269cf3';
    expect((await server.inject({ method: 'PATCH', url, payload })).statusCode).toBe(400);
});

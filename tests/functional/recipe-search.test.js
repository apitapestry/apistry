import { afterAll, beforeAll, expect, it } from 'vitest';
import { useTestServer } from './server.js';

const harness = useTestServer('docs-site/static/contracts/recipes.v1.yaml', { logLevel: 'silent' });
const recipe = {
    title: 'Aebleskiver (Pancake Balls)',
    description: 'Round Danish pancakes.',
    submittedBy: 'Family Kitchen',
    category: ['breakfast', 'desserts'],
    ingredients: [{ description: '1 cup flour' }],
    steps: [{ instruction: 'Mix the batter.' }]
};
let server;

beforeAll(async () => {
    await harness.setup();
    server = harness.getServer();
    for (const payload of [recipe, { ...recipe, title: 'Pancakes', category: ['breakfast'], submittedBy: 'Guest Cook' }]) {
        const result = await server.inject({ method: 'POST', url: '/v1/recipes', payload });
        expect(result.statusCode).toBe(201);
    }
});
afterAll(harness.teardown);

it.each([
    [{ title: 'AEBLE*' }, [recipe.title]],
    [{ title: '*(pancake*' }, [recipe.title]],
    [{ description: '*DANISH*', category: 'desserts' }, [recipe.title]],
    [{ title: '*cakes', category: 'desserts' }, []],
    [{ title: '*pancake*', category: 'breakfast' }, [recipe.title, 'Pancakes']],
    [{ submittedBy: 'Family Kitchen' }, [recipe.title]],
    [{ submittedBy: '*guest*', category: 'breakfast' }, ['Pancakes']],
    [{ submittedBy: 'Guest Cook', category: 'desserts' }, []],
    [{ category: 'main' }, []]
])('filters recipes by %j', async (query, titles) => {
    const result = await server.inject({ url: '/v1/recipes', query });
    expect(result.statusCode).toBe(200);
    expect(result.json().results.map(item => item.title).sort()).toEqual(titles);
});

it('returns no recipes for an unknown category filter', async () => {
    const result = await server.inject('/v1/recipes?category=unknown');
    expect(result.statusCode).toBe(200);
    expect(result.json().results).toEqual([]);
});

it.each([
    { category: [] }, { category: ['main', 'main'] }, { category: ['unknown'] }
])('rejects invalid category arrays %j', async ({ category }) => {
    const result = await server.inject({ method: 'POST', url: '/v1/recipes', payload: { ...recipe, category } });
    expect(result.statusCode).toBe(400);
});

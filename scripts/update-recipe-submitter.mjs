import { isDeepStrictEqual } from 'node:util';

const recipesUrl = 'http://localhost:3000/v1/recipes';
const submittedBy = process.argv[2]?.trim();
const currentSubmitter = process.argv[3];
const apiKey = process.env.API_KEY?.trim();

if (!submittedBy || (currentSubmitter !== undefined && !currentSubmitter.trim()) || process.argv.length > 4) {
    throw new Error('Usage: node scripts/update-recipe-submitter.mjs "<new submitter>" ["<current submitter>"]');
}
if (!apiKey) {
    throw new Error('Set API_KEY to the key configured for the local Apistry server.');
}

const recipes = await listRecipes();
const selected = currentSubmitter === undefined ? recipes : recipes.filter(recipe => recipe.submittedBy === currentSubmitter);
const pending = selected.filter(recipe => recipe.submittedBy !== submittedBy);
console.log(`Updating ${pending.length} of ${selected.length} selected recipes through ${recipesUrl}`);

let updated = 0;
for (const { recipeId } of pending) {
    try {
        const result = await requestJson(`${recipesUrl}/${encodeURIComponent(recipeId)}`, {
            method: 'PATCH',
            headers: { apiKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ submittedBy })
        });
        if (result.recipeId !== recipeId || result.submittedBy !== submittedBy) {
            throw new Error('The response did not confirm the requested change.');
        }
        updated++;
    } catch (error) {
        throw new Error(`Stopped on recipe ${recipeId} after ${updated} confirmed updates. ${error.message}`, { cause: error });
    }
}

const verified = await listRecipes();
const verifiedById = new Map(verified.map(recipe => [recipe.recipeId, recipe]));
const pendingIds = new Set(pending.map(recipe => recipe.recipeId));
if (verified.length !== recipes.length || recipes.some(recipe => {
    const expected = pendingIds.has(recipe.recipeId) ? { ...recipe, submittedBy } : recipe;
    return !isDeepStrictEqual(expected, verifiedById.get(recipe.recipeId));
})) {
    throw new Error('The final recipe list differs from the expected submitter-only update.');
}
console.log(`Verified submittedBy=${JSON.stringify(submittedBy)} on all ${selected.length} selected recipes.`);

async function listRecipes() {
    const recipes = await requestJson(recipesUrl);
    if (!Array.isArray(recipes) || recipes.some(recipe => typeof recipe?.recipeId !== 'string' || !recipe.recipeId)) {
        throw new Error('Expected a recipe list with a recipeId on every item.');
    }
    if (new Set(recipes.map(recipe => recipe.recipeId)).size !== recipes.length) {
        throw new Error('The recipe list contains duplicate IDs.');
    }
    return recipes;
}

async function requestJson(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) {
        throw new Error(`${options.method ?? 'GET'} returned HTTP ${response.status}.`);
    }
    return response.json();
}

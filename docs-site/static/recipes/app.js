'use strict';

const API = window.location.protocol === 'file:'
  ? 'http://localhost:3000/v1'
  : 'https://api.apistry.net/v1';
let apiKey = '';
const $ = selector => document.querySelector(selector);
const recipe = $('#recipe'), popup = $('#popup');
const collection = $('#collection');
const collectionTitle = $('#collectionTitle');
const siteTitle = document.title;
const backToRecipes = '<a class="outline back" href="#">Back to recipes</a>';
const toast = $('#toast');
const filterBar = $('#filters');
const searchInput = $('#search');
const submitterSelect = $('#submitter');
const sortSelect = $('#sort');
const pagination = $('#pagination');
const previousPage = $('#previousPage');
const nextPage = $('#nextPage');
const pageNumber = $('#pageNumber');
const pageCount = $('#pageCount');
const pageSize = $('#pageSize');
const resultCount = $('#count');
const results = $('#results');
const refreshButton = $('#refresh');
const accountButton = $('#account');
const allTab = $('[data-tab=all]');
const icons = {
  book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  heart:'M12 21 3.5 12A5.6 5.6 0 0 1 12 5a5.6 5.6 0 0 1 8.5 7Z',
  edit:'m4 16-1 5 5-1L21 7l-4-4Z M14 6l4 4',
  person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  refresh:'M21 4v6h-6M3 20v-6h6M21 10a9 9 0 0 0-17-2M3 14a9 9 0 0 0 17 2',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
  sort:'M3 6h12M3 11h9M3 16h5m11-12v16m-4-4 4 4 4-4',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
  down:'m6 9 6 6 6-6', up:'m6 15 6-6 6 6', close:'M5 5l14 14M19 5 5 19',
  main:'M2 18h20M4 16a8 8 0 0 1 16 0M12 8V5m-2 0h4',
  breakfast:'M2 18h20M7 16a5 5 0 0 1 10 0M12 3v4M4 7l3 3m10 0 3-3M5 21h14',
  sides:'M2 12h20q-1 7-8 8h-4q-7-1-8-8ZM5 12Q2 4 10 7q5-7 7 1 5-1 2 4M10 7l2 5',
  breads:'M5 20V10C-3 4 8 3 12 3s15 1 7 7v10zM9 13h.1m5 3h.1',
  desserts:'M3 12h18v9H3zm0 5q2 2 5 0t5 0 5 0 3 0M6 12V8m6 4V8m6 4V8M6 5V4m6 1V3m6 2V4',
  ingredients:'M2 11h20q-1 7-8 8h-4q-7-1-8-8ZM8 21h8M6 8h5M13 11l6-8',
  steps:'M9 4H4v17h16V4h-5M9 2h6v4H9zM8 11h8m-8 5h6',
  photo:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M14 8h.1',
  plus:'M12 4v16M4 12h16'
};
const icon = (name, size=18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const prose = text => esc(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
const categories = {all:'All recipes',main:'Main dishes',breakfast:'Breakfast',sides:'Sides',breads:'Breads',desserts:'Desserts',appetizers:'Appetizers',brunch:'Brunch',drinks:'Drinks',salads:'Salads',sandwiches:'Sandwiches',sauces:'Sauces',seasonings:'Seasonings',snacks:'Snacks','soups-and-stews':'Soups & stews'};
const label = r => (r.category || []).map(c => esc(categories[c] || c)).join(' · ') || 'Uncategorized';
const API_PAGE_LIMIT = 50;
let tab = 'all', category = 'all', editing = false, busy = false;
let current, draft, images = new Map(), timer;
let currentHash, collectionScroll = 0, collectionLoaded = false, recipeLoad = 0;
let page = 1, collectionLoad = 0, searchTimer, searchIndex;

function read(name, fallback) {
  try { return JSON.parse(localStorage.getItem('thyme.'+name)) ?? fallback; }
  catch { return fallback; }
}
const favorites = new Set(read('favorites', []));
const drafts = new Map(read('drafts', []));
const hasDraft = r => Boolean(apiKey) && drafts.has(r.recipeId);
const displayed = r => hasDraft(r) ? drafts.get(r.recipeId).data : r;
function message(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => toast.hidden = true, 3500);
}

async function request(path, method='GET', body, signal) {
  /** @type {Record<string, string>} */
  const headers = {};
  if (method !== 'GET') {
    if (!apiKey) throw Error('Enter an API key to save changes.');
    headers.apiKey = apiKey;
  }
  if (method === 'PATCH') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  let res;
  try {
    const timeout = AbortSignal.timeout(45000);
    res = await fetch(API+path,{method, headers, body, redirect:'error', cache:'no-store', signal:signal ? AbortSignal.any([signal, timeout]) : timeout});
  } catch {
    if (signal?.aborted) throw signal.reason;
    throw Error('Could not reach Apistry. Check your connection and the API’s browser permissions (CORS).');
  }
  if ([401,403].includes(res.status) && method !== 'GET') {
    throw new Error('Access denied. Check your API key or permissions.', {cause:'access'});
  }
  if (res.status === 413) throw Error('This photo is too large for Apistry. Try a smaller file.');
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(`Apistry returned ${res.status}. ${error?.message || 'Check your changes and try again.'}`, {cause:res.status});
  }
  return res.status === 204 ? null : res.json();
}

const filename = /^[a-z0-9_-]+\.(?:jpe?g|png)$/i;
request('/images').then(list => {
  for (const image of list) images.set(image.imageId,image);
}).catch(() => {});

function photo(id, title='') {
  if (!id) return '<span class="photo"></span>';
  if (typeof id !== 'string') return `<span class="photo"><small>Pending upload<br>${esc(id.name)}</small></span>`;
  const src = API+'/images/'+encodeURIComponent(id);
  const alt = images.get(id)?.altText;
  const text = !alt || filename.test(alt) ? title || alt : alt;
  return `<span class="photo"><img loading="lazy" src="${esc(src)}" alt="${esc(text)}"></span>`;
}
document.addEventListener('error', e => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.matches('.photo img')) img.remove();
}, true);

function filters() {
  const names = Object.keys(categories);
  const extra = names.slice(6);
  const more = extra.includes(category);
  filterBar.innerHTML = names.slice(0,6).map(c =>
    `<button data-cat="${c}" aria-pressed="${c===category}">${icon(c==='all'?'grid':c,17)}${esc(categories[c])}</button>`
  ).join('') + `<label class="more ${more?'active':''}">${more?esc(categories[category]):'More'}${icon('down',15)}
    <select aria-label="More categories"><option value="" disabled ${more?'':'selected'}>More categories</option>
    ${extra.map(c => `<option value="${c}" ${c===category?'selected':''}>${esc(categories[c])}</option>`).join('')}</select></label>`;
}
function setCategory(c) {
  category = c;
  filters();
  load(1);
}
filterBar.onclick = e => {
  const btn = e.target.closest('button');
  if (btn) setCategory(btn.dataset.cat);
};
filterBar.onchange = e => setCategory(e.target.value);

function render(rows, total, offset) {
  resultCount.textContent = rows.length ? `${offset + 1}–${offset + rows.length} of ${total} recipes` : '0 recipes';
  results.innerHTML = rows.map(r => `<article class="card">
    <a class="open" href="#recipe=${encodeURIComponent(r.recipeId)}">
      ${photo(r.coverImageId,r.title)}
      <span class="copy">
        <span class="tag">${hasDraft(r)?'Draft · ':''}${label(r)}</span>
        <h3>${esc(r.title)}</h3>
        <span class="meta">${icon('ingredients',16)}${r.ingredients.length} ingredients <b></b> ${icon('steps',15)}${r.stepCount} steps</span>
      </span>
    </a>
    <button class="heart" aria-label="Favorite ${esc(r.title)}" aria-pressed="${favorites.has(r.recipeId)}" data-fav="${esc(r.recipeId)}">${icon('heart',19)}</button>
  </article>`).join('') || `<div class="empty"><h3>${tab==='favorites'&&!favorites.size?'Tap a heart to save a favorite':tab==='drafts'&&!drafts.size?'No local drafts yet':'No matching recipes'}</h3><button class="outline" id="clear">Show all recipes</button></div>`;
}
results.onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id==='clear') return allTab.click();
  const {fav} = b.dataset;
  if (fav) {
    if (favorites.has(fav)) favorites.delete(fav); else favorites.add(fav);
    try { localStorage.setItem('thyme.favorites',JSON.stringify([...favorites])); }
    catch { message('Favorites are only available in this tab.'); }
    b.setAttribute('aria-pressed',favorites.has(fav));
    if (tab==='favorites') load();
  }
};
/** @type {NodeListOf<HTMLElement>} */
const iconElements = document.querySelectorAll('[data-icon]');
iconElements.forEach(el => el.outerHTML = icon(el.dataset.icon));
for (const type of ['tab','view']) {
  /** @type {NodeListOf<HTMLButtonElement>} */
  const buttons = document.querySelectorAll('[data-'+type+']');
  buttons.forEach(b => b.onclick = () => {
    if (type==='tab' && !recipe.hidden) {
      if (!canLeaveRecipe()) return;
      editing = false;
      window.location.hash = '';
      showLocation();
    }
    buttons.forEach(other=>other.setAttribute('aria-pressed',String(other===b)));
    if (type==='view') results.className = b.dataset.view;
    else {
      tab = b.dataset.tab;
      collectionTitle.textContent = {all:'Recipe collection',favorites:'Favorites',drafts:'Local drafts'}[tab];
      searchInput.value = '';
      submitterSelect.value = '';
      setCategory('all');
    }
  });
}
sortSelect.insertAdjacentHTML('beforebegin','<span id="sortName">Name A–Z</span>');
sortSelect.onchange = e => {
  $('#sortName').textContent = e.target.selectedOptions[0].textContent;
  load(1);
};
searchInput.oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => load(1), 250);
};
submitterSelect.onchange = () => load(1);
pageSize.onchange = () => load(1, true);
previousPage.onclick = () => load(page - 1, true);
nextPage.onclick = () => load(page + 1, true);
pageNumber.onchange = () => load(Math.max(1, Math.min(Number(pageNumber.max), Number(pageNumber.value) || 1)), true);

function recipeCard(r) {
  return {
    recipeId:r.recipeId, title:r.title, description:r.description, category:r.category, submittedBy:r.submittedBy,
    coverImageId:r.imageIds?.[0], ingredients:(r.ingredients || []).map(item => item.description), stepCount:r.steps?.length ?? 0
  };
}

async function fetchRecipeDocuments(query, offset, limit, order, signal) {
  const params = new URLSearchParams({...query, limit:String(limit), offset:String(offset), order});
  const data = await request('/recipes?'+params, 'GET', undefined, signal);
  const range = /^items \d+-\d+\/(\d+)$/.exec(data?.contentRange);
  if (!Array.isArray(data?.results) || (data.results.length && !range)) {
    throw Error('The server did not return a recipe page. Check that Apistry is using the paging contract.');
  }
  return {recipes:data.results, total:range ? Number(range[1]) : offset};
}

async function fetchRecipePage(query, offset, limit, order, signal) {
  const {recipes,total} = await fetchRecipeDocuments(query, offset, limit, order, signal);
  return {rows:recipes.map(recipeCard), total};
}

function recipeImageIds(value) {
  return [...new Set([
    ...(value?.imageIds || []),
    ...(value?.steps || []).flatMap(step => step.imageIds || [])
  ].filter(id => typeof id === 'string'))];
}

async function findReferencedImages(excludedRecipeId) {
  const order = 'recipeId.asc';
  const {recipes:firstPage,total} = await fetchRecipeDocuments({}, 0, API_PAGE_LIMIT, order);
  const referenced = new Set();
  for (const [recipeId, entry] of drafts) {
    if (recipeId === excludedRecipeId) continue;
    for (const imageId of recipeImageIds(entry.data)) referenced.add(imageId);
  }
  const collect = recipes => {
    for (const recipe of recipes) {
      if (recipe.recipeId === excludedRecipeId) continue;
      for (const imageId of recipeImageIds(recipe)) referenced.add(imageId);
    }
  };
  collect(firstPage);

  for (let offset = API_PAGE_LIMIT; offset < total; offset += API_PAGE_LIMIT * 4) {
    const batch = [];
    for (let start = offset; start < Math.min(total, offset + API_PAGE_LIMIT * 4); start += API_PAGE_LIMIT) {
      batch.push(fetchRecipeDocuments({}, start, API_PAGE_LIMIT, order));
    }
    for (const page of await Promise.all(batch)) collect(page.recipes);
  }
  return referenced;
}

function invalidateSearchIndex() {
  searchIndex?.controller.abort();
  searchIndex = undefined;
}

function getSearchIndex(query) {
  const key = JSON.stringify(query);
  if (searchIndex?.key === key) return searchIndex.promise;
  invalidateSearchIndex();
  const controller = new AbortController();
  const cache = {key, controller, loaded:false, promise:scanRecipePages(query, controller.signal)};
  searchIndex = cache;
  cache.promise.then(() => { cache.loaded = true; }, () => {
    if (searchIndex === cache) searchIndex = undefined;
  });
  return cache.promise;
}

async function scanRecipePages(query, signal) {
  const order = 'recipeId.asc';
  const {rows,total} = await fetchRecipePage(query, 0, API_PAGE_LIMIT, order, signal);
  for (let offset = API_PAGE_LIMIT; offset < total; offset += API_PAGE_LIMIT * 4) {
    const batch = [];
    for (let start = offset; start < Math.min(total, offset + API_PAGE_LIMIT * 4); start += API_PAGE_LIMIT) {
      batch.push(fetchRecipePage(query, start, API_PAGE_LIMIT, order, signal));
    }
    for (const result of await Promise.all(batch)) rows.push(...result.rows);
  }
  return rows;
}

async function favoriteCards(ids) {
  const cards = [];
  for (let start = 0; start < ids.length; start += 8) {
    const batch = await Promise.all(ids.slice(start,start+8).map(async id => {
      try {
        return recipeCard(await request('/recipes/'+encodeURIComponent(id)));
      } catch (err) {
        if (err.cause !== 404) throw err;
        return null;
      }
    }));
    cards.push(...batch.filter(Boolean));
  }
  return cards;
}

async function collectionPage(offset, size) {
  const search = searchInput.value.toLowerCase().trim();
  const submitter = submitterSelect.value.trim();
  const sort = sortSelect.value;
  const selectedCategory = category;
  const arraySort = sort==='ingredients' || sort==='steps';
  const query = {};
  if (selectedCategory !== 'all') query.category = selectedCategory;
  if (submitter) query.submittedBy = 'eq.'+submitter;

  if (tab==='all' && !search && !arraySort) {
    if (searchIndex && !searchIndex.loaded) invalidateSearchIndex();
    const order = `title.${sort}`;
    const first = await fetchRecipePage(query, offset, Math.min(size, API_PAGE_LIMIT), order);
    if (offset && !first.rows.length) {
      return { rows:[], total:(await fetchRecipePage(query, 0, 1, order)).total };
    }
    if (size > API_PAGE_LIMIT && first.rows.length === API_PAGE_LIMIT && offset + API_PAGE_LIMIT < first.total) {
      const second = await fetchRecipePage(query, offset + API_PAGE_LIMIT, size - API_PAGE_LIMIT, order);
      first.rows.push(...second.rows);
    }
    first.rows = first.rows.map(row => hasDraft(row) ? recipeCard(displayed(row)) : row);
    return first;
  }

  // The API cannot search ingredient text or order by array length. Only those collection views need the index.
  if (tab!=='all' && searchIndex && !searchIndex.loaded) invalidateSearchIndex();
  const cards = tab==='drafts' ? [...drafts.values()].map(entry => recipeCard(entry.data))
    : tab==='favorites' ? await favoriteCards([...favorites]) : await getSearchIndex(query);
  const terms = search.split(/\s+/);
  const rows = cards.map(row => hasDraft(row) ? recipeCard(displayed(row)) : row).filter(row => {
    if (selectedCategory!=='all' && !row.category?.includes(selectedCategory)) return false;
    if (submitter && row.submittedBy!==submitter) return false;
    const words = [row.title,row.description,label(row),...row.ingredients].join(' ').toLowerCase();
    return terms.every(term => words.includes(term));
  });
  rows.sort((a,b) => {
    const lengthOrder = sort==='ingredients' ? a.ingredients.length-b.ingredients.length
      : sort==='steps' ? a.stepCount-b.stepCount : 0;
    return lengthOrder || a.title.localeCompare(b.title)*(sort==='desc'?-1:1) || a.recipeId.localeCompare(b.recipeId);
  });
  return {rows:rows.slice(offset,offset+size), total:rows.length};
}

async function load(requestedPage=page, scroll=false) {
  clearTimeout(searchTimer);
  const requestId = ++collectionLoad;
  const size = Number(pageSize.value);
  const offset = (requestedPage - 1) * size;
  refreshButton.disabled = true;
  resultCount.textContent = 'Loading recipes…';
  results.replaceChildren();
  previousPage.disabled = nextPage.disabled = pageNumber.disabled = true;
  try {
    const {rows,total} = await collectionPage(offset, size);
    if (requestId !== collectionLoad) return;
    const lastPage = Math.max(1, Math.ceil(total / size));
    if (requestedPage > lastPage) return load(lastPage, scroll);
    page = requestedPage;
    collectionLoaded = true;
    pagination.hidden = false;
    pageNumber.value = String(page);
    pageNumber.max = String(lastPage);
    pageNumber.disabled = lastPage===1;
    pageCount.textContent = String(lastPage);
    previousPage.disabled = page===1;
    nextPage.disabled = page===lastPage;
    render(rows, total, offset);
    if (scroll && recipe.hidden) collectionTitle.scrollIntoView();
  } catch (err) {
    if (requestId !== collectionLoad) return;
    pagination.hidden = true;
    resultCount.textContent = '';
    results.innerHTML = `<div class="empty">${esc(err.message)}<button class="primary" id="retry">Try again</button></div>`;
    $('#retry').onclick = () => load(requestedPage, scroll);
  } finally {
    if (requestId === collectionLoad && recipe.hidden) refreshButton.disabled = false;
  }
}

function recipeIdFromHash() {
  return new URLSearchParams(window.location.hash.slice(1)).get('recipe');
}

function showLocation() {
  const hash = window.location.hash;
  if (hash === currentHash) return;
  if (!canLeaveRecipe()) {
    window.history.pushState(null, '', currentHash || '#');
    return;
  }
  currentHash = hash;

  const recipeId = recipeIdFromHash();
  if (recipeId) {
    if (recipe.hidden) collectionScroll = window.scrollY;
    collection.hidden = true;
    recipe.hidden = false;
    loadRecipe(recipeId);
  } else {
    if (!recipe.hidden) {
      recipeLoad++;
      current = undefined;
      editing = false;
      document.title = siteTitle;
      recipe.hidden = true;
      recipe.replaceChildren();
      collection.hidden = false;
      refreshButton.disabled = false;
      collectionTitle.focus({preventScroll:true});
      window.scrollTo(0, collectionScroll);
    }
    if (!collectionLoaded) load();
  }
}

async function loadRecipe(recipeId) {
  const requestId = ++recipeLoad;
  current = undefined;
  editing = false;
  document.title = siteTitle;
  refreshButton.disabled = true;
  recipe.innerHTML = `<div class="actions row">${backToRecipes}</div><p class="pad" role="status">Loading recipe…</p>`;
  window.scrollTo(0, 0);
  try {
    const loaded = await request('/recipes/'+encodeURIComponent(recipeId));
    if (requestId !== recipeLoad) return;
    current = loaded;
    detail();
    recipe.querySelector('#title').focus({preventScroll:true});
  } catch (err) {
    if (requestId !== recipeLoad) return;
    recipe.innerHTML = `<div class="actions row">${backToRecipes}</div>
      <div class="empty"><p role="alert">${esc(err.message)}</p><button class="primary" id="retryRecipe">Try again</button></div>`;
    $('#retryRecipe').onclick = () => loadRecipe(recipeId);
  } finally {
    if (requestId === recipeLoad) refreshButton.disabled = false;
  }
}

function action(name, title, attr) {
  return `<button type="button" class="square" title="${esc(title)}" aria-label="${esc(title)}" ${attr}>${icon(name)}</button>`;
}
function group(items,i) {
  return items[i].group && items[i].group!==items[i-1]?.group ? `<h4>${esc(items[i].group)}</h4>` : '';
}
function thumbs(item) {
  return (item.imageIds||[]).map((id,i)=>`<button aria-label="View photo ${i+1}" data-photo="${i}">${photo(id)}</button>`).join('');
}
function detail(notice='') {
  editing = false;
  const r = displayed(current);
  const local = hasDraft(r);
  document.title = r.title+' · Thyme';
  recipe.innerHTML = `<div class="actions row">
    ${backToRecipes}
    <button type="button" class="outline" id="printRecipe">Print recipe</button>
    ${local?'<button id="discard">Discard draft</button>':''}
    ${apiKey ? `<button class="primary end" id="edit">${icon('edit')}${local?'Edit draft':'Edit recipe'}</button>` : ''}</div>
    ${notice?`<div class="notice" role="status">${esc(notice)}</div>`:''}
    <div class="hero pad">
      <div><div id="cover">${photo(r.imageIds?.[0],r.title)}</div>
      ${r.imageIds?.length>1?`<div class="thumbs row">${thumbs(r)}</div>`:''}</div>
      <div><span class="tag">${local?'Local draft · ':''}${label(r)}</span>
      <h1 id="title" tabindex="-1">${esc(r.title)}</h1>
      ${r.description?`<p>${prose(r.description)}</p>`:''}
      ${r.yield?`<div><strong>Yield</strong> · ${esc(r.yield.displayValue)}</div>`:''}
      ${r.totalDuration?`<div><strong>Total</strong> · ${esc(r.totalDuration.minutes)}${r.totalDuration.maximumMinutes?'–'+esc(r.totalDuration.maximumMinutes):''} minutes</div>`:''}
      ${(r.phases||[]).map(p=>`<div><strong>${esc(p.name)}</strong> · ${esc(p.description)}</div>`).join('')}</div>
    </div>
    <div class="pad columns">
      <section><h3>Ingredients</h3>${r.ingredients.map((item,i)=>`${group(r.ingredients,i)}
        <label class="check"><input type="checkbox"><span>${prose(item.description)}
        ${item.alternatives?`<br><small>Or ${esc(item.alternatives.join(', '))}</small>`:''}</span></label>`).join('')}</section>
      <section><h3>Instructions</h3>${r.steps.map((step,i)=>`${group(r.steps,i)}
        <div class="step"><span class="num">${i+1}</span><div>${step.phaseName?`<strong>${esc(step.phaseName)}</strong><br>`:''}${prose(step.instruction)}
        ${step.imageIds?`<div class="thumbs row" data-step="${i}">${thumbs(step)}</div>`:''}</div></div>`).join('')}
        ${r.notes?'<h3>Notes</h3>'+r.notes.map(n=>`<p>${prose(n)}</p>`).join(''):''}
        ${r.sources?'<h3>Sources</h3>'+r.sources.map(s=> {
          const name = esc(s.label||s.href);
          return /^https?:\/\//i.test(s.href)?`<p><a target="_blank" rel="noopener noreferrer" href="${esc(s.href)}">${name}</a></p>`:name;
        }).join(''):''}
      </section>
    </div>
    ${r.submittedBy?`<footer class="pad recipe-credit"><small>Submitted by: ${esc(r.submittedBy)}</small></footer>`:''}`;
  window.scrollTo(0, 0);
  $('#printRecipe').onclick = () => window.print();
  if (apiKey) $('#edit').onclick = () => {
    draft = structuredClone(r);
    editing = true;
    editor();
    window.scrollTo(0, 0);
  };
  if (local) $('#discard').onclick = () => {
    if (confirm('Discard this local draft and return to the published recipe?')) {
      storeDraft(null);
      detail();
    }
  };
  recipe.querySelectorAll('[data-photo]').forEach(btn => btn.onclick = () => {
    const i = btn.parentElement.dataset.step;
    const id = (i===undefined?r:r.steps[i]).imageIds[btn.dataset.photo];
    if (i===undefined) $('#cover').innerHTML = photo(id,r.title);
    else showPopup('Step '+(+i+1),photo(id,r.title));
  });
}
function showPopup(title, content) {
  popup.innerHTML = `<div class="pad"><div class="row"><h3 id="popupTitle">${esc(title)}</h3>
    ${action('close','Close','id="dismiss"')}</div>${content}</div>`;
  $('#dismiss').onclick = () => popup.close();
  popup.showModal();
}
popup.onclose = () => { if (!popup.open) popup.replaceChildren(); };
refreshButton.onclick = () => {
  if (recipe.hidden) {
    invalidateSearchIndex();
    load();
  }
  else if (canLeaveRecipe()) loadRecipe(recipeIdFromHash());
};

function setAccess(value) {
  apiKey = value;
  accountButton.classList.toggle('active', Boolean(apiKey));
  accountButton.title = apiKey ? 'Change or remove API key' : 'Enter API key';
  accountButton.setAttribute('aria-label',accountButton.title);
  $('[data-tab=drafts]').hidden = !apiKey;
  if (!apiKey && tab==='drafts') allTab.click();
  else {
    collectionLoaded = false;
    if (recipe.hidden) load();
  }
  if (current && !recipe.hidden && !editing) detail();
}

function promptKey() {
  showPopup(apiKey ? 'Change API key' : 'Enable editing', `
    <p>Entering a key shows editing tools. Apistry checks permissions when you save. The key stays in this tab until you remove it or reload.</p>
    <form id="access" autocomplete="off">
      <label class="field">API key<input id="secret" type="password" autocomplete="off" required pattern=".*\\S.*"></label>
      <div class="row">
        ${apiKey && !editing ? '<button type="button" id="forget">Remove key</button>' : ''}
        <button type="submit" class="primary end">${apiKey?'Replace key':'Enable editing'}</button>
      </div>
    </form>`);
  const secret = $('#secret');
  const forget = $('#forget');
  secret.focus();
  $('#access').onsubmit = event => {
    event.preventDefault();
    const value = secret.value.trim();
    if (!value) return;
    setAccess(value);
    secret.value = '';
    popup.close();
    if (editing) editorError().textContent = 'Key replaced. Save again to retry.';
  };
  if (forget) forget.onclick = () => {
    setAccess('');
    popup.close();
  };
}
accountButton.onclick = promptKey;

function field(title, path, value, type='text', required=false) {
  const attrs = `data-path="${path}" ${required?'required':''}`;
  return `<label class="field">${title}${type==='textarea'?
    `<textarea ${attrs} rows="3">${esc(value)}</textarea>`:
    `<input type="${type}" ${attrs} value="${esc(value)}" ${type==='number'?'min="0.000001" step="any"':''}>`}</label>`;
}
function measurement(path, m) {
  return `<div class="row flex">
    ${field('Display amount',path+'.displayValue',m?.displayValue)}
    ${field('Value',path+'.value',m?.value,'number')}
    ${field('Max',path+'.maximum',m?.maximum,'number')}
    ${field('Unit',path+'.unit',m?.unit)}
  </div>`;
}
function photos(item, target) {
  const ids = item.imageIds||[];
  return `<div data-target="${target}" class="row flex thumbs">
    ${ids.map((id,i)=>`<div class="editorPhoto">${photo(id)}
      <div class="row">${i?action('up','Move photo earlier',`data-earlier="${i}"`):'<small>First</small>'}
      ${action('edit','Replace photo',`data-pick="${i}"`)}
      ${action('close','Remove photo',`data-remove="${i}"`)}</div></div>`).join('')}
    <button type="button" class="outline" data-pick="add">${icon('photo')}Add photo</button></div>`;
}
function entries(name) {
  const steps = name==='steps';
  const noun = steps?'step':'ingredient';
  return draft[name].map((item,i,items)=>{
    const path = name+'.'+i;
    return `<div class="entry" data-array="${name}" data-index="${i}">
      <div class="row"><span class="num">${i+1}</span>
      ${steps?`<textarea rows="2" required aria-label="Step ${i+1}" data-path="${path}.instruction">${esc(item.instruction)}</textarea>`:
        `<input required aria-label="Ingredient ${i+1}" data-path="${path}.description" value="${esc(item.description)}">`}
      ${action('up','Move '+noun+' up','data-move="-1" '+(!i?'disabled':''))}
      ${action('down','Move '+noun+' down','data-move="1" '+(i===items.length-1?'disabled':''))}
      ${action('close','Remove '+noun,'data-move="0" '+(items.length===1?'disabled':''))}</div>
      <details><summary>${steps?'Section and phase':'Ingredient details and amount'}</summary>
        <div class="row flex">${field('Section',path+'.group',item.group)}
        ${steps?`<label class="field">Phase<select data-path="${path}.phaseName"><option value="">None</option>${(draft.phases||[]).map(p=>`<option ${item.phaseName===p.name?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`:
          field('Name',path+'.name',item.name)+field('Preparation',path+'.preparation',item.preparation)}</div>
        ${steps?'':measurement(path+'.amount',item.amount)}
      </details>${steps?photos(item,i):''}</div>`;
  }).join('')+`<button class="outline add" data-add="${name}" type="button">${icon('plus')}Add ${noun}</button>`;
}
function editor() {
  const scroll = window.scrollY;
  recipe.innerHTML = `<form id="editor"><fieldset>
    <div class="actions row">
      <button type="button" id="cancel">Cancel</button>
      <button type="button" class="outline danger" id="deleteRecipe">Delete recipe</button>
      <button type="button" class="outline end" id="local">Save draft</button>
      <button class="primary" id="save">Save changes</button>
      <p role="alert" class="error" id="error"></p>
    </div>
    <div class="pad"><h1 id="title">Edit recipe</h1>
    ${field('Title','title',draft.title,'text',true)}
    ${field('Submitted by','submittedBy',draft.submittedBy,'text',Boolean(current.submittedBy))}
    ${field('Description','description',draft.description,'textarea')}
    <h3>Photos</h3><small>The first photo is the cover. Removing a photo leaves it in the library.</small>
    ${photos(draft,'cover')}
    <h3>Categories</h3><div class="row flex">${Object.keys(categories).slice(1).map(c=>`<label><input type="checkbox" data-category="${c}" ${draft.category?.includes(c)?'checked':''}>${esc(categories[c])}</label>`).join('')}</div>
    <h3>Yield</h3>${measurement('yield',draft.yield)}
    <h3>Total time</h3><div class="row flex">${field('Minutes','totalDuration.minutes',draft.totalDuration?.minutes,'number')}${field('Maximum minutes','totalDuration.maximumMinutes',draft.totalDuration?.maximumMinutes,'number')}</div>
    <h3>Ingredients</h3><small>When changing quantities, update the structured amount under ingredient details too.</small>
    ${entries('ingredients')}<h3>Instructions</h3>${entries('steps')}
    ${field('Notes (one per line)','notes',draft.notes?.join('\n'),'textarea')}
    </div></fieldset></form>`;
  window.scrollTo(0, scroll);
  const form = $('#editor');
  const fieldset = form.querySelector('fieldset');
  const deleteButton = $('#deleteRecipe');
  form.oninput = editField;
  form.onclick = editAction;
  form.onsubmit = e => { e.preventDefault(); save(fieldset); };
  $('#cancel').onclick = cancel;
  deleteButton.onclick = () => deleteRecipe(fieldset, deleteButton);
  $('#local').onclick = () => {
    try {
      storeDraft({data:draft,base:drafts.get(current.recipeId)?.base || current});
      detail('Draft saved in this browser. The live recipe is unchanged.');
    } catch { editorError().textContent = 'Browser storage is unavailable or full. Try smaller photos.'; }
  };
}
function editorError() {
  return recipe.querySelector('#error');
}
function showEditorRequestError(error, err) {
  error.textContent = err.message;
  if (err.cause==='access') {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Change API key';
    retry.onclick = promptKey;
    error.append(retry);
  }
}
function editField({target:t}) {
  const {category,path} = t.dataset;
  if (category) {
    draft.category = t.checked?[...(draft.category||[]),category]:draft.category.filter(c=>c!==category);
    return;
  }
  if (!path) return;
  const parts = path.split('.');
  const prop = parts.pop();
  const obj = parts.reduce((o,k)=>o[k]??={},draft);
  if (prop==='notes') obj.notes = t.value.split('\n').filter(s=>s.trim());
  else if (!t.value.trim() && !t.required && prop!=='description') delete obj[prop];
  else obj[prop] = t.type==='number'?Number(t.value):t.value;
}
function editAction(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const {add,move,remove,earlier,pick} = b.dataset;
  if (add) {
    draft[add].push(add==='steps'?{instruction:''}:{description:''});
    editor();
    $(`[data-array="${add}"][data-index="${draft[add].length-1}"] [data-path]`).focus();
  } else if (move!==undefined) {
    const {array,index} = b.closest('.entry').dataset;
    const list = draft[array];
    const [item] = list.splice(+index,1);
    if (+move) list.splice(+index + +move,0,item);
    editor();
  } else if (b.closest('[data-target]')) {
    const target = b.closest('[data-target]').dataset.target;
    const item = target==='cover'?draft:draft.steps[target];
    const ids = item.imageIds || [];
    if (pick!==undefined) return picker(item,pick);
    if (remove!==undefined) ids.splice(+remove,1);
    if (earlier!==undefined) ids.splice(+earlier-1,0,ids.splice(+earlier,1)[0]);
    if (!ids.length) delete item.imageIds;
    editor();
  }
}
function changed() {
  return editing && JSON.stringify(draft)!==JSON.stringify(displayed(current));
}
function canLeaveRecipe() {
  return !busy && (!changed() || confirm('Discard unsaved changes?'));
}
function cancel() {
  if (canLeaveRecipe()) detail();
}
recipe.onkeydown = e => { if (editing && e.key==='Escape') { e.preventDefault(); cancel(); } };
window.onbeforeunload = e => { if (changed()) { e.preventDefault(); e.returnValue = true; } };
function storeDraft(value) {
  const next = new Map(drafts);
  if (value) next.set(current.recipeId,value); else next.delete(current.recipeId);
  localStorage.setItem('thyme.drafts',JSON.stringify([...next]));
  if (value) drafts.set(current.recipeId,value); else drafts.delete(current.recipeId);
  collectionLoaded = false;
}

async function picker(item,index) {
  showPopup(index==='add'?'Add photo':'Replace photo',`
    <form id="upload">
      <label class="field">JPEG or PNG<input type="file" accept="image/jpeg,image/png" required></label>
      <label class="field">Alternative text<input id="alt" placeholder="Describe the photo"></label>
      <div class="row"><button class="primary">Use file</button><small>Uploaded when you save changes</small></div>
    </form>
    <p class="error" id="pickerError" role="alert"></p>
    <h3>Photo library</h3>
    <label class="field"><input type="search" id="findPhoto" placeholder="Search photos" aria-label="Search photos"></label>
    <div class="library">Loading…</div>`);
  const library = $('.library'), error = $('#pickerError');
  const photoSearch = $('#findPhoto');
  function select(id) {
    const ids = item.imageIds ||= [];
    if (ids.some((v,i)=>v===id && i!==Number(index))) {
      error.textContent = 'This photo is already attached here.';
      return;
    }
    if (index==='add') ids.push(id); else ids[index] = id;
    popup.close();
    editor();
  }
  $('#upload').onsubmit = e => {
    e.preventDefault();
    const file = $('#upload input').files[0];
    if (!['image/jpeg','image/png'].includes(file.type)) {
      error.textContent = 'Choose a JPEG or PNG file.';
      return;
    }
    const alt = $('#alt').value.trim();
    const reader = new FileReader();
    reader.onerror = () => error.textContent='Unable to read this file.';
    reader.onload = () => {
      if (library.isConnected && popup.open) select({data:reader.result, name:file.name, alt});
    };
    reader.readAsDataURL(file);
  };
  try {
    const list = await request('/images');
    if (!library.isConnected) return;
    images = new Map(list.map(img=>[img.imageId,img]));
    function filterImages() {
      const term = photoSearch.value.toLowerCase();
      library.innerHTML = list.filter(img=>(img.altText||img.imageId).toLowerCase().includes(term)).map(img=>
        `<button data-image="${esc(img.imageId)}">${photo(img.imageId)}<span>${esc(img.altText||'Photo')}</span></button>`
      ).join('') || 'No photos found.';
    }
    filterImages();
    photoSearch.oninput = filterImages;
    library.onclick = e => {
      const b = e.target.closest('button');
      if (b) select(b.dataset.image);
    };
  } catch (err) { library.textContent = err.message; }
}

// PATCH replaces whole top-level values. Keep unedited metadata within each array.
function changes(base, data) {
  const patch = {};
  for (const field of ['title','submittedBy','description','yield','category','ingredients','steps','totalDuration','notes','imageIds']) {
    const value = data[field];
    if (JSON.stringify(base[field]) === JSON.stringify(value)) continue;
    if (value===undefined || (Array.isArray(value) && !value.length)) {
      if (base[field]===undefined) continue;
      const name = {category:'category',imageIds:'recipe photo',notes:'note'}[field];
      throw Error(`The API requires at least one ${name}. Replace the last one instead of clearing it.`);
    }
    patch[field] = value;
  }
  return patch;
}
function validate(data) {
  if (!data.title.trim()) throw Error('Enter a title.');
  if (data.submittedBy !== undefined && !data.submittedBy.trim()) throw Error('Enter a submitter name.');
  for (const [i,item] of data.ingredients.entries()) {
    if (!item.description.trim()) throw Error('Enter ingredient '+(i+1)+'.');
    if (item.amount && !Object.keys(item.amount).length) delete item.amount;
    checkAmount(item.amount,'Ingredient '+(i+1));
  }
  for (const [i,s] of data.steps.entries()) {
    if (!s.instruction.trim()) throw Error('Enter step '+(i+1)+'.');
  }
  if (data.yield && !Object.keys(data.yield).length && !current.yield) delete data.yield;
  checkAmount(data.yield,'Yield');
  const time = data.totalDuration;
  if (time && !Object.keys(time).length && !current.totalDuration) delete data.totalDuration;
  if (data.totalDuration && (!time.minutes || time.maximumMinutes<time.minutes)) throw Error('Enter total minutes and check the maximum.');
}
function checkAmount(m,name) {
  if (!m) return;
  if (!m.displayValue?.trim()) throw Error(name+' needs a display amount.');
  if (m.maximum!==undefined && (!m.value || m.maximum<m.value)) throw Error(name+' needs a value no greater than the maximum.');
}

async function uploadPhotos(item) {
  for (const [i,id] of (item.imageIds||[]).entries()) {
    if (typeof id==='string') continue;
    if (!/^data:image\/(png|jpeg);base64,/.test(id.data)) throw Error('Choose a JPEG or PNG file.');
    const body = new FormData();
    body.append('file',await (await fetch(id.data)).blob(),id.name);
    if (id.alt) body.append('altText',id.alt);
    const uploaded = await request('/images','POST',body);
    if (!uploaded.imageId) throw Error('No image ID returned. Check the photo library.');
    // Replace immediately so retries after partial success reuse the uploaded file.
    item.imageIds[i] = uploaded.imageId;
    images.set(uploaded.imageId,uploaded);
  }
}
async function deleteRecipe(fieldset, deleteButton) {
  if (busy || !apiKey) return;
  const {recipeId} = current;
  const imageIds = [...new Set([...recipeImageIds(current), ...recipeImageIds(draft)])];
  if (!confirm(`Permanently delete "${current.title}", its local draft, and unshared images? Images used by another recipe will remain.`)) return;

  const error = editorError();
  error.textContent = '';
  busy = true;
  fieldset.disabled = true;
  deleteButton.textContent = imageIds.length ? 'Checking images…' : 'Deleting…';
  try {
    let referencedImages;
    try {
      referencedImages = imageIds.length ? await findReferencedImages(recipeId) : new Set();
      deleteButton.textContent = 'Deleting…';
      await request('/recipes/'+encodeURIComponent(recipeId), 'DELETE');
    } catch (err) {
      showEditorRequestError(error, err);
      return;
    }

    const hadFavorite = favorites.delete(recipeId);
    const hadDraft = drafts.delete(recipeId);
    const retainedImages = [];
    const imageErrors = [];
    for (const imageId of imageIds) {
      if (referencedImages.has(imageId)) {
        retainedImages.push(imageId);
        continue;
      }
      try {
        await request('/images/'+encodeURIComponent(imageId), 'DELETE');
      } catch (err) {
        if (err.cause === 404) continue;
        if (err.cause === 409) retainedImages.push(imageId);
        else imageErrors.push(`${imageId}: ${err.message}`);
      }
    }
    let notice = retainedImages.length || imageErrors.length ? 'Recipe deleted.' : 'Recipe and associated images deleted.';
    if (retainedImages.length) {
      notice += ` ${retainedImages.length} image${retainedImages.length===1?' was':'s were'} kept because another recipe uses ${retainedImages.length===1?'it':'them'}.`;
    }
    if (imageErrors.length) notice += ` Could not delete associated images: ${imageErrors.join('; ')}.`;
    try {
      if (hadFavorite) localStorage.setItem('thyme.favorites',JSON.stringify([...favorites]));
      if (hadDraft) localStorage.setItem('thyme.drafts',JSON.stringify([...drafts]));
    } catch {
      notice += ' Could not update browser storage.';
    }
    collectionLoaded = false;
    invalidateSearchIndex();
    editing = false;
    window.location.hash = '';
    showLocation();
    message(notice);
  } finally {
    busy = false;
    fieldset.disabled = false;
    deleteButton.textContent = 'Delete recipe';
  }
}
async function save(fieldset) {
  if (busy || !apiKey) return;
  const base = drafts.get(current.recipeId)?.base || current;
  const path = '/recipes/'+encodeURIComponent(current.recipeId);
  const error = editorError();
  const saveButton = $('#save');
  error.textContent = '';
  try {
    validate(draft);
    const fields = Object.keys(changes(base,draft));
    if (!fields.length) {
      error.textContent = 'No changes to save.';
      return;
    }
    busy = true;
    fieldset.disabled = true;
    saveButton.textContent = 'Saving…';
    const latest = await request(path);
    const conflicts = fields.filter(f=>JSON.stringify(latest[f])!==JSON.stringify(base[f]));
    if (conflicts.length && !confirm('Someone changed '+conflicts.join(', ')+' since you started. Overwrite those fields?')) return;
    for (const item of [draft,...draft.steps]) await uploadPhotos(item);
    const updated = await request(path,'PATCH',changes(base,draft));
    if (updated.recipeId!==current.recipeId) {
      error.textContent = 'Unexpected response. Reload to verify the save.';
      return;
    }
    current = updated;
    let note = 'Recipe saved to Apistry.';
    if (drafts.has(current.recipeId)) {
      try { storeDraft(null); }
      catch {
        drafts.delete(current.recipeId);
        note += ' Could not clear the stored draft.';
      }
    }
    collectionLoaded = false;
    invalidateSearchIndex();
    detail(note);
  } catch (err) {
    showEditorRequestError(error, err);
  } finally {
    busy = false;
    if (editing) {
      fieldset.disabled = false;
      saveButton.textContent = 'Save changes';
    }
  }
}

filters();
window.addEventListener('hashchange', showLocation);
showLocation();

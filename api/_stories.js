// Stories automáticos: as entradas ficam em content/agenda-stories.json
// ({ id, at, image } ou { id, at, video }), com os arquivos servidos pelo próprio site.
// O cron publica cada story na hora marcada (media_type STORIES da Graph API).
// Stories não têm legenda, então o "já publicado" é checado pelos stories ativos da conta:
// cada entrada vencida é casada, em ordem, com um story ativo criado depois do horário dela.
// Só entram entradas das últimas 20 h (story some em 24 h; depois disso não republica nada).
const { metaFetch } = require('./_lib');

const STORIES = require('../content/agenda-stories.json')
  .slice()
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
const SITE = 'https://gestodonto.vercel.app';
const IG_USER_ID = process.env.IG_USER_ID;
const META_TOKEN = process.env.META_ACCESS_TOKEN;
const JANELA = 20 * 60 * 60 * 1000;

const abs = (u) => (u.startsWith('http') ? u : SITE + u);
const ts = (t) => Date.parse(String(t).replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));

function limites() {
  return STORIES.map((s, i) => ({ s, de: Date.parse(s.at), ate: i + 1 < STORIES.length ? Date.parse(STORIES[i + 1].at) : Infinity }));
}

async function storiesAtivos() {
  const d = await metaFetch(`/${IG_USER_ID}/stories?fields=id,timestamp&limit=100&access_token=${encodeURIComponent(META_TOKEN)}`);
  return (d.data || []).map((m) => ts(m.timestamp)).filter((n) => !Number.isNaN(n));
}

// Casa cada entrada (em ordem) com o story ativo mais antigo ainda não usado criado depois do horário dela.
// Assim uma leva atrasada (várias entradas já vencidas) não é confundida com uma entrada só.
function casar(lista, ativos) {
  const livres = ativos.slice().sort((a, b) => a - b);
  const feitos = new Set();
  for (const l of lista) {
    const i = livres.findIndex((t) => t >= l.de);
    if (i >= 0) { feitos.add(l.s.id); livres.splice(i, 1); }
  }
  return feitos;
}

async function containerStatus(id) {
  const d = await metaFetch(`/${id}?fields=status_code&access_token=${encodeURIComponent(META_TOKEN)}`);
  return d.status_code;
}

async function runStories(manifest, now = Date.now()) {
  const st = manifest.stories || (manifest.stories = {});
  const due = limites().filter((l) => l.de <= now && l.de > now - JANELA);
  if (!due.length) return { published: 0, errors: 0 };
  let ativos;
  try { ativos = await storiesAtivos(); } catch (e) { return { published: 0, errors: 1, error: e.message }; }
  const feitos = casar(due, ativos);
  const pend = due.filter((l) => !feitos.has(l.s.id));
  let published = 0;
  let errors = 0;
  let lastError = null;
  // Imagem é rápida: publica até 12 por execução (cobre uma leva atrasada de uma vez).
  for (const l of pend.slice(0, 12)) {
    const r = await publicarUm(st, l.s, now);
    published += r.published; errors += r.errors; if (r.error) lastError = r.error;
    if (r.errors || (!r.published && l.s.video)) break; // vídeo ainda processando ou erro: tenta no próximo tick
  }
  return { published, errors, error: lastError };
}

async function publicarUm(st, story, now) {
  const s = st[story.id] || (st[story.id] = { attempts: 0 });
  try {
    if (!s.containerId || s.status === 'expired') {
      const body = { media_type: 'STORIES', access_token: META_TOKEN };
      if (story.video) body.video_url = abs(story.video); else body.image_url = abs(story.image);
      s.containerId = (await metaFetch(`/${IG_USER_ID}/media`, { method: 'POST', body })).id;
    }
    let code = await containerStatus(s.containerId);
    const tries = story.video ? 30 : 5;
    for (let i = 0; i < tries && code === 'IN_PROGRESS'; i++) {
      await new Promise((r) => setTimeout(r, story.video ? 5000 : 3000));
      code = await containerStatus(s.containerId);
    }
    if (code === 'ERROR' || code === 'EXPIRED') { s.status = 'expired'; throw new Error(`Container ${code}`); }
    if (code !== 'FINISHED') { s.status = 'processing'; return { published: 0, errors: 0 }; }
    const pub = await metaFetch(`/${IG_USER_ID}/media_publish`, {
      method: 'POST', body: { creation_id: s.containerId, access_token: META_TOKEN },
    });
    Object.assign(s, { status: 'published', publishedId: pub.id, publishedAt: now, error: null });
    return { published: 1, errors: 0 };
  } catch (e) {
    s.attempts += 1;
    s.error = e.message;
    s.lastAttemptAt = now;
    if (s.status !== 'expired') s.status = 'error';
    return { published: 0, errors: 1, error: e.message };
  }
}

// Para o status público.
async function statusStories(manifest, now = Date.now()) {
  const st = manifest.stories || {};
  let ativos = [];
  try { ativos = await storiesAtivos(); } catch (e) { /* conexão aparece no status geral */ }
  const lim = limites();
  const feitos = casar(lim.filter((l) => l.de <= now), ativos);
  return lim.map((l) => {
    let status = 'agendado';
    if (l.de <= now) {
      if (feitos.has(l.s.id)) status = 'publicado';
      else if (l.de <= now - JANELA) status = (st[l.s.id] && st[l.s.id].status === 'published') ? 'publicado (expirou)' : 'perdido';
      else status = (st[l.s.id] && st[l.s.id].status === 'published') ? 'publicado' : ((st[l.s.id] && st[l.s.id].status) || 'pendente');
    }
    return { id: l.s.id, quando: l.s.at, formato: l.s.video ? 'video' : 'imagem', status, erro: (st[l.s.id] && st[l.s.id].error) || null };
  });
}

module.exports = { STORIES, runStories, statusStories };

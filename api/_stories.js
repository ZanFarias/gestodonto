// Stories automáticos: as entradas ficam em content/agenda-stories.json
// ({ id, at, image } ou { id, at, video }), com os arquivos servidos pelo próprio site.
// O cron publica cada story na hora marcada (media_type STORIES da Graph API).
// Stories não têm legenda, então o "já publicado" é checado pelos stories ativos da conta:
// uma entrada conta como publicada se há um story ativo criado entre o horário dela e o da próxima.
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

const publicado = (l, ativos) => ativos.some((t) => t >= l.de && t < l.ate);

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
  const pend = due.filter((l) => !publicado(l, ativos));
  if (!pend.length) return { published: 0, errors: 0 };
  const story = pend[0].s;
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
  return limites().map((l) => {
    let status = 'agendado';
    if (l.de <= now) {
      if (publicado(l, ativos)) status = 'publicado';
      else if (l.de <= now - JANELA) status = (st[l.s.id] && st[l.s.id].status === 'published') ? 'publicado (expirou)' : 'perdido';
      else status = (st[l.s.id] && st[l.s.id].status === 'published') ? 'publicado' : ((st[l.s.id] && st[l.s.id].status) || 'pendente');
    }
    return { id: l.s.id, quando: l.s.at, formato: l.s.video ? 'video' : 'imagem', status, erro: (st[l.s.id] && st[l.s.id].error) || null };
  });
}

module.exports = { STORIES, runStories, statusStories };

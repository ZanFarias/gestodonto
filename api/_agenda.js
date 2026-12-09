// Agenda automática do Instagram: os posts ficam em content/agenda-ig.json,
// com as imagens servidas pelo próprio site. O cron publica cada post na hora marcada.
const { metaFetch } = require('./_lib');

const AGENDA = require('../content/agenda-ig.json');
const SITE = 'https://gestodonto.vercel.app';
const IG_USER_ID = process.env.IG_USER_ID;
const META_TOKEN = process.env.META_ACCESS_TOKEN;

const abs = (u) => (u.startsWith('http') ? u : SITE + u);

async function containerStatus(id) {
  const d = await metaFetch(`/${id}?fields=status_code&access_token=${encodeURIComponent(META_TOKEN)}`);
  return d.status_code; // FINISHED | IN_PROGRESS | ERROR | EXPIRED
}

async function createContainer(post) {
  if (post.video) {
    const d = await metaFetch(`/${IG_USER_ID}/media`, {
      method: 'POST',
      body: { media_type: 'REELS', video_url: abs(post.video), cover_url: post.cover ? abs(post.cover) : undefined, caption: post.caption, share_to_feed: true, access_token: META_TOKEN },
    });
    return d.id;
  }
  const imgs = post.images.map(abs);
  if (imgs.length === 1) {
    const d = await metaFetch(`/${IG_USER_ID}/media`, {
      method: 'POST', body: { image_url: imgs[0], caption: post.caption, access_token: META_TOKEN },
    });
    return d.id;
  }
  const children = [];
  for (const url of imgs) {
    const c = await metaFetch(`/${IG_USER_ID}/media`, {
      method: 'POST', body: { image_url: url, is_carousel_item: true, access_token: META_TOKEN },
    });
    children.push(c.id);
  }
  const p = await metaFetch(`/${IG_USER_ID}/media`, {
    method: 'POST', body: { media_type: 'CAROUSEL', children: children.join(','), caption: post.caption, access_token: META_TOKEN },
  });
  return p.id;
}

// Publica no máximo 1 post da agenda por execução. Guarda o estado no manifest (Blob).
// O próprio Instagram é a fonte da verdade: um post conta como publicado se a legenda
// dele já está entre as mídias recentes da conta. Assim nada sai duplicado, mesmo sem o Blob.
const key = (t) => (t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
async function publishedKeys() {
  const d = await metaFetch(`/${IG_USER_ID}/media?fields=caption&limit=50&access_token=${encodeURIComponent(META_TOKEN)}`);
  return new Set((d.data || []).map((m) => key(m.caption)));
}

async function runAgenda(manifest, now = Date.now()) {
  const st = manifest.agenda || (manifest.agenda = {});
  const candidates = AGENDA.filter((p) => Date.parse(p.at) <= now).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (!candidates.length) return { published: 0, errors: 0 };
  let onIg;
  try { onIg = await publishedKeys(); } catch (e) { return { published: 0, errors: 1, error: e.message }; }
  for (const p of candidates) if (onIg.has(key(p.caption))) st[p.id] = Object.assign(st[p.id] || {}, { status: 'published' });
  const due = candidates.filter((p) => !onIg.has(key(p.caption)));
  if (!due.length) return { published: 0, errors: 0 };
  const post = due[0];
  const s = st[post.id] || (st[post.id] = { attempts: 0 });
  try {
    if (!s.containerId || s.status === 'expired') s.containerId = await createContainer(post);
    let code = await containerStatus(s.containerId);
    // Vídeo (Reels) leva mais tempo para o Instagram processar.
    const tries = post.video ? 30 : 5;
    for (let i = 0; i < tries && code === 'IN_PROGRESS'; i++) {
      await new Promise((r) => setTimeout(r, post.video ? 5000 : 3000));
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
    return { published: 0, errors: 1 };
  }
}

module.exports = { AGENDA, runAgenda };

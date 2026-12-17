// Status público da agenda do Instagram (sem segredos): o que já saiu, o que falta e se a conexão com o Meta funciona.
const { readManifest, metaFetch } = require('./_lib');
const { AGENDA } = require('./_agenda');
const { statusStories } = require('./_stories');
const key = (t) => (t || '').replace(/\s+/g, ' ').trim().slice(0, 80);

module.exports = async (req, res) => {
  const manifest = await readManifest();
  const st = manifest.agenda || {};
  let conexao = { ok: false };
  let noIg = new Set();
  try {
    const d = await metaFetch(`/${process.env.IG_USER_ID}?fields=username&access_token=${encodeURIComponent(process.env.META_ACCESS_TOKEN)}`);
    conexao = { ok: true, conta: d.username };
    const m = await metaFetch(`/${process.env.IG_USER_ID}/media?fields=caption&limit=50&access_token=${encodeURIComponent(process.env.META_ACCESS_TOKEN)}`);
    noIg = new Set((m.data || []).map((x) => key(x.caption)));
  } catch (e) {
    conexao = { ok: false, erro: e.message };
  }
  const stories = await statusStories(manifest);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    conexao,
    stories,
    posts: AGENDA.map((p) => ({ id: p.id, quando: p.at, formato: p.video ? 'reels' : ((p.images || []).length > 1 ? 'carrossel' : 'imagem'), telas: p.video ? 1 : (p.images || []).length, status: noIg.has(key(p.caption)) ? 'publicado' : ((st[p.id] && st[p.id].status) || 'agendado'), erro: (st[p.id] && st[p.id].error) || null, publicado: (st[p.id] && st[p.id].publishedId) || null })),
  });
};

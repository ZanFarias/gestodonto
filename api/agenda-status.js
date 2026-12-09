// Status público da agenda do Instagram (sem segredos): o que já saiu, o que falta e se a conexão com o Meta funciona.
const { readManifest, metaFetch } = require('./_lib');
const { AGENDA } = require('./_agenda');

module.exports = async (req, res) => {
  const manifest = await readManifest();
  const st = manifest.agenda || {};
  let conexao = { ok: false };
  try {
    const d = await metaFetch(`/${process.env.IG_USER_ID}?fields=username&access_token=${encodeURIComponent(process.env.META_ACCESS_TOKEN)}`);
    conexao = { ok: true, conta: d.username };
  } catch (e) {
    conexao = { ok: false, erro: e.message };
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    conexao,
    posts: AGENDA.map((p) => ({ id: p.id, quando: p.at, telas: p.images.length, status: (st[p.id] && st[p.id].status) || 'agendado', erro: (st[p.id] && st[p.id].error) || null, publicado: (st[p.id] && st[p.id].publishedId) || null })),
  });
};

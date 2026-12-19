#!/usr/bin/env python3
"""Gera os stories "Novo no feed" de cada post da agenda do Instagram e agenda cada um no mesmo horário do post.

Uso (na raiz do repo):  python3 scripts/stories/gerar.py [--todos]
- Para cada post de content/agenda-ig.json que ainda vai sair (ou todos, com --todos)
  e que ainda não tem story, cria feed/AAAA-MM/stories/<id>.jpg (1080x1920)
  a partir da 1ª tela do post (ou da capa do Reels) e adiciona a entrada em
  content/agenda-stories.json, no mesmo horário do post
  (o cron publica o post e o story na mesma execução).
- Com --atrasados AAAA-MM-DDTHH:MM-03:00, cria stories "Já viu no feed?" para os posts
  que já saíram sem story, agendados a partir desse horário (1 min entre cada).
- Stories feitos à mão também podem ser adicionados direto no JSON
  ({"id", "at", "image"} ou {"id", "at", "video"}).
Precisa do Google Chrome instalado (render headless) e do Pillow.
"""
import json, math, os, subprocess, sys, tempfile
from datetime import datetime, timedelta, timezone
from PIL import Image, ImageStat

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TPL = open(os.path.join(os.path.dirname(__file__), 'template.html'), encoding='utf-8').read()
OFFSET = timedelta(0)  # story sai na mesma execução que publica o post

def dots(color):
    out = []
    for i in range(16):
        t = i / 15
        a = math.radians(200 + t * 70)
        cx, cy = 420 + math.cos(a) * 330, 0 - math.sin(a) * 330
        out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{7 + t * 7:.1f}" fill="{color}" opacity="{0.35 + t * 0.6:.2f}"/>')
    return ''.join(out)

def render(src_img, out_jpg, tag, titulo, cta):
    im = Image.open(src_img).convert('L')
    dark_slide = ImageStat.Stat(im).mean[0] < 110
    tema = 'light' if dark_slide else 'dark'
    logo = 'gestodonto-horizontal-dark.png' if tema == 'light' else 'gestodonto-horizontal-light.png'
    html = (TPL.replace('{{TEMA}}', tema)
            .replace('{{DOTS}}', dots('#8FB6DC' if tema == 'dark' else '#0A2540'))
            .replace('{{TAG}}', tag).replace('{{TITULO}}', titulo).replace('{{CTA}}', cta)
            .replace('{{IMG}}', 'file://' + os.path.abspath(src_img))
            .replace('{{LOGO}}', 'file://' + os.path.join(ROOT, 'brand', 'png', logo)))
    with tempfile.TemporaryDirectory() as d:
        hp = os.path.join(d, 's.html'); open(hp, 'w', encoding='utf-8').write(html)
        png = os.path.join(d, 's.png')
        subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
                        '--allow-file-access-from-files', '--virtual-time-budget=8000',
                        '--window-size=1080,1920', f'--screenshot={png}', 'file://' + hp],
                       check=True, capture_output=True)
        Image.open(png).convert('RGB').resize((1080, 1920)).save(out_jpg, quality=90)

def main():
    todos = '--todos' in sys.argv
    atras = None
    if '--atrasados' in sys.argv:
        atras = datetime.fromisoformat(sys.argv[sys.argv.index('--atrasados') + 1])
    agenda = json.load(open(os.path.join(ROOT, 'content', 'agenda-ig.json'), encoding='utf-8'))
    sp = os.path.join(ROOT, 'content', 'agenda-stories.json')
    stories = json.load(open(sp, encoding='utf-8')) if os.path.exists(sp) else []
    ja = {s.get('de') for s in stories}
    now = datetime.now(timezone.utc)
    for p in agenda:
        at = datetime.fromisoformat(p['at'])
        passado = at <= now
        if p['id'] in ja or (passado and not todos and not atras) or (atras and not passado):
            continue
        video = bool(p.get('video'))
        src = p['cover'] if video else p['images'][0]
        mes = at.strftime('%Y-%m')
        rel = f'/feed/{mes}/stories/{p["id"]}.jpg'
        os.makedirs(os.path.join(ROOT, 'feed', mes, 'stories'), exist_ok=True)
        if atras:
            tag, tit = ('Reels no perfil', 'Já viu <em>esse Reels</em>?') if video else ('No feed', 'Já viu <em>esse post</em>?')
            quando = atras
            atras = atras + timedelta(minutes=1)
        else:
            tag, tit = ('Reels novo', 'Reels novo <em>no ar</em>.') if video else ('Novo no feed', 'Acabou de sair <em>no feed</em>.')
            quando = at + OFFSET
        render(os.path.join(ROOT, src.lstrip('/')), os.path.join(ROOT, rel.lstrip('/')),
               tag, tit, 'Toque em <b>@gestodonto.com.br</b> e veja completo')
        stories.append({'id': f'story-{p["id"]}', 'de': p['id'],
                        'at': quando.isoformat(), 'image': rel})
        print('story gerado:', rel)
    stories.sort(key=lambda s: s['at'])
    json.dump(stories, open(sp, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    open(sp, 'a').write('\n')

if __name__ == '__main__':
    main()

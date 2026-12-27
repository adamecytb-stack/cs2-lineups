# build.py : makes this website from the lineups part of window-share. Run it again after new videos or lineups, then commit and push.
# Only the lineups come over: no windows, no Spotify, nothing that talks to the PC.
import json, os, re, shutil
HERE = os.path.dirname(os.path.abspath(__file__)); WS = os.path.join(HERE, '..', 'window-share'); PUB, DATA = os.path.join(WS, 'public'), os.path.join(WS, 'data', 'lineups')
read = lambda *p: open(os.path.join(*p), encoding='utf-8').read()
def write(name, text): open(os.path.join(HERE, name), 'w', encoding='utf-8', newline='\n').write(text)
def swap(s, pairs):
    for a, b in pairs:
        assert s.count(a) == 1, (s.count(a), a[:90]); s = s.replace(a, b)
    return s
local = lambda s: re.sub(r'(["\'`(])/(photo|video|nades|maps|lineups\.json)', r'\1\2', s)   # the site lives in a folder

# The lineups code without the parts that need the PC.
js = swap(read(PUB, 'lineups.js'), [
    ("  pop(null); luFind.value", "  luFind.value"),
    ("  if (luEl.dataset.screen === 'maps') return lineups(false);", "  if (luEl.dataset.screen === 'maps') return;"),
    (" $('#lu-close').onclick = () => { bigPhoto(null); lineups(false); };", ""),
    ("$('#lu-music').onclick = () => pop(up === 'music' ? null : 'music');\n", ""),
    ("luEl.addEventListener('pointerdown', e => { if (up === 'music' && !e.target.closest('#lu-music')) pop(null); }, true);\n", ""),
    ("musicEl.querySelector('.open').addEventListener('click', () => { if (luEl.classList.contains('on')) lineups(false); });\n", ""),
    ("// Spotify without leaving the lineups: the same player, opened from its own button.\n", ""),
])
# Smaller bubbles and names on a phone, so they need less room between them. The sizes are in site.css.
js = swap(js, [
    ("const above = el('button', 'lu-above');", "const above = el('button', 'lu-above to-sky');"),
    ("near = 30 / size", "near = 30 * tight(.76) / size"), ("return spread(out, 47 / size, 24 / size);", "return spread(out, 47 * tight(.76) / size, 24 * tight(.76) / size);"),
    ("45 / size, 23 / size)", "45 * tight(.76) / size, 23 * tight(.76) / size)"), (" / size / 2, h = 17 / size", " * tight(.82) / size / 2, h = 17 * tight(.82) / size"),
])
write('lineups.js', "const tight = k => matchMedia('(max-width: 720px), (max-height: 520px)').matches ? k : 1;\n" + local(js))
view = read(PUB, 'view.js'); slide = re.search(r'function slideTo\(box\) \{.*?\n\}\n', view, re.S).group(0)
write('app.js', "// The few helpers the lineups need.\nconst $ = s => document.querySelector(s);\nconst calm = matchMedia('(prefers-reduced-motion: reduce)');\nconst anim = (x, frames, ms, more) => calm.matches ? null : x.animate(frames, { duration: ms, easing: 'cubic-bezier(.32,.72,0,1)', ...more });\n" + slide)

html = read(PUB, 'view.html'); part = re.search(r'<section id="lineups".*?</section>', html, re.S).group(0)
part = re.sub(r'\n\s*<button id="lu-(music|close)".*?</button>', '', part); assert 'lu-music' not in part
used = set(re.findall(r'#(i-[a-z0-9-]+)', part)) | set(re.findall(r"'(i-[a-z0-9-]+)'", js))
icons = '\n'.join(x for x in re.findall(r'  <symbol .*?</symbol>', html, re.S) if re.search(r'id="([^"]+)"', x).group(1) in used)
write('index.html', f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0b0b0d">
<title>CS2 lineups</title>
<link rel="icon" href="nades/smoke.png">
<link rel="apple-touch-icon" href="nades/smoke.png">
<link rel="stylesheet" href="style.css">
<link rel="stylesheet" href="site.css">
</head>
<body class="view">
<svg width="0" height="0" aria-hidden="true" class="defs">
{icons}
</svg>
{local(part)}
<script src="app.js"></script>
<script src="lineups.js"></script>
<script>addEventListener('keydown', e => {{ if (!e.metaKey && !e.ctrlKey && !e.altKey) lineupsKey(e); }}); lineups(true);</script>
</body>
</html>
''')
write('style.css', local(read(PUB, 'style.css')))

# Pictures and videos: only what belongs to a lineup or a spawn.
def fill(folder, files):
    d = os.path.join(HERE, folder); os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        if f not in files: os.remove(os.path.join(d, f))
    for f, src in files.items():
        t = os.path.join(d, f)
        if not os.path.exists(t) or os.path.getsize(t) != os.path.getsize(src) or os.path.getmtime(t) < os.path.getmtime(src): shutil.copyfile(src, t)
D = json.loads(read(PUB, 'lineups.json')); ids = {l['id'] for m in D.values() for l in m['list']}
photo, video = {}, {}
for f in sorted(os.listdir(DATA)):
    k, ext = os.path.splitext(f)
    if ext == '.jpg' and (k in ids or k.startswith('spawn-') or k.endswith('-top') and k[:-4] in ids): photo[f] = os.path.join(DATA, f)
    if ext == '.mp4' and k in ids: video[f] = os.path.join(DATA, f)
fill('photo', photo); fill('video', video)
for x in ('nades', 'maps'): fill(x, {f: os.path.join(PUB, x, f) for f in os.listdir(os.path.join(PUB, x))})
write('lineups.json', json.dumps({**D, 'photos': [f[:-4] for f in photo], 'videos': [f[:-4] for f in video]}, ensure_ascii=False, separators=(',', ':')))
print(len(ids), 'lineups,', len(photo), 'pictures,', len(video), 'videos, icons', len(icons.splitlines()), 'missing:', used - set(re.findall(r'id="(i-[^"]+)"', icons)))

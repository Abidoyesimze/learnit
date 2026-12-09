import sys, os, re
sys.path.insert(0, os.path.dirname(__file__))
from scenes2 import *
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "illustrations")
os.makedirs(os.path.join(OUT, "characters"), exist_ok=True)
ALIAS = {"a-girl-reads-a-book-at-a-table":"reading","a-teacher-shows-the-class":"teaching","two-friends-travel-by-bus":"bus","the-church":"church","the-park":"park","the-sea":"sea","the-ocean":"ocean","the-airplane":"airplane","at-the-airport":"airport","the-market":"market","the-classroom":"classroom","the-kitchen":"kitchen","the-restaurant":"restaurant","the-hospital":"hospital","the-train-station":"train-station","the-street":"street","the-living-room":"living-room"}
NS = 'xmlns="http://www.w3.org/2000/svg"'
for slug, (title, bg, inner) in REG.items():
    name = ALIAS.get(slug, slug)
    svg = f'<svg {NS} viewBox="0 0 420 260" width="420" height="260"><title>{title}</title><rect width="420" height="260" fill="{bg}"/>{inner}</svg>'
    open(os.path.join(OUT, f"{name}.svg"), "w").write(svg)
poses = [("stand",""),("read",book),("teach",POINTER),("hand",""),("walk",suitcase),("wave","")]
for n, *_ in CAST:
    for pose, prop in poses:
        svg = f'<svg {NS} viewBox="0 0 120 222" width="120" height="222"><title>{n}</title>{P(n, pose, None, prop)}</svg>'
        open(os.path.join(OUT, "characters", f"{n.lower()}-{pose}.svg"), "w").write(svg)
print(len(REG), "scenes,", len(CAST) * len(poses), "characters")

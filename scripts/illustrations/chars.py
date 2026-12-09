import html
def hair(kind,c):
    return {
     "short":f'<path d="M19 28c-1.5-10 5-17 13.5-17 8 0 14 5.5 12.5 17-1-4.5-3-7-6-8.2-3.5 1.6-9.5 1.8-13.5-.2-3 1.4-5.6 4-6.5 8.4z" fill="{c}"/>',
     "afro":f'<circle cx="32" cy="19" r="15" fill="{c}"/><circle cx="20" cy="25" r="6" fill="{c}"/><circle cx="44" cy="25" r="6" fill="{c}"/>',
     "braids":f'<path d="M19 30c-1.5-11 5-18 13.5-18 8 0 14 6 12.5 18-1-5-3-8-6-9.5-4 1.8-9.5 1.8-13.5 0-3 1.5-5.5 4.5-6.5 9.5z" fill="{c}"/><path d="M19.5 30v16M23 32v17M44.5 30v16M41 32v17" stroke="{c}" stroke-width="3" stroke-linecap="round"/>',
     "bun":f'<circle cx="32" cy="9" r="6" fill="{c}"/><path d="M19 29c-1.5-10 5-17 13.5-17 8 0 14 6 12.5 17-1-5-3-8-6-9-4 1.5-9 1.5-13.5 0-3 1-5.5 4-6.5 9z" fill="{c}"/>',
     "fade":f'<path d="M19.5 27c-.5-9 5-15 12.5-15s13 6 12.5 15c-1.5-3-3.5-5-5-6-4.5 1-10.5 1-15 0-1.5 1-3.5 3-5 6z" fill="{c}"/>',
     "wrap":f'<path d="M18.5 27c-.5-10 5.5-16 13.5-16s14 6 13.5 16c-1-3-3-5-6-6.5-4.5 1.5-10.5 1.5-15 0-3 1.5-5 3.5-6 6.5z" fill="{c}"/><path d="M20 14c3-6 9-8 15-6 6 2 9 7 8 13-4-5-9-7-14-6-4 1-7 3-9 6z" fill="#d9a441"/><circle cx="43" cy="12" r="4.5" fill="#d9a441"/>',
    }[kind]
def head(skin,ear,hk,hc):
    back=hair(hk,hc) if hk=="afro" else ""
    return (back+f'<circle cx="19.5" cy="30" r="3.2" fill="{ear}"/><circle cx="44.5" cy="30" r="3.2" fill="{ear}"/><ellipse cx="32" cy="29" rx="12.5" ry="14" fill="{skin}"/>'
      +(hair(hk,hc) if hk!="afro" else '<path d="M20 24c2-9 7-12 12-12s10 3 12 12c-3-3-7-4-12-4s-9 1-12 4z" fill="'+hc+'"/>')+f'<circle cx="26.8" cy="30" r="1.5" fill="#0f172a"/><circle cx="37.2" cy="30" r="1.5" fill="#0f172a"/>'
      f'<path d="M24.5 26.2c1.2-.9 3-.9 4.2 0M35.3 26.2c1.2-.9 3-.9 4.2 0" fill="none" stroke="{hc}" stroke-width="1.3" stroke-linecap="round"/>'
      '<path d="M27.5 35.5c2.7 2.6 6.3 2.6 9 0" fill="none" stroke="#7a3f2e" stroke-width="1.6" stroke-linecap="round"/>')
def limb(pts,col,w=9):
    return f'<polyline points="{pts}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def person(skin,ear,hk,hc,top,bottom,shoe,pose="stand",skirt=False,prop=""):
    legs={"walk":("52,118 44,160 40,200","68,118 78,158 86,196"),}.get(pose,("52,118 51,160 50,200","68,118 69,160 70,200"))
    arms={"stand":(("42,66 36,92 36,114",),("78,66 84,92 84,114",)),
          "read":(("42,66 40,92 54,100",),("78,66 80,92 66,100",)),
          "teach":(("42,66 36,92 44,104",),("78,66 96,60 102,38",)),
          "hand":(("42,66 36,92 36,114",),("78,66 90,50 90,28",)),
          "walk":(("42,66 34,90 30,108",),("78,66 88,88 92,106",)),
          "wave":(("42,66 36,92 36,114",),("78,66 92,56 100,44",))}[pose]
    s=f'<ellipse cx="60" cy="212" rx="34" ry="5" fill="#0f172a" opacity=".08"/>'
    if skirt:
        s+=limb(legs[0],skin,8)+limb(legs[1],skin,8)
        s+=f'<path d="M42 112h36l8 56H34z" fill="{bottom}"/>'
        s+=f'<ellipse cx="50" cy="203" rx="8" ry="4.5" fill="{shoe}"/><ellipse cx="70" cy="203" rx="8" ry="4.5" fill="{shoe}"/>'
    else:
        s+=limb(legs[0],bottom,11)+limb(legs[1],bottom,11)
        end0=legs[0].split()[-1].split(","); end1=legs[1].split()[-1].split(",")
        s+=f'<ellipse cx="{int(end0[0])-1}" cy="{int(end0[1])+4}" rx="9" ry="4.8" fill="{shoe}"/><ellipse cx="{int(end1[0])+1}" cy="{int(end1[1])+4}" rx="9" ry="4.8" fill="{shoe}"/>'
    s+=f'<rect x="54" y="48" width="12" height="14" rx="5" fill="{ear}"/>'
    s+=f'<path d="M40 60c0-4 8-6 20-6s20 2 20 6l3 56H37z" fill="{top}"/>'
    for a in arms:
        pts=a[0]; s+=limb(pts,top,10); e=pts.split()[-1].split(","); s+=f'<circle cx="{e[0]}" cy="{e[1]}" r="5.2" fill="{skin}"/>'
    s+=prop
    s+=f'<g transform="translate(60 34) scale(1.3) translate(-32 -29)">{head(skin,ear,hk,hc)}</g>'
    return s
CAST=[ # name, skin, ear, hair kind, hair colour, top, bottom, shoe
 ("Amara","#8a5a3c","#7a4e33","afro","#14161c","#5a7a65","#2b3a4f","#1d1a17"),
 ("Kofi","#6b4430","#5c3a28","fade","#0e0f13","#d9a441","#2f4f6f","#e7e2d8"),
 ("Zainab","#a46f4b","#94613f","wrap","#14161c","#b9563e","#7a3f2e","#2b2f3a"),
 ("Tunde","#7a4f35","#6a432c","short","#0e0f13","#4f86b5","#3a3f4a","#1d1a17"),
 ("Ngozi","#5e3b29","#4f3122","braids","#0e0f13","#8a6fb0","#5a3f6f","#e7e2d8"),
 ("Sipho","#8f5d3e","#7f4f33","bun","#14161c","#2f6f8f","#d9c9a0","#2b2f3a"),
]
def P(name,pose="stand",skirt=None,prop=""):
    c=[x for x in CAST if x[0]==name][0]
    sk=skirt if skirt is not None else name in("Zainab","Ngozi")
    return person(c[1],c[2],c[3],c[4],c[5],c[6],c[7],pose,sk,prop)
def at(inner,x,y,k,flip=False):
    t=f'translate({x+(120*k if flip else 0)} {y}) scale({-k if flip else k} {k})'
    return f'<g transform="{t}">{inner}</g>'
def card(inner,w=120,h=222): return f'<svg viewBox="0 0 {w} {h}" width="{w*1.5}" height="{h*1.5}">{inner}</svg>'

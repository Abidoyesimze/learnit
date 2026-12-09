from scenes import *
TXT='font-family="Inter,system-ui,sans-serif" font-weight="700"'
def S(slug,title,bg,inner): REG[slug]=(title,bg,inner)
sun=lambda x,y,r=22:f'<circle cx="{x}" cy="{y}" r="{r}" fill="#f5d98a"/>'
# greeting
S("greeting","Saying hello","#e8f1f6",wall("#e8f1f6")+floor("#dce6de",200)+sun(350,46)+cloud(80,50)+at(P("Amara","wave"),96,26,.84)+at(P("Kofi","wave"),236,26,.84,True)+'<g fill="#f5d98a"><circle cx="208" cy="40" r="5"/><circle cx="222" cy="30" r="3.5"/><circle cx="194" cy="30" r="3.5"/></g>')
# introduction
tag=lambda t:f'<rect x="44" y="82" width="34" height="18" rx="3" fill="#fff" stroke="#b9563e" stroke-width="2"/><text x="61" y="95" text-anchor="middle" {TXT} font-size="7" fill="#b9563e">{t}</text>'
S("introduction","My name is","#f3efe4",wall("#f3efe4")+floor("#e8dcc0",200)+at(P("Zainab","wave",None,tag("Zainab")),70,24,.9)+at(P("Tunde","wave"),240,24,.9,True)+'<g><rect x="150" y="34" width="86" height="34" rx="14" fill="#fff" stroke="#e7e2d8"/><path d="M170 68l-8 12 22-12z" fill="#fff"/><circle cx="178" cy="51" r="3.5" fill="#5b6577"/><circle cx="193" cy="51" r="3.5" fill="#5b6577"/><circle cx="208" cy="51" r="3.5" fill="#5b6577"/></g>')
# thanks
gift='<rect x="56" y="104" width="30" height="24" rx="3" fill="#b9563e"/><rect x="69" y="104" width="4" height="24" fill="#f5d98a"/><rect x="56" y="113" width="30" height="4" fill="#f5d98a"/><path d="M71 104c-8-10-16-2-8 0M71 104c8-10 16-2 8 0" fill="none" stroke="#f5d98a" stroke-width="3"/>'
heart=lambda x,y,k=1:f'<path d="M{x} {y+8}c-14-9-10-20 0-14 10-6 14 5 0 14z" fill="#d9775c" transform="scale({k})"/>'
S("thanks","Thank you","#f6ecd9",wall("#f6ecd9")+floor("#e8dcc0",200)+at(P("Tunde","stand",None,gift),88,26,.9)+at(P("Ngozi","wave"),236,26,.9,True)+heart(180,60)+heart(200,40,.8))
# yes / no
S("yes-no","Yes and no","#eef3ef",wall("#eef3ef")+floor("#dce6de",200)+at(P("Amara","wave"),50,26,.9)+at(P("Sipho","wave"),250,26,.9,True)+'<circle cx="172" cy="74" r="30" fill="#5a7a65"/><path d="M158 74l10 10 18-20" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="250" cy="74" r="0" fill="none"/><circle cx="244" cy="74" r="30" fill="#b9563e"/><path d="M232 62l24 24M256 62l-24 24" stroke="#fff" stroke-width="7" stroke-linecap="round"/>')
# how are you
S("how-are-you","How are you?","#f3efe4",wall("#f3efe4")+floor("#e8dcc0",200)+at(P("Kofi","wave"),90,26,.9)+at(P("Zainab","wave"),230,26,.9,True)+'<rect x="150" y="30" width="46" height="34" rx="14" fill="#fff" stroke="#e7e2d8"/><text x="173" y="55" text-anchor="middle" '+TXT+' font-size="22" fill="#5b6577">?</text>')
# calendar
cal='<rect x="40" y="30" width="250" height="170" rx="10" fill="#fff" stroke="#e7e2d8" stroke-width="2"/><rect x="40" y="30" width="250" height="34" rx="10" fill="#b9563e"/><rect x="40" y="52" width="250" height="12" fill="#b9563e"/>'+"".join(f'<text x="{62+i*34}" y="84" text-anchor="middle" {TXT} font-size="11" fill="#5b6577">{d}</text>' for i,d in enumerate("MTWTFSS"))+"".join(f'<rect x="{46+(i%7)*34}" y="{94+(i//7)*30}" width="30" height="24" rx="5" fill="{"#f5d98a" if i==9 else "#f1eee7"}"/><text x="{61+(i%7)*34}" y="{111+(i//7)*30}" text-anchor="middle" {TXT} font-size="12" fill="#334155">{i+1}</text>' for i in range(21))
S("calendar","Days of the week","#eef3ef",wall("#eef3ef")+floor("#e0d4b8",206)+cal+at(P("Amara","wave"),300,36,.78))
# weather
tile=lambda x,y,bg,inner:f'<g transform="translate({x} {y})"><rect width="180" height="112" rx="14" fill="{bg}"/>{inner}</g>'
S("weather","The weather","#f3f7fa",wall("#f3f7fa")+
 tile(20,16,"#dff0f8",'<circle cx="90" cy="56" r="26" fill="#f5d98a"/>'+"".join(f'<path d="M{90+36*__import__("math").cos(a/4*6.283):.0f} {56+36*__import__("math").sin(a/4*6.283):.0f}l0 0" stroke="#f5d98a" stroke-width="6" stroke-linecap="round"/>' for a in range(16)))+
 tile(220,16,"#e4e9ee",cloud(70,64,1.5).replace('fill="#fff"','fill="#fff"')+cloud(120,52,1.1))+
 tile(20,136,"#cfd8e0",cloud(80,52,1.5)+"".join(f'<path d="M{54+i*22} 76l-6 18" stroke="#4f86b5" stroke-width="4" stroke-linecap="round"/>' for i in range(6)))+
 tile(220,136,"#e8f1f6",'<path d="M30 40h90q16 0 16-14t-16-14M30 62h110q18 0 18 14t-18 14M30 84h70" fill="none" stroke="#9fb8c8" stroke-width="6" stroke-linecap="round"/>'))
# feelings
def face(x,y,mouth,eyes="o",col="#f5d98a",brow=""):
    e='<circle cx="-9" cy="-4" r="3" fill="#2b2f3a"/><circle cx="9" cy="-4" r="3" fill="#2b2f3a"/>' if eyes=="o" else '<path d="M-13 -4h8M5 -4h8" stroke="#2b2f3a" stroke-width="3" stroke-linecap="round"/>'
    return f'<g transform="translate({x} {y})"><circle r="36" fill="{col}"/>{e}{brow}<path d="{mouth}" fill="none" stroke="#2b2f3a" stroke-width="3.5" stroke-linecap="round"/></g>'
S("feelings","Feelings","#f6ecd9",wall("#f6ecd9")+face(66,100,"M-14 10q14 14 28 0")+face(160,100,"M-14 16q14-14 28 0","o","#b6d3e8")+face(254,100,"M-14 14q14-10 28 0","o","#e8a08c",'<path d="M-16 -14l10 4M16 -14l-10 4" stroke="#2b2f3a" stroke-width="3.5" stroke-linecap="round"/>')+face(348,100,"M-10 12h20","-","#d8cfe8")+'<path d="M60 170h300" stroke="#e7e2d8" stroke-width="3"/>'+at(P("Amara","wave"),130,30,.0001)+'<rect x="0" y="190" width="420" height="70" fill="#e8dcc0"/>')
# body
dots="".join(f'<circle cx="{x}" cy="{y}" r="9" fill="none" stroke="#b9563e" stroke-width="3"/>' for x,y in [(210,56),(150,150),(270,150),(190,226),(230,226)])
S("body","The body","#eef3ef",wall("#eef3ef")+floor("#dce6de",230)+at(P("Sipho","stand"),150,6,.98).replace('</g>','</g>',1)+'<g transform="translate(150 6) scale(.98)"><circle cx="60" cy="34" r="22" fill="none" stroke="#b9563e" stroke-width="3"/><circle cx="36" cy="114" r="9" fill="none" stroke="#b9563e" stroke-width="3"/><circle cx="84" cy="114" r="9" fill="none" stroke="#b9563e" stroke-width="3"/><circle cx="50" cy="204" r="11" fill="none" stroke="#b9563e" stroke-width="3"/><circle cx="70" cy="204" r="11" fill="none" stroke="#b9563e" stroke-width="3"/></g>')
# countries
flag=lambda x,y,cols,vert=True:f'<g transform="translate({x} {y})"><rect x="0" y="0" width="3" height="60" fill="#7a5d3c"/>'+"".join((f'<rect x="{3+i*17}" y="0" width="17" height="34" fill="{c}"/>' if vert else f'<rect x="3" y="{i*11.4}" width="51" height="11.4" fill="{c}"/>') for i,c in enumerate(cols))+'</g>'
S("countries","Countries","#dff0f8",wall("#dff0f8")+floor("#dce6de",212)+'<circle cx="210" cy="104" r="70" fill="#4f9bc2"/><path d="M168 70q22-14 40 0t6 24-30 8-26-12zM218 110q26-8 34 14t-14 30-24-14zM180 130q10 4 6 16t-14 4z" fill="#7ea48a"/><ellipse cx="210" cy="104" rx="70" ry="14" fill="none" stroke="#fff" stroke-width="2" opacity=".5"/>'+flag(92,70,["#1f8a4c","#fff","#1f8a4c"])+flag(296,70,["#2f5fa8","#fff","#d9573e"])+at(P("Zainab","wave"),14,62,.62)+at(P("Kofi","wave"),344,62,.62,True)+'<rect x="196" y="176" width="28" height="36" fill="#7a5d3c"/><rect x="170" y="206" width="80" height="10" rx="4" fill="#7a5d3c"/>')
# directions
sign='<rect x="198" y="40" width="8" height="170" fill="#7a5d3c"/><path d="M206 52h86l16 14-16 14h-86z" fill="#b9563e"/><path d="M198 92h-86l-16 14 16 14h86z" fill="#4f86b5"/><path d="M206 132h70l14 12-14 12h-70z" fill="#5a7a65"/>'
S("directions","Directions","#e8f1f6",wall("#e8f1f6")+floor("#aeb8c2",206)+'<rect y="206" width="420" height="4" fill="#fff" opacity=".7"/>'+sun(60,46)+sign+at(P("Kofi","hand"),310,10,.88))
# hotel
S("hotel","The hotel","#f3e9db",wall("#f3e9db")+floor("#d9c4a8",204)+'<rect x="30" y="40" width="80" height="60" rx="4" fill="#fff"/><text x="70" y="78" text-anchor="middle" '+TXT+' font-size="13" fill="#b9563e">HOTEL</text>'+seat("Zainab",150,30,.9,160,"wave")+'<rect x="110" y="160" width="190" height="14" rx="5" fill="#8a6c47"/><rect x="110" y="174" width="190" height="34" fill="#7a5d3c"/><circle cx="232" cy="150" r="9" fill="#f5d98a"/><rect x="229" y="158" width="6" height="4" fill="#7a5d3c"/>'+at(P("Tunde","walk",None,suitcase),310,18,.86))
# clothes
S("clothes","Clothes","#f4ecf6",wall("#f4ecf6")+floor("#e0d4e8",204)+'<rect x="40" y="70" width="190" height="6" rx="3" fill="#7a5d3c"/><rect x="44" y="76" width="4" height="130" fill="#7a5d3c"/><rect x="222" y="76" width="4" height="130" fill="#7a5d3c"/>'+"".join(f'<path d="M{x} 78l12-8 12 8 10 8-8 8-6-4v38h-16v-38l-6 4-8-8z" fill="{c}"/>' for x,c in [(62,"#b9563e"),(108,"#4f86b5"),(154,"#d9a441"),(200,"#5a7a65")])+'<path d="M92 150h40l8 50h-56z" fill="#8a6fb0"/>'+at(P("Ngozi","wave"),270,26,.86))
# morning / my day
S("morning","My day","#f6ecd9",wall("#f6ecd9")+floor("#e8dcc0",204)+'<rect x="20" y="124" width="170" height="80" rx="10" fill="#8aa6c4"/><rect x="20" y="108" width="40" height="40" rx="12" fill="#fff"/><rect x="40" y="132" width="150" height="34" rx="8" fill="#b9563e"/><rect x="230" y="150" width="60" height="54" rx="6" fill="#8a6c47"/><circle cx="260" cy="138" r="16" fill="#fff" stroke="#2b2f3a" stroke-width="3"/><path d="M260 138v-9M260 138l7 4" stroke="#2b2f3a" stroke-width="3" stroke-linecap="round"/><rect x="310" y="40" width="70" height="62" rx="4" fill="#cfe0ee"/>'+sun(345,70,12)+at(P("Amara","wave"),300,22,.9))
# party / invitation
bal=lambda x,y,c:f'<path d="M{x} {y+34}q4 30-2 60" fill="none" stroke="#9aa3ae" stroke-width="2"/><ellipse cx="{x}" cy="{y}" rx="16" ry="20" fill="{c}"/>'
S("party","The invitation","#f6ecd9",wall("#f6ecd9")+floor("#e8dcc0",204)+bal(50,60,"#b9563e")+bal(84,44,"#4f86b5")+bal(340,56,"#d9a441")+bal(372,70,"#5a7a65")+'<rect x="170" y="168" width="80" height="36" rx="5" fill="#f4efe4"/><rect x="170" y="156" width="80" height="14" rx="5" fill="#d9775c"/><rect x="206" y="136" width="4" height="20" fill="#f5d98a"/><path d="M208 128q-5 6 0 10 5-4 0-10z" fill="#f0b24a"/>'+at(P("Zainab","wave"),90,34,.8)+at(P("Kofi","wave"),250,34,.8,True)+at(P("Ngozi","wave"),300,52,.7,True))
# colours
paint=lambda x,c:f'<circle cx="{x}" cy="0" r="14" fill="{c}"/>'
S("colours","Colours","#f6ecd9",wall("#f6ecd9")+floor("#e8dcc0",204)+'<path d="M80 70q-40 30-10 70t80 50q40 4 70-20t24-60-50-50-114 10z" fill="#e8c9a0"/><g transform="translate(0 0)">'+"".join(f'<circle cx="{cx}" cy="{cy}" r="14" fill="{c}"/>' for cx,cy,c in [(96,92,"#d9573e"),(130,78,"#f0b24a"),(168,86,"#5a7a65"),(190,116,"#4f86b5"),(168,150,"#8a6fb0"),(128,166,"#2b2f3a")])+'<ellipse cx="108" cy="134" rx="12" ry="9" fill="#f6ecd9"/></g>'+at(P("Amara","wave"),270,26,.86))
# numbers
S("numbers","Numbers","#f3efe4",wall("#f3efe4")+floor("#e8dcc0",204)+'<rect x="20" y="150" width="380" height="8" rx="4" fill="#8a6c47"/>'+"".join(
  "".join(f'<circle cx="{34+(i)*46+ (j%2)*14 }" cy="{140-(j//2)*14}" r="7" fill="{["#d9573e","#f0b24a","#7ea48a"][i%3]}"/>' for j in range(i+1)) +f'<text x="{40+i*46}" y="188" text-anchor="middle" {TXT} font-size="22" fill="#334155">{i+1}</text>' for i in range(8))+'')
# question words
S("questions","Asking questions","#eef3ef",wall("#eef3ef")+floor("#dce6de",200)+at(P("Tunde","hand"),70,12,.9)+at(P("Amara","wave"),250,26,.9,True)+'<rect x="150" y="26" width="64" height="48" rx="16" fill="#fff" stroke="#e7e2d8"/><text x="182" y="62" text-anchor="middle" '+TXT+' font-size="34" fill="#b9563e">?</text>')

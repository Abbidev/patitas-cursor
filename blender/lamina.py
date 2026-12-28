# python lamina.py: junta las fotos de A y B, y las compara en tamano real sobre fondos de escritorio
from PIL import Image, ImageDraw, ImageFont
F='#dfe8e6'; t=lambda n: ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',n)
ab=lambda v,n: Image.open(f'fotos/{v}-{n}.png').convert('RGBA')
N={'A':'A · Cabezón, como la referencia','B':'B · Punto medio'}
for v in 'AB':
    m=Image.new('RGB',(1500,1010),F); d=ImageDraw.Draw(m); d.text((40,24),N[v],font=t(34),fill='#4a3a34')
    im=ab(v,'heroe').resize((620,620),Image.LANCZOS); m.paste(im,(0,150),im)
    for i,(n,txt) in enumerate([('frente','frente'),('perfil','perfil'),('espalda','espalda'),('app','como se ve en la app'),('app2','de costado'),('app3','de espaldas')]):
        x,y=610+(i%3)*295,70+(i//3)*465; im=ab(v,n).resize((400,400),Image.LANCZOS); m.paste(im,(x-55,y),im); d.text((x+145,y+405),txt,font=t(20),fill='#6b5a52',anchor='mm')
    m.save(f'fotos/modelo-{v}.png')
m=Image.new('RGB',(1300,760),F); d=ImageDraw.Draw(m)
for i,v in enumerate('AB'):
    im=ab(v,'heroe').resize((500,500),Image.LANCZOS); m.paste(im,(80+i*620,50),im); d.text((330+i*620,32),N[v],font=t(28),fill='#4a3a34',anchor='mm')
    for j,f in enumerate(['#ffffff','#1e1f24','#4a7fc0','#d9a066']):
        x=50+i*620+j*145; d.rectangle((x,575,x+140,705),fill=f)
        im=ab(v,['app','app2','app3','app'][j]).resize((70,70),Image.LANCZOS); m.paste(im,(x+35,605),im)
d.text((650,732),'tamaño Mediano de la app, sobre distintos fondos',font=t(18),fill='#6b5a52',anchor='mm'); m.save('fotos/comparacion.png')

"""After waterfront.mjs, before anims.py city and overview.py.
python3 -I art/stackacres-td/limezu/city_districts.py <packs> <repo>
Packs: mext/Modern_Exteriors_16x16, Modern tiles_Free/Interiors_free.
Coordinates are native pixels. Ground is 2x. Keep the gate, bridge and all room exits fixed.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw

packs, repo = map(Path, sys.argv[1:])
theme = packs / 'mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16'
out = repo / 'public/stackacres-td/areas/city'
area = json.loads((out / 'area.json').read_text())
if area['height'] != 64:
    raise SystemExit('Run on the waterfront.mjs export before adding Southbank.')
ground = Image.open(out / 'ground-0.png').convert('RGBA')
terrain = Image.open(theme / '2_City_Terrains_16x16.png').convert('RGBA')
interior = Image.open(packs / 'Modern tiles_Free/Interiors_free/16x16/Interiors_free_16x16.png').convert('RGBA')
pictures = {}


def single(section, name):
    path, = theme.glob(f'{section}_*Singles*/*_16x16_{name}.png')
    return Image.open(path).convert('RGBA')


def pave(left, top, right, bottom, road=False):
    for y in range(top, bottom, 16):
        for x in range(left, right, 16):
            u, v = ((7*x+y) % 80, 64+(x+3*y) % 64) if road else (144+x%32, y%32)
            stamp(terrain.crop((u, v, u+16, v+16)), x, y)


def stamp(pic, x, y):
    ground.alpha_composite(pic.resize((pic.width*2, pic.height*2), Image.NEAREST), (x*2, y*2))


def frame(name, pic):
    key = 'district-' + name
    pictures[key] = pic
    return dict(frame=key, frames=[key], atlas='decor:city', ax=pic.width//2, ay=pic.height,
                w=pic.width, h=pic.height, scale=1)


def put(section, name, x, y, width=0, rows=1):
    pic = single(section, name)
    pic = pic.crop(pic.getbbox())
    left = x//16 - width//2
    blocks = [[tx, ty] for tx in range(left, left+width) for ty in range(y//16-rows, y//16)]
    props.append(dict(**frame(name, pic), x=x, y=y, blocks=blocks))


def building(tag):
    return next(p for p in props if p.get('tag') == tag)


# Open the former wooded strip beside the harbour. Keep a buffer between the
# playground and the precinct, and leave a north-south walk to the footbridge.
props = area['props'] = [p for p in area['props'] if not (
    p.get('sway') and p['y'] > 1000 and p['x'] != 250
    or p['frame'] == 'c39_0' and p['x'] == 394
    or p.get('sway') and 1070 < p['x'] < 1660 and 460 < p['y'] < 910
    or p['frame'] == 'street_Antenna' and p['x'] == 1268)]
police = building('policestation')
police.update(frame('precinct', single(15, 'Police_Station_1')), x=1240, y=752,
              blocks=[[x,y] for x in range(68,87) for y in range(43,47)])
for p in props:
    if p['frame'] == 'street_Flower_Bush_1' and p['x'] == 260:
        p['x'] = 197
    if p.get('revival', {}).get('institution') == 'safety' and p['y'] < 400 and p['x'] < 1350:
        p['x'] -= 132
        p['y'] += 400
# The reserved transit frontage is now on the north side of the through road.
next(z for z in area['zones'] if z['tag'] == 'transit-slot').update(x=1232, y=272, w=112, h=80)
pave(1088, 304, 1648, 368)
pave(1232, 224, 1344, 320)
pave(1088, 448, 1632, 496)
pave(1072, 624, 1648, 912)
pave(1568, 480, 1648, 656)
pave(1584, 448, 1632, 848, True)
pave(1088, 800, 1632, 864, True)
pave(1280, 368, 1376, 400, True)
pave(1584, 416, 1632, 448, True)
draw = ImageDraw.Draw(ground)


def box(x,y,w,h,colour):
    draw.rectangle((2*x,2*y,2*(x+w)-1,2*(y+h)-1), colour)


chalk = '#cec6d7'
for x in range(1104, 1584, 32):
    if not 1360 <= x < 1424:
        box(x,831,14,2,chalk)
for y in range(480, 788, 32):
    box(1607,y,2,14,chalk)
for x in range(1376,1408,6):
    box(x,804,3,56,chalk)
for y in (464, 752):
    for i in range(6):
        box(1588,y+i*5,40,3,chalk)
for x in (1581,1632):
    box(x,448,3,352,'#726676')
for x,w in [(1088,288),(1408,176)]:
    box(x,797,w,3,'#726676')
    box(x,864,w,3,'#726676')

# Bus lay-by with the park fountain behind it. Patrol bays face the quay.
for x in (1416,1464,1512):
    stamp(terrain.crop((0,128,48,208)), x, 704)
put(15,'Police_Car_3',1440,784,2,4)
put(15,'Police_Car_4',1536,784,2,4)
put(15,'Parking_Booth_1',1432,688,2)
put(3,'Traffic_Sign_19',1558,699)
put(3,'Parking_Meter_1',1410,705)
put(10,'Bus_Stop_1',1280,344,4)
put(10,'Bus_Stop_Sign_1',1330,348)
put(3,'Bench_1',1330,292)
for x,y in [(1248,288),(1328,240),(1552,480),
            (1424,648),(1544,648),(1104,896),(1344,896),(1488,896),(1600,896)]:
    put(3,'Tree_9',x,y,1)
for x in (1120,1248,1456,1552):
    put(3,'Street_Lamp_2',x,894)
for x in (1176,1296,1536):
    put(3,'Bench_1',x,896,2)
for x in (1168,1248,1328,1464,1504):
    put(3,'Flower_Bush_1',x,476)
for x in (1424,1464,1504,1544):
    put(17,'Bush_14',x,640)
put(17,'Grass_Arch_3',1512,688)
put(3,'Traffic_Sign_18',1360,792)
put(3,'Traffic_Sign_18',1424,887)
put(3,'Hydrant_1',1210,774)
put(15,'Police_Box_1',1100,784,1)
put(3,'Traffic_Sign_41',1572,800)

# Build a narrow version of the hotel from its own centre, outer pilasters
# and one window bay on each side. Retain the inn's footprint and door.
hotel = single(12,'Hotel_1')
inn = Image.new('RGBA',(144,208))
for x,l,r in [(0,0,16),(16,32,64),(48,112,160),(96,208,240),(128,256,272)]:
    inn.paste(hotel.crop((l,160,r,368)),(x,0))
inn.paste(hotel.crop((64,0,208,80)),(0,0))
inn.alpha_composite(single(12,'Luggage_Trolley_2'),(106,160))
building('inn').update(frame('hotel',inn))
# Give the tailor and bakery a side passage each. Move their thresholds
# and steps in whole tiles so the facade test and collision grid agree.
for tag,dx in [('tailor',-16),('bakery',16)]:
    p = building(tag)
    p['x'] += dx
    p['blocks'] = [[x+dx//16,y] for x,y in p['blocks']]

# Five-pixel capitals on enamel fascia plates. Use doubled source pixels
# so the names stay legible at walking zoom without shipping a font.
letters = dict(A='25755', B='65656', C='34443', D='65556', E='74647',
               F='74644', G='34553', I='72227', L='44447', N='57775',
               O='25552', R='65655', S='34216', T='72222', U='55557',
               Y='55222', H='55755', P='65644', M='57755')


def marquee(pic, title, top, colour):
    pen = ImageDraw.Draw(pic)
    width = 8*len(title)+10
    left = (pic.width-width)//2
    for inset,ink in enumerate(('#382d40','#deb575',colour)):
        pen.rectangle((left+inset,top+inset,left+width-inset,top+19-inset),ink)
    for i,char in enumerate(title):
        for row,bits in enumerate(letters.get(char,'')):
            for col in range(3):
                if int(bits) & (4>>col):
                    x,y = left+6+8*i+2*col,top+5+2*row
                    pen.rectangle((x,y,x+1,y+1),'#fff1d2')


# The kitchen's red roof gets a marquee. Interior flower boxes and a
# vent cap give the blank waterfront roofs a distinct silhouette.
sheet = Image.open(out / 'props.png').convert('RGBA')
frames = json.loads((out / 'props.json').read_text())['frames']
for tag in ('restaurant','generalstore','elevator','grocery','bakery'):
    p = building(tag)
    f = frames[p['frame']]['frame']
    pic = sheet.crop((f['x'],f['y'],f['x']+f['w'],f['y']+f['h']))
    if tag in ('bakery','grocery'):
        pic.alpha_composite(single(3,'Structure_Roof_Prop_3'),(11,8))
        pic.alpha_composite(single(3,'Structure_Roof_Prop_6'),(42,8))
    else:
        title,colour = {'restaurant':('BISTRO','#933f40'),'generalstore':('SUPPLY','#356755'),
                        'elevator':('GRAIN','#54446b')}[tag]
        marquee(pic,title,46,colour)
        flowers = interior.crop((0,880,48,912))
        pic.alpha_composite(flowers,(6,68))
        pic.alpha_composite(flowers,(58,68))
    p.update(frame(tag,pic))

# A bus bay, a marked crossing and lit signs along the through route.
for i,char in enumerate('BUS'):
    for row,bits in enumerate(letters[char]):
        for col in range(3):
            if int(bits) & (4>>col):
                box(1300+i*8+col*2,385+row*2,2,2,'#efb64c')
box(1292,378,40,2,'#efb64c')
box(1292,378,2,18,'#efb64c')
box(1330,378,2,18,'#efb64c')

# Southbank. Leave sightlines down both sides of the square and all the
# way from the bridge to the shore road. Texture stays under 4096 px.
area['height'] = 116
ground = ground.crop((0,0,3392,area['height']*32))
lawn = ground.crop((2784,160,2912,288))
for y in range(1024,1856,64):
    for x in range(0,1696,64):
        ground.paste(lawn,(2*x,2*y))
draw = ImageDraw.Draw(ground)
pave(32,1024,1664,1056)
pave(32,1008,640,1024)
pave(1072,1008,1664,1024)
pave(1376,992,1408,1008)
for left in [48,544,1360]:
    pave(left-16,1056,left+80,1792)
    pave(left,1056,left+64,1792,True)
    for y in range(1072,1776,32):
        box(left+31,y,2,14,chalk)
for top in (1344,1728):
    pave(32,top-32,1664,top+96)
    pave(48,top,1648,top+64,True)
    for x in range(128,1648,32):
        if x not in (544,576,1360,1392):
            box(x,top+31,14,2,chalk)
    for x in (496,624,1312,1440):
        for i in range(6):
            box(x+5*i,top+3,3,58,chalk)
        put(3,'Traffic_Sign_18',x,top-4)
    for x in (160,352,680,880,1056,1264,1616):
        put(3,'Street_Lamp_2',x,top+92)
        area['lights'].append(dict(kind='lamp',x=x,y=top+46))
    for x in (204,460,780,1016,1160,1512):
        put(3,'Tree_9',x,top+92,1)
    for x in (208,392,1168):
        put(3,'Flower_Bush_1',x,top-4)
    for x in (208,272,1072):
        stamp(terrain.crop((0,128,48,208)).rotate(90,expand=True).resize((64,28),Image.NEAREST),x,top+34)
    put(10,'Car_Left_1' if top==1344 else 'Car_Left_5',240,top+62,3)
    put(10,'Car_Right_3' if top==1344 else 'Car_Right_9',1104,top+62,3)

# Name, centre, street level, sprite, offset to the front door.
lots = [
    ('iris',216,1296,'Villa_3',-24), ('felix',408,1296,'Terraced_House_1',-48),
    ('sam',752,1296,'One_Story_House',48), ('olive',1192,1296,'Japanese_House',-32),
    ('rhea',1544,1296,'Villa_1',-24), ('vince',224,1680,'Terraced_House_4',32),
    ('winnie',424,1680,'Villa_4',-24), ('tilly',736,1680,'Tree_House_1',-24),
    ('hugo',1200,1680,'Villa_2',-24), ('ned',1544,1680,'Terraced_House_2',-48),
]
for resident,x,y,style,offset in lots:
    if style.startswith(('Villa','Tree')):
        pic = single(7,style)
    else:
        pic = Image.open(theme / f'24_Additional_Houses_Singles_16x16/24_Additional_Houses_{style}_16x16.png').convert('RGBA')
    door = x+offset
    left,right = (x-pic.width//2+15)//16,(x+pic.width//2)//16
    blocks = [[i,j] for i in range(left,right) for j in range(y//16-3,y//16)]
    props.append(dict(**frame(style,pic),x=x,y=y,blocks=blocks,tag='home:'+resident))
    area['zones'].append(dict(tag='door:'+resident,x=door-8,y=y-16,w=16,h=16))
    put(3,'Mailbox_1',door+36,y+12)
    put(17,'Bush_14',door+64 if offset < -32 else door-48,y+12)
    if style not in ('Tree_House_1','One_Story_House'):
        put(17,'Flowers_Bench_Horizontal',x+54,y-2)
    put(3,'Tree_9',x+64 if offset < -32 else x-64,y+10)
    box(x-pic.width//2+10,y,pic.width-20,3,'#607c56')
    pave(door-16,y,door+16,y+16)

# Community gardens between the two residential rows.
for top in (1072,1456):
    pave(896,top,1056,top+240)
    for x in (904,1048):
        for dy in (32,80,128,176):
            put(17,'Bush_12',x,top+dy,1)
    for x in (944,1008):
        put(17,'Flowers_Bench_Horizontal',x,top+48,2)
    for x in (928,1024):
        put(3,'Bench_1',x,top+192,2)
    put(17,'Grass_Arch_3',976,top+240)
    put(17,'Bush_14',928,top+236,2)
    put(17,'Bush_14',1024,top+236,2)
# Edge planting, picnic lawns and the riverside walk.
for x in (160,288,368,480,672,848,1072,1216,1328,1496,1624):
    put(3,'Tree_9',x,1040)
for x in (336,752,924,1144,1560):
    put(3,'Bench_1',x,1042 if 640 < x < 1072 else 1012)
for x in (648,852):
    put(3,'Tree_2',x,1520)
    put(17,'Bush_14',x,1530,1)
put(11,'Benched_Table_4',840,1576,2)
put(17,'Pergola_Example',1096,1552)
put(17,'Grass_Statue_1',640,1616)
put(3,'Tree_2',1312,1536)
put(17,'Flowers_Bench_Horizontal',1312,1564)
put(17,'Bush_14',1296,1600,2)
for x in (304,488,656,1320,1456,1632):
    put(3,'Tree_1',x,1680)
for x in range(24,1696,48):
    put(3,'Tree_1',x,1856)
for y in range(1072,1810,64):
    for x in (16,1680):
        put(3,'Tree_2',x,y)

# Keep walkable scenery in decor. Solid props use the native props sheet
# and the city's cached alpha hit masks. Never duplicate a shared frame.
solid = {p['frame'] for p in props if p['blocks'] or p.get('tag')}
for p in props:
    if p['frame'] in pictures and p['frame'] in solid:
        p.pop('atlas',None)


def append_sheet(name, images):
    data = json.loads((out / f'{name}.json').read_text())
    base = Image.open(out / f'{name}.png').convert('RGBA')
    atlas = Image.new('RGBA',(base.width,base.height+2048))
    atlas.paste(base)
    x,y,row = 0,base.height+2,0
    for key,pic in sorted(images, key=lambda item:-item[1].height):
        w,h = pic.size
        if x+w > atlas.width:
            x,y,row = 0,y+row+2,0
        atlas.paste(pic,(x,y))
        data['frames'][key] = dict(frame=dict(x=x,y=y,w=w,h=h),rotated=False,trimmed=False,
                                   spriteSourceSize=dict(x=0,y=0,w=w,h=h),sourceSize=dict(w=w,h=h))
        x += w+2
        row = max(row,h)
    atlas = atlas.crop((0,0,atlas.width,y+row+2))
    data['meta']['size']['h'] = atlas.height
    atlas.save(out/f'{name}.png')
    (out/f'{name}.json').write_text(json.dumps(data,separators=(',',':')))


append_sheet('props', [(k,v) for k,v in pictures.items() if k in solid])
append_sheet('decor', [(k,v) for k,v in pictures.items() if k not in solid])
# Every 2x2 block is a single source pixel. Save 36 MiB of decoded texture.
native = ground.resize((area['width']*16,area['height']*16),Image.NEAREST)
assert native.resize(ground.size,Image.NEAREST).tobytes() == ground.tobytes()
native.save(out/'ground-0.png')
(out/'area.json').write_text(json.dumps(area,separators=(',',':')))

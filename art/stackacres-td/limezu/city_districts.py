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
               Y='55222', H='55755', P='65644', M='57755', K='55655')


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

# The shopping centre faces the arrival road. Hank and Priya take the
# two upstairs flats on the other bank. Their ownership IDs never change.
props[:] = [p for p in props if not (752 <= p['x'] < 1088 and 48 < p['y'] <= 368)]
area['lights'] = [l for l in area['lights'] if not (752 <= l['x'] < 1088 and l['y'] <= 368)]
area['zones'] = [z for z in area['zones'] if z['tag'] not in ('door:hank','door:priya')]
tiles = Image.open(theme / '1_Terrains_and_Fences_16x16.png').convert('RGBA')


animated = theme.parent / 'Animated_16x16/Animated_sheets_16x16'


def first(name,width):
    sheet = Image.open(animated / (name+'.png')).convert('RGBA')
    return sheet.crop((0,0,width,sheet.height))


def frontage(tag, pic, x, y, door=None):
    left, right = (x-pic.width//2+15)//16, (x+pic.width//2)//16
    blocks = [[i,j] for i in range(left,right) for j in range(y//16-3,y//16)]
    props.append(dict(**frame(tag.replace(':','-'),pic),x=x,y=y,blocks=blocks,tag=tag))
    if door is not None:
        area['zones'].append(dict(tag='door:'+tag.split(':')[1],x=door-8,y=y-16,w=16,h=16))
    for dx in (-pic.width//4,pic.width//4):
        area['lights'].append(dict(kind='window',x=x+dx,y=y-63))


def curb(x,y,w):
    for i,c in enumerate(('#b7aaa8','#776c70','#484457','#3d3844')):
        box(x,y-4+i,w,1,c)


def bay(x,y,car=None):
    stamp(terrain.crop((144,128,224,160)),x,y)
    if car:
        put(10,car,x+40,y+29,3)


pave(752,48,1088,368)
curb(752,368,336)
mall = single(9,'Mall_1')
mall.alpha_composite(single(9,'Mall_Signboard_1'),(160,92))
mall.alpha_composite(single(9,'Mall_Props_1'),(224,116))
mall.alpha_composite(first('Shopping_Center_Door_2_Left',64),(112,144))
mall.alpha_composite(first('Shopping_Center_Door_2',64),(208,144))
frontage('mall',mall,896,240)
put(9,'Shopping_Carts_3',803,302,3,2)
put(9,'Mall_Props_3',939,244,1)
put(3,'Small_Closed_Trash_Can',914,244)
put(3,'Small_Closed_Trash_Can',962,244)
for x,tree in ((765,765),(1000,1031)):
    put(3,'Tree_13',tree,235,1)
    for y in (272,304,336):
        put(3,'Flower_Bush_5',x,y)
pave(1024,272,1104,368,True)
put(3,'Underground_Parking_3',1064,339,6,5)
box(1063,340,2,16,chalk)
bay(816,348)
bay(928,348,'Car_Left_5')
put(3,'Traffic_Sign_18',907,361)
put(3,'Parking_Meter_1',816,344)
put(3,'Green_Closed_Trash_Can',1060,202)
put(3,'Green_Open_Full_Trash_Can',1060,234)
put(3,'Street_Lamp_2',778,362)

# Three distinct pedestrian blocks on the south quay, with a through
# street from each end of the embankment and a continuous southern loop.
area['height'] = 128
ground = ground.crop((0,0,3392,area['height']*32))
lawn = ground.crop((2784,160,2912,288))
for y in range(1024,2048,64):
    for x in range(0,1696,64):
        ground.paste(lawn,(2*x,2*y))
draw = ImageDraw.Draw(ground)
pave(32,1024,1664,1072)
pave(32,1008,640,1024)
pave(1072,1008,1664,1024)
pave(1376,992,1408,1008)
# The west route follows the water's edge between the mill parking
# lot and the flats. A branch leads directly into Cedar Court.
pave(560,928,592,1024)
pave(352,976,576,1008)
pave(352,912,384,1024)
put(3,'Street_Lamp_2',394,969)
put(3,'Street_Lamp_2',544,968)
for x in (416,448,480,512):
    put(17,'Bush_14',x,974)
for x in (320,400,548):
    put(3,'Flowers_2',x,962)
pave(32,1392,1664,1536)
pave(32,1888,1664,2016)
for left in (32,480,1152,1600):
    start,stop = (1520,1920) if left in (32,1600) else (1056,1440)
    pave(left-16,start,left+80,stop)
    pave(left,start,left+64,stop,True)
    for y in range(start+16,stop-16,32):
        box(left+31,y,2,14,chalk)
for top in (1440,1920):
    pave(32,top,1664,top+80,True)
    curb(32,top,1632)
    for x in range(48,1648,32):
        if top==1920 or not (480 <= x < 544 or 1152 <= x < 1216):
            box(x,top+39,14,2,chalk)
    for x in ((480,1152) if top==1440 else (32,1600)):
        pave(x,top-16,x+64,top+16,True)
    if top==1440:
        for x in (32,1600):
            pave(x,top+64,x+64,top+112,True)
    for x in (400,608,1072,1232,1568):
        for i in range(6):
            box(x+6*i,top+4,3,72,chalk)
        put(3,'Traffic_Sign_18',x-14,top-4)
    for x in (128,320,688,896,1008,1344,1504):
        put(3,'Street_Lamp_2',x,top+95)
    for x in (192,368,740,968,1296,1464):
        put(3,'Tree_13',x,top+95)
    for x in (96,256,1360):
        bay(x,top-14)
    bay(176,top-14,'Car_Left_3')
    bay(1440,top-14,'Car_Right_9')

# Herringbone court. Four apartment entrances face two short parallel
# walks, connected by a tree-lined passage along the candy stalls.
for x in range(32,464,16):
    for y in range(1104,1424,16):
        u,v = 432+x%32,144+y%32
        stamp(tiles.crop((u,v,u+16,v+16)),x,y)
for x in range(32,448,32):
    put(3,'Tree_5',x,1114)
# A short border of wrought iron with openings toward the river and plaza.
rail = Image.new('RGBA',(16,32))
rail.paste(tiles.crop((368,960,384,976)))
rail.paste(tiles.crop((368,992,384,1008)),(0,16))
for x in range(32,448,16):
    if x<304 or x>368:
        stamp(rail,x,1096)
    if x>=288:
        stamp(rail,x,1248)
for name,x,y,n in [('iris',112,1200,1),('felix',256,1200,2),
                   ('vince',112,1392,3),('winnie',256,1392,3)]:
    condo = single(4,f'Condo_5_{n}')
    if n == 3:
        low = condo.crop((0,32,96,176))
        low.paste(condo.crop((0,0,96,64)))
        condo = low
    condo.alpha_composite(single(3,'Structure_Roof_Prop_6' if n==1 else 'Structure_Roof_Prop_3'),(57,9))
    if name in ('iris','vince'):
        condo.alpha_composite(single(3,'Structure_Roof_Prop_1'),(12,20))
    frontage('home:'+name,condo,x,y,x)
    put(3,'Small_Closed_Trash_Can',x-36,y+4)
    put(3,'Mailbox_1',x+36,y+5)
for x in (48,168,200,320):
    put(3,'Tree_8',x,1216,1)
for x in (184,360):
    put(3,'Bench_1',x,1192,2)
put(3,'Bench_1',184,1344,2)
put(3,'Street_Lamp_2',392,1216)
put(3,'Street_Lamp_2',352,1420)
put(3,'Candies_Cart_2',352,1336,2)
put(3,'Candies_Cart_3',416,1336,2)
for x in range(48,336,32):
    if x not in (112,240,272):
        put(17,'Bush_14',x,1424,2)
for y in range(1104,1216,16):
    for x in range(368,464,16):
        stamp(tiles.crop((16,112,32,128)),x,y)
        if (x//16+y//16)%3==0:
            stamp(single(3,'Flowers_1'),x,y)
for x in (372,428):
    put(3,'Tree_7',x,1152)
put(3,'Green_Closed_Trash_Can',328,1128)
put(3,'Green_Closed_Trash_Can',356,1128)
put(17,'Small_Bench_Horizontal',418,1190,2)

# The stepped roofs of the food street share a parapet. Keep each front
# separate for hit testing, ownership and occlusion behind the row.
def module(name):
    return single(5,name)


def stack(top,middle,shop):
    parts = [module(n) for n in (top,middle,shop)]
    parts = [p.crop(p.getbbox()) for p in parts]
    roof,floor,front = parts
    overlap = next(y for y in range(front.height)
                   if sum(front.getchannel('A').crop((0,y,112,y+1)).tobytes()) > 112*230)
    pic = Image.new('RGBA',(112,roof.height+floor.height+front.height-overlap))
    pic.alpha_composite(roof)
    pic.alpha_composite(floor,(0,roof.height))
    pic.alpha_composite(front,(0,pic.height-front.height))
    return pic


for x in range(560,1136,16):
    for y in range(1072,1440,16):
        u,v=624+x%32,y%32
        stamp(terrain.crop((u,v,u+16,v+16)),x,y)
curb(560,1440,576)
# Extend the roof membrane in whole tiles. The flashing runs the full
# width of the building, including across the two separately sold flats.
roof = module('Roof_1')
deck = Image.new('RGBA',(224,144))
for x,w,u in [(0,16,0),(208,16,96)]+[(i,16,32) for i in range(16,208,16)]:
    deck.paste(roof.crop((u,0,u+16,32)),(x,0))
    for y in range(32,112,16):
        deck.paste(roof.crop((u,32,u+16,48)),(x,y))
    deck.paste(roof.crop((u,64,u+16,96)),(x,112))
for n,x,y in [(6,94,12),(10,108,4),(7,180,58),(14,14,84),(13,126,84)]:
    deck.alpha_composite(module(f'Roof_Props_{n}'),(x,y))
for i,(name,door) in enumerate([('hank',632),('priya',768)]):
    flat = Image.new('RGBA',(112,256))
    flat.paste(deck.crop((112*i,0,112*(i+1),144)))
    flat.paste(module('Middle_Floor_1'),(0,144))
    flat.paste(module('Ground_Floor_Condo_'+str(2+i)),(0,208))
    frontage('home:'+name,flat,632+112*i,1376,door)
ice = stack('Roof_1','Middle_Floor_5','Ground_Floor_Ice_Cream_Shop_1')
ice.alpha_composite(module('Roof_Props_1'),(6,-2))
ice.alpha_composite(module('Roof_Props_6'),(78,45))
frontage('icecream',ice,856,1328)
frontage('bakeshop',stack('Roof_8','Middle_Floor_2','Ground_Floor_Bakery_1'),1016,1328)
put(3,'Green_Open_Full_Trash_Can',938,1224)
put(3,'Small_Trash_Pile_1',924,1234)
put(11,'Benched_Table_4',896,1360,2)
put(3,'Hydrant_1',578,1424)
put(3,'Street_Lamp_2',594,1436)
put(3,'Street_Lamp_2',1064,1436)
put(3,'Small_Closed_Trash_Can',930,1435)
put(3,'Small_Closed_Trash_Can',1066,1336)
put(10,'Bus_Stop_1',982,1434,4)
put(10,'Bus_Stop_Sign_1',1032,1434)
stamp(terrain.crop((224,0,336,48)),928,1436)
bay(704,1424)
bay(784,1424,'Car_Right_3')
put(3,'Parking_Meter_1',782,1423)
for x in (1120,568):
    put(3,'Tree_13',x,1344)
    if x==1120:
        put(3,'Flower_Bush_5',x,1392)
        put(3,'Flower_Bush_5',x,1424)
for x in (574,1108):
    put(3,'Billboard_5' if x<600 else 'Billboard_2',x,1534)

# A formal sculpture garden, with a long aisle through the arch, a
# gardeners' court and a side path between the two working fountains.
for y in range(1072,1424,16):
    for x in range(1232,1664,16):
        stamp(tiles.crop((16,816,32,832)),x,y)


# Pack the straight runs into one sprite each. The planting occupies
# only the 16-pixel strip at its roots, leaving two open side passages.
garden = Image.open(theme/'17_Garden_16x16.png').convert('RGBA')


def hedge(x,y,n,vertical=False):
    w,h = (16,16*n) if vertical else (16*n,16)
    wall = Image.new('RGBA',(w,h))
    cells = []
    for i in range(n):
        dx,dy = (0,i*16) if vertical else (i*16,0)
        u,v = (0,32) if vertical else (32,0)
        wall.paste(garden.crop((u,v,u+16,v+16)),(dx,dy))
        cells.append([(x+dx)//16,(y+dy)//16-1])
    name = ('column-' if vertical else 'hedge-') + str(n)
    props.append(dict(**frame(name,wall),x=x+w//2,y=y+h-16,blocks=cells))


for x,y,n in [(1248,1120,15),(1504,1136,8),(1376,1200,2),(1440,1200,2),
              (1488,1200,6),(1520,1248,6),(1488,1280,6),(1248,1280,5),
              (1408,1280,4),(1248,1392,5),(1408,1392,4)]:
    hedge(x,y,n)
for x,y,n in [(1248,1136,9),(1248,1296,6),(1360,1136,5),(1456,1136,4),
              (1456,1296,6),(1312,1296,2),(1408,1296,2),(1312,1360,2),(1408,1360,2),(1616,1152,6),
              (1616,1296,6)]:
    hedge(x,y,n,True)
for x in (1384,1448):
    put(17,'Bush_12',x,1142)
    put(17,'Bush_12',x,1162)
put(17,'Statue_Angel_1',1304,1200,3,2)
put(17,'Statue_Putto_5',1416,1168,1)
put(17,'Gate_3',1416,1200,2)
put(17,'Big_Wood_Cart_Full_4',1490,1176,1)
put(17,'Big_Wood_Cart_Full_1',1592,1300,2)
put(17,'Grass_Statue_1',1536,1230,2)
put(17,'Ground_Red_Shovel_Left',1386,1168)
put(17,'Yellow_Watering_Can_Full_Left',1394,1184)
for x in (1280,1440):
    put(17,'Pillar_3',x,1280,1)
for x in (1496,1576):
    put(17,'Pillar_3',x,1400,1)
for x in (1280,1432):
    put(17,'Statue_Putto_1' if x==1280 else 'Statue_Putto_2',x,1344,1)
    for dx in (-12,12):
        for y in (1308,1344):
            put(17,'Bush_12',x+dx,y)
for x in (1276,1332,1256,1456):
    put(17,'Blue_Vase_1_Four_Flowers',x,1208 if x in (1276,1332) else 1416)
put(17,'Grass_Arch_3',1360,1416)
# Solid fountain basins also show on the small static map. Animation
# replaces the matching still at the same depth during play.
for n,width,x,y in [(4,48,1544,1184),(5,64,1536,1344),(1,32,1304,1416),(1,32,1416,1416)]:
    pic = first(f'Garden_Fountain_{n}_16x16',width)
    pic = pic.crop(pic.getbbox())
    root = [[tx,y//16-1] for tx in range((x-width//2+8)//16,(x+width//2+8)//16)]
    props.append(dict(**frame(f'fountain-{n}',pic),x=x,y=y,blocks=root))
put(17,'Green_Watering_Can_Left_Full',1434,1416)
for y in (1104,1184,1312,1392):
    put(3,'Tree_5',1650,y)

# Raised gardens, porches and driveways along the residential street.
lots = [
    ('sam',240,'One_Story_House',48), ('rhea',448,'Villa_1',-24),
    ('tilly',656,'Tree_House_1',-24), ('hugo',1040,'Villa_2',-24),
    ('olive',1248,'Japanese_House',-32), ('ned',1488,'Terraced_House_2',-48),
]
for resident,x,style,offset in lots:
    if style.startswith(('Villa','Tree')):
        pic = single(7,style)
    else:
        pic = Image.open(theme / f'24_Additional_Houses_Singles_16x16/24_Additional_Houses_{style}_16x16.png').convert('RGBA')
    y=1824 if resident in ('rhea','hugo','ned') else 1856
    door = x+offset
    frontage('home:'+resident,pic,x,y,door)
    pave(door-16,y,door+16,1888)
    put(3,'Mailbox_1',door+36,y+12)
    put(17,'Bush_14',door+64 if offset < -32 else door-48,y+12)
    put(17,'Flowers_Bench_Horizontal',x+54,y-2)
    put(3,'Tree_1',x+64 if offset < -32 else x-64,y+10)
    for dx in (-64,64):
        put(17,'Bush_14',door+dx,1888,2)
    box(x-pic.width//2+10,y,pic.width-20,3,'#607c56')
pave(768,1552,944,1888)
for x in (784,928):
    for dy in range(0,288,48):
        put(17,'Bush_14',x,1584+dy,2)
    put(3,'Bench_1',x,1872,2)
put(17,'Grass_Arch_3',856,1880)
for x in (152,336,552,726,980,1140,1340,1544):
    put(17,'Bush_14',x,1614)
    put(3,'Flowers_1',x+24,1614)
for x in (380,552,736,960,1120,1376):
    put(3,'Tree_5',x,1836)
    put(3,'Tree_5',x,1794)
for x in (152,336,736,1176,1320,1528):
    put(3,'Flowers_2',x,1876)
    put(3,'Flowers_1',x-14,1886)
    put(3,'Flowers_3',x+16,1886)
for x in (536,944,1392):
    put(3,'Bench_1',x,1904,2)
put(11,'Benched_Table_4',854,1812,2)
for x in (160,288,414,656,976,1216,1296,1496,1624):
    put(3,'Tree_9',x,1040)
for x in (336,752,924,1120,1560):
    put(3,'Bench_1',x,1042 if 640 < x < 1072 else 1012)
for x in range(112,1600,32):
    if x < 768 or x > 944:
        put(3,'Tree_5',x,1590)
for x in range(24,1696,48):
    put(3,'Tree_1',x,2048)
for y in range(1072,2010,64):
    for x in (16,1680):
        put(3,'Tree_2',x,y)

# Two approach signs face walkers coming from the town square and
# the far side of the bridge. Keep the full crossing and ramp clear.
for title,x,y in [('SOUTHBANK',1332,899),('SHOPS',1340,1048),('SHOPS',524,1012)]:
    board = Image.new('RGBA',(8*len(title)+12,40))
    pen = ImageDraw.Draw(board)
    mid = board.width//2
    pen.rectangle((mid-2,16,mid+2,39),'#383246')
    pen.rectangle((mid-1,16,mid,38),'#b2acb1')
    marquee(board,title,0,'#365c55')
    if title=='SHOPS':
        direction = 1 if x < 600 else -1
        pen.polygon([(mid+10*direction,25),(mid+4*direction,21),(mid+4*direction,29)],'#f6bc50')
    else:
        pen.polygon([(mid+4,22),(mid+12,22),(mid+8,28)],'#f6bc50')
    props.append(dict(**frame(title,board),x=x,y=y,blocks=[]))

for p in props:
    if p['frame']=='district-Street_Lamp_2' and p['y'] != 894:
        area['lights'].append(dict(kind='lamp',x=p['x'],y=p['y']-46))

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
    assert y+row+2 <= min(4096,atlas.height), f'{name} sheet overflow'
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

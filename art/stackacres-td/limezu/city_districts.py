"""Compile the city on a blank 16 px grid after waterfront.mjs, before anims.py and overview.py.

python3 -I art/stackacres-td/limezu/city_districts.py <packs> <repo> <tile-map-generator>
The upstream export supplies sprites, room destinations and the pier planks.
Street geometry, lots, approaches, facades and entrances are placed here.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

import math
import random
import subprocess
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from autotile import Block, paint_padded

packs, repo, generator = map(Path, sys.argv[1:])
farm = packs/'mfarm/16x16'
rng = random.Random(302)
theme = packs / 'mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16'
out = repo / 'public/stackacres-td/areas/city'
source = json.loads((out / 'area.json').read_text())
if source['height'] != 64:
    raise SystemExit('Run on a fresh waterfront.mjs export.')
cols,rows = 124,116
W,H = cols*16,rows*16
ground = Image.new('RGBA',(W,H))
draw = ImageDraw.Draw(ground)
terrain = Image.open(theme/'2_City_Terrains_16x16.png').convert('RGBA')
tiles = Image.open(theme/'1_Terrains_and_Fences_16x16.png').convert('RGBA')
animated = theme.parent/'Animated_16x16/Animated_sheets_16x16'
pictures = {}
props = []
area = dict(name='city',width=W//16,height=H//16,tile=16,frames=1,indoor=False,
            spawn=dict(x=1848,y=776),props=props,npcs=[],zones=[],exits=[],arrivals={},
            lights=[],emitters=[],ambient=dict(meadow=[],canopies=[]))
sheet = Image.open(out/'props.png').convert('RGBA')
frames = json.loads((out/'props.json').read_text())['frames']


def box(x,y,w,h,colour):
    draw.rectangle((x,y,x+w-1,y+h-1),colour)


def stamp(pic,x,y):
    ground.alpha_composite(pic,(x,y))


def sprite(p):
    f = frames[p['frame']]['frame']
    return sheet.crop((f['x'],f['y'],f['x']+f['w'],f['y']+f['h']))


def building(tag):
    return next(p for p in source['props'] if p.get('tag')==tag)


def relocate(p,x,y):
    dx,dy = round((x-p['x'])/16),round((y-p['y'])/16)
    props.append(dict(p,x=x,y=y,blocks=[[i+dx,j+dy] for i,j in p['blocks']]))


def room(name,x,y):
    gate = next(e for e in source['exits'] if e['to']==name)
    area['exits'].append(dict(gate,x=x-16,y=y,w=32,h=12))
    area['arrivals'][name] = dict(x=x,y=y+24)


def single(section, name):
    path, = theme.glob(f'{section}_*Singles*/*_16x16_{name}.png')
    return Image.open(path).convert('RGBA')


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


def first(name,width):
    sheet = Image.open(animated / (name+'.png')).convert('RGBA')
    return sheet.crop((0,0,width,sheet.height))


def frontage(tag, pic, x, y, door=None):
    left, right = (x-pic.width//2+15)//16, (x+pic.width//2)//16
    blocks = [[i,j] for i in range(left,right) for j in range(y//16-3,y//16)]
    props.append(dict(**frame(tag.replace(':','-'),pic),x=x,y=y,blocks=blocks,tag=tag))
    if door is not None:
        area['zones'].append(dict(tag='door:'+tag.split(':')[1],x=door-8,y=y-16,w=16,h=16))
    # The mill's blades turn here. The nearby streetlamp supplies its own light.
    if tag != 'mill':
        for dx in (-pic.width//4,pic.width//4):
            area['lights'].append(dict(kind='window',x=x+dx,y=y-63))


def shop(tag,x,y,door=None):
    pic = sprite(building(tag))
    if tag in ('restaurant','generalstore','elevator'):
        title,colour = {'restaurant':('BISTRO','#933f40'),'generalstore':('SUPPLY','#356755'),
                        'elevator':('GRAIN','#54446b')}[tag]
        marquee(pic,title,46,colour)
    if tag in ('grocery','bakery'):
        pic.alpha_composite(single(3,'Structure_Roof_Prop_3'),(11,8))
        pic.alpha_composite(single(3,'Structure_Roof_Prop_6'),(42,8))
    frontage(tag,pic,x,y)
    if door is not None:
        room(tag,door,y)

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


# Lots are fixed. Small paths and planting adapt to them, so the same
# resident, doorway and sign stay together in every export.
def cottage(name):
    f = theme / f'24_Additional_Houses_Singles_16x16/24_Additional_Houses_{name}_16x16.png'
    return Image.open(f).convert('RGBA')


def farm_object(name):
    return Image.open(farm/'Single_Files_16x16/Props_and_Buildings_16x16'/name).convert('RGBA')


def move_group(start,dx,dy):
    for p in props[start:]:
        p['x'] += dx
        p['y'] += dy
        p['blocks'] = [[x+dx//16,y+dy//16] for x,y in p['blocks']]


# Clock green and the hotel terrace. The drive is kept out of the square.
hotel = single(12,'Hotel_1')
inn = Image.new('RGBA',(272,240))
inn.paste(hotel.crop((0,0,272,112)))
inn.paste(hotel.crop((0,240,272,368)),(0,112))
frontage('inn',inn,896,368)
area['arrivals']['lounge'] = dict(x=896,y=392)
put(12,'Luggage_Trolley_2',956,376)
for x in (738,1054):
    put(17,'Statue_Putto_1' if x<900 else 'Statue_Putto_2',x,344,1)
    for y in (248,296,392):
        put(3,'Tree_6',x,y)
for x in (802,990):
    put(3,'Street_Lamp_2',x,426)
    put(3,'Bench_1',x,456,2)
for x in (846,942):
    put(3,'Flower_Bush_5',x,377)
frontage('markethall',single(13,'Clock_Tower_2'),1112,560)
shop('chapel',1136,256)
shop('postoffice',1360,320,1360)
put(3,'Mailbox_1',1416,336)
for p in source['props']:
    if p['frame'] in ['c123_0','c124_0','c127_0','c130_0','c131_0','c132_0','c137_0']:
        relocate(p,p['x']+1048,p['y']-464)

# The six awnings form two sides of a cobbled, oval marketplace.
for tag,x,y in [('stall:5',752,560),('noticeboard',728,584),('well',803,595),
                ('stall:4',1000,617),('cross',896,624),('stall:6',752,633),
                ('stall:1',758,704),('stall:2',901,704),('stall:3',1000,704)]:
    relocate(building(tag),x,y)
for x in (758,1000):
    put(3,'Bench_1',x,768,2)
for x in (705,1056):
    if x==705:
        put(3,'Street_Lamp_2',x,734)
    put(3,'Flower_Bush_5',x,682)
for x in (848,944):
    put(3,'Flower_Bush_5',x,522)

# One bakery and one market. A different roof, sign or silhouette at
# every stop matters more than filling both sides of the road.
shop('restaurant',1248,592,1272)
for p in source['props']:
    if p['frame'] in ('rest_menu','rest_pot','rest_table'):
        relocate(p,p['x']+470,p['y']+10)
put(11,'Benched_Table_4',1224,642,2)
for tag,x,y in [('tailor',1408,640),('grocery',1568,640),('bakery',1728,656)]:
    shop(tag,x,y,x if tag=='grocery' else None)

area['arrivals']['bakery'] = dict(x=1760,y=680)
for x in (1332,1492,1652,1812):
    put(3,'Tree_13',x,658,1)
for p in source['props']:
    if p['frame'] in ('c98_0','c99_0','c100_0'):
        relocate(p,p['x']+1008,p['y']+240)
put(3,'Bench_1',1364,709,2)
put(3,'Hydrant_1',1550,698)
put(10,'Bus_Stop_1',1620,732,4)
put(10,'Bus_Stop_Sign_1',1672,734)
area['zones'].append(dict(tag='transit-slot',x=1568,y=676,w=112,h=60))

# The northern fork feeds the underground car park.
mall = single(9,'Mall_1')
mall.alpha_composite(single(9,'Mall_Signboard_1'),(160,92))
mall.alpha_composite(single(9,'Mall_Props_1'),(224,116))
mall.alpha_composite(first('Shopping_Center_Door_2_Left',64),(112,144))
mall.alpha_composite(first('Shopping_Center_Door_2',64),(208,144))
frontage('mall',mall,1696,304)
put(9,'Shopping_Carts_3',1603,366,3,2)
put(9,'Mall_Props_3',1739,308)
for x in (1714,1762):
    put(3,'Small_Closed_Trash_Can',x,308)
for x in (1540,1836):
    put(3,'Tree_13',x,296)
    for y in (336,368,400):
        put(3,'Flower_Bush_5',x,y)
put(3,'Underground_Parking_3',1896,400,6,4)
put(3,'Parking_Meter_1',1576,421)
for x in (1860,1892):
    put(3,'Green_Closed_Trash_Can',x,262)

# Brick flats built into the quay. The second entrance is a stoop with
# an arched portal, the first a service arcade with its own cash machine.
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
for i,(name,door) in enumerate([('hank',1176),('priya',1312)]):
    flat = Image.new('RGBA',(112,256))
    flat.paste(deck.crop((112*i,0,112*(i+1),144)))
    flat.paste(module('Middle_Floor_1'),(0,144))
    flat.paste(module('Ground_Floor_Condo_'+str(2+i)),(0,208))
    frontage('home:'+name,flat,1176+112*i,1136,door)
ice = stack('Roof_1','Middle_Floor_5','Ground_Floor_Ice_Cream_Shop_1')
ice.alpha_composite(module('Roof_Props_1'),(6,-2))
ice.alpha_composite(module('Roof_Props_6'),(78,45))
frontage('icecream',ice,1416,1088)
put(3,'Green_Open_Full_Trash_Can',1496,1016)
put(11,'Benched_Table_4',1436,1120,2)
put(3,'Street_Lamp_2',1104,1150)
put(3,'Small_Closed_Trash_Can',1350,1148)
shop('gym',1568,1024,1600)
frontage('policestation',single(15,'Police_Station_Small_1'),1744,1056)
put(15,'Police_Box_1',1660,1072,1)
put(15,'Police_Car_3',1830,1060,2,4)
put(3,'Hydrant_1',1780,1094)
shop('firestation',1744,1440)
for x in (1710,1779):
    put(3,'Cone_10',x,1464)
for p in source['props']:
    if 'revival' not in p:
        continue
    dx,dy = {'shelter':(1062,-464),'grocery':(1008,240),'gym':(408,672),
             'safety':(456,704) if p['x']<1350 else (203,1088)}[p['revival']['institution']]
    relocate(p,p['x']+dx,p['y']+dy)

shop('salebarn',992,1344,964)
shop('generalstore',1184,1392,1184)
shop('elevator',1344,1376,1344)
shop('mill',1456,1344)
for x in (942,1046):
    put(3,'Flower_Bush_5',x,1356)
put(3,'Bench_1',1264,1416,2)
put(3,'Mailbox_1',1132,1406)
put(3,'Street_Lamp_2',1416,1436)

# The west hill is built in terraces, the southern shore in individual
# gardens. Lots are staggered to preserve views from the trails.
lots = [
    ('iris', 11,39,single(4,'Condo_5_1'),0),
    ('felix',25,37,single(4,'Condo_9_Example'),-12),
    ('vince',10,55,single(4,'Condo_3_45'),-16),
    ('winnie',24,55,single(7,'Villa_4'),-24),
    ('mabel',14,75,cottage('Country_House'),16),
    ('gus',29,69,sprite(building('home:gus')),0),
    ('sam',13,96,cottage('One_Story_House'),48),
    ('tilly',28,91,single(7,'Tree_House_1'),-24),
    ('olive',37,109,cottage('Japanese_House'),-32),
    ('rhea',51,84,farm_object('Farmer_House_2_16x16.png'),30),
    ('hugo',68,107,single(4,'Condo_4_38'),-76),
    ('lena',83,109,cottage('Terraced_House_2'),-48),
    ('ned',98,106,single(4,'Condo_6_Example'),-56),
    ('manager',113,110,single(4,'Condo_7_Example_3'),0),
    ('tomas',92,19,single(4,'Condo_Example'),0),
]
for i,(name,tx,ty,pic,offset) in enumerate(lots):
    x,y = tx*16,ty*16
    door = x+offset
    if name=='felix':
        pic.alpha_composite(first('Condo_Door_4',32),(pic.width//2+offset-16,pic.height-38))
    if name=='tomas':
        # Give the fire escape a street entrance below the final landing.
        entrance = single(4,'Condo_7_Example_1').crop((4,80,44,128))
        pic.alpha_composite(entrance,((pic.width-entrance.width)//2,pic.height-48))
    if name=='hugo':
        for u,n in [(20,6),(52,3),(180,3),(204,6)]:
            pic.alpha_composite(single(3,f'Structure_Roof_Prop_{n}'),(u,20))
    frontage('home:'+name,pic,x,y,door)
    put(3,'Mailbox_1',door+29,y+12)
    put(17,'Flowers_Bench_Horizontal',x+(-34 if offset>=0 else 34),y+2)
    if i%2:
        put(3,'Street_Lamp_2',door-40,y+28)
    else:
        put(3,'Flower_Bush_5',door+45,y+36)
put(3,'Candies_Cart_2',240,702,2)
put(3,'Candies_Cart_3',296,710,2)
put(3,'Bench_1',444,648,2)
put(3,'Parking_Meter_1',1832,1100)

# Sunken walled garden on the upper bank.
garden_start = len(props)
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


move_group(garden_start,-1168,-1008)
# Shared plots at the bend and a grassy playground below the mill.
for x in (774,852,930):
    for y in (1110,1170):
        put(17,'Flowers_Bench_Horizontal',x,y,2)
put(17,'Big_Wood_Cart_Full_1',974,1172,1)
put(17,'Small_Bench_Horizontal',746,1182,2)
put(11,'Benched_Table_4',1460,1424,2)
put(3,'Bench_1',1488,1224,2)
put(3,'Bench_1',108,1276,2)
# The fishing locations stay fixed. Only the actual dock boards and
# moored boats are imported from the source art.
for p in source['props']:
    if p['frame'] in ('c168_0','c170_0','c166_0') and p['x']<960:
        relocate(p,p['x'],p['y'])
relocate(building('crane'),743,822)
roadside = next(e for e in source['exits'] if e['to']=='roadside')
area['exits'].append(dict(roadside,x=W-10,y=736,h=80))
area['arrivals']['roadside'] = area['spawn']

# Shape the river and the shoreline before surfacing the walking network.
# Masks use world tiles. Native 16px artwork keeps all edges crisp.
Y,X = np.mgrid[0:rows,0:cols]+0.5
def oval(x,y,rx,ry):
    return ((X-x)/rx)**2 + ((Y-y)/ry)**2 < 1


def stroke(points,radius):
    result = np.zeros((rows,cols),bool)
    for (x,y),(a,b) in zip(points,points[1:]):
        dx,dy = a-x,b-y
        t = np.clip(((X-x)*dx+(Y-y)*dy)/(dx*dx+dy*dy),0,1)
        result |= (X-x-t*dx)**2+(Y-y-t*dy)**2 <= radius**2
    return result


def cells(mask):
    return [[int(x),int(y)] for y,x in zip(*np.where(mask))]


river = stroke([(43,-2),(42,6),(36,11),(36,19),(39,24),(42,31),(40,38),
                (36,43),(36,48),(40,52),(48,57),(45,62),(38,66),(35,71),
                (35,77),(39,82),(46,88),(48,93),(49,99),(55,107),(54,118)],3.3)
river[8:12,31:46] = False
river[8:12,39:41] = True
river[11:14,36:41] = True
river |= oval(50,60,12,6) | oval(43,60,6,5) | oval(36,16,5,4.5)
river |= oval(53,115,10,10) | oval(66,117,14,6) | oval(24,119,27,6)
river |= (Y > 104+X*.37+np.sin(X*.6)) | oval(7,111,10,6)
# The first span crosses to the garden, the second to the western
# cottages and the others to the orchards. Landings extend beyond water.
bridges = [(33,45,26),(30,42,46),(29,41,74),(43,54,93)]
deck = np.zeros_like(river)
for left,right,y in bridges:
    deck[y-1:y+2,left:right] = True
deck[53:62,49:51] = True
pond = river & ~deck
area['blocked'] = area['ambient']['pond'] = cells(pond)
# The arterial fans out into the mall ramp, emergency drive and a
# turning circle. Residential paths take the shorter route on foot.
circle = (75.5,48.5)
roads = [
    [(124,48.5),(81,48.5)],
    [(118.5,25),(118.5,67),(118,69),(117,70.5),(115,72),(111,73),
     (103,73),(100,74),(97.5,76),(96,79),(96,86),(97,89),(99,91.5),(103,93),(111,93)],
    [(round(circle[0]+5.5*math.cos(a),3),round(circle[1]+5.5*math.sin(a),3))
     for a in np.linspace(0,math.tau,65)],
]
area['roads'] = roads

def generate_paths(links):
    blocked = {tuple(pt) for p in props for pt in p['blocks']} | set(map(tuple,area['blocked']))
    request = dict(width=cols,height=rows,blocked=sorted(blocked),links=links)
    return json.loads(subprocess.check_output(
        ['node',str(Path(__file__).with_name('city-paths.mjs')),str(generator)],
        input=json.dumps(request),text=True))


links = [
    (11,40,16,44),(24,38,21,43),(9,56,16,58),(22,56,20,58),
    (15,76,20,77),(29,70,26,74),(16,97,19,99),(26,92,23,95),
    (35,110,29,111),(53,85,56,86),(63,108,67,109),(80,110,78,109),
    (94,107,96,110),(113,111,106,109),(92,20,91,23),
    (73,72,71,73),(82,72,83,73),(85,21,90,23),(71,17,73,23),
    (56,24,56,29),(60,85,59,88),(74,88,74,90),(84,87,79,90),
]
routes = generate_paths(links)
trails = np.zeros_like(river)
for route in routes:
    trails |= stroke([(x+.5,y+.5) for x,y in route],1.1)
for route in [
    [(7,45),(16,44),(21,43),(28,46.5),(43,46.5),(49,44),(56,44)],
    [(17,43),(17,50),(20,58),(29,58),(31,51),(36,46.5),(43,46.5),(49,53.5),(50,56)],
    [(8,59),(16,58),(20,58),(23,62),(23,69),(26,74),(41,74),(47,76),(57,75),(62,71),(71,73),(85,73),(95,69),(107,70)],
    [(21,43),(20,38),(18,32),(13,28),(12,24)],
    [(13,28),(24,26),(30,27),(34,26.5),(46,26.5),(51,29),(56,29),(64,27),(73,23),(82,24),(90,23),(96,25),(104,25)],
    [(24,26),(27,21),(31,19)],
    [(55,29),(55,36),(56,42),(56,49),(50,53)],
    [(73,22),(74,31),(72,37),(67,41),(60,42)],
    [(90,23),(91,29),(94,33),(94,42)],
    [(65,43),(63,50),(65,56),(64,65),(60,70),(59,77),(58,83),(59,88)],
    [(26,74),(20,77),(13,78),(8,81)],
    [(20,77),(23,84),(23,95),(19,99),(12,100),(7,104)],
    [(23,95),(33,94),(39,93.5),(56,93.5),(59,88),(67,90),(79,90),(89,89),(100,85)],
    [(19,99),(25,105),(29,111),(36,111),(44,108),(44,99),(40,94)],
    [(59,89),(57,96),(61,102),(62,107),(68,108),(75,108),(78,109),(89,111),(100,109),(106,109),(116,112)],
    [(79,90),(76,95),(76,104),(75,108)],
    [(91,89),(90,96),(90,103),(89,111)],
    [(95,70),(93,77),(94,84),(91,89)],
    [(110,92),(115,94),(119,101),(118,110),(114,112)],
    [(62,52),(71,51),(81,52),(93,51),(94,59),(95,70)],
]:
    trails |= stroke(route,1.46)
for x,y,a,b in [(22,45,6,3),(50,53,6,2),(41,74,4,3),(51,74,8,3),
                (60,87,5,2),(13,78,5,2),(89,93,6,4),(73,24,7,4),(61,107,4,3)]:
    trails |= oval(x,y,a,b)

# The old town has cobbles, the new town has warm flagstones. Leave
# islands of lawn between unlike surfaces instead of tiling whole blocks.
cobble = oval(55,41,13,10) | oval(56,25,10,5) | oval(69,37,5,4)
cobble |= stroke([(62,42),(70,45),(74,48)],2.6)
cobble |= oval(17,41,9,3) | oval(17,56,11,3) | oval(79,87,12,4)
plaza = oval(81,39,7,4) | oval(105,20,13,7) | oval(86,20,6,3)
plaza |= stroke([(81,43),(88,43),(98,43),(110,43)],3.5)
plaza |= stroke([(72,70),(81,70),(92,68),(104,67),(114,68)],3.7)
plaza |= np.logical_or.reduce([stroke(r,3.8) for r in roads])
plaza |= oval(108,92,10,4)
formal = ((X>5)&(X<29)&(Y>6)&(Y<26)) | oval(13,25,4,3)
trails |= formal
trails &= ~river
grass = ~(river|cobble|plaza|trails)
field = Image.open(farm/'1_Terrains_16x16.png').convert('RGBA')
def patch(sheet,x,y):
    return sheet.crop((x,y,x+16,y+16))

base = patch(field,48,32)
ground.paste(base.resize((W,H),Image.NEAREST))
for x,y in cells(np.ones_like(grass)):
    stamp(patch(field,rng.choice([128,160]),rng.choice([128,192])) if rng.random()<.15 else base,x*16,y*16)
auto = farm/'Autotiles_16x16/Autotiles_Godot_16x16.png'
paint_padded(trails,Block(auto,0),ground)
for x,y in cells(cobble | plaza):
    surface = patch(tiles,432+x%2*16,144+y%2*16) if cobble[y,x] else patch(terrain,144+x%2*16,y%2*16)
    stamp(surface,x*16,y*16)
paint_padded(river,Block(auto,2),ground)
# The edge tiles include earth and reeds. Trace the actual blue pixels
# at native resolution so the shimmer follows the bank, clear of the deck.
fy,fx = np.where(pond)
x0,y0,x1,y1 = (int(v)*16 for v in (fx.min(),fy.min(),fx.max()+1,fy.max()+1))
r,g,b,_ = np.asarray(ground).astype(np.int16).transpose(2,0,1)
film = pond.repeat(16,0).repeat(16,1) & (b>r+50) & (b>g)
mask = Image.fromarray(film[y0:y1,x0:x1].astype(np.uint8)*255)
water = Image.new('RGBA',mask.size,(0,0,0,255))
water.paste((255,0,0,255),(0,0,mask.width,mask.height),mask)
water.save(out/'water.png')
area['water'] = dict(x=x0,y=y0,w=x1-x0,h=y1-y0,scale=1)

# Shallows hug the irregular bank. A low-resolution blur gives us a
# distance field which we quantize back into three pixel-art colours.
water_shape = Image.fromarray((river*255).astype(np.uint8)).resize((W//4,H//4),Image.BILINEAR)
depth = np.asarray(water_shape.filter(ImageFilter.BoxBlur(13))).astype(float)
v,u = np.indices(depth.shape)
depth += 5*np.sin(u*.44+np.sin(v*.63))+4*np.cos(v*1.4)
depth = depth.repeat(4,0).repeat(4,1)
for low,ink in [(160,'#3799b0'),(206,'#348eae'),(239,'#3486a9')]:
    coverage = (depth>low) & film & (r==60) & (g==163)
    ground.paste(ink,(0,0,W,H),Image.fromarray(coverage.astype(np.uint8)*255))
ripples = random.Random(44)
for x,y in cells(pond):
    if ripples.random()<.37:
        u = x*16+ripples.randrange(3,12)
        v = y*16+ripples.randrange(3,12)
        if film[v-2:v+3,u-3:u+5].all():
            box(u-3,v,ripples.randint(3,8),1,'#5db7c6')
            box(u+1,v+2,3,1,'#91d4d6')

# A salvaged boardwalk texture for the pier and the timber bridges.
boards = Image.open(out/'ground-0.png').crop((1568,1760,1632,1984)).resize((32,112),Image.NEAREST)
stamp(boards,784,848)
stamp(boards,784,880)
for left,right,y in bridges:
    x0,x1,cy = left*16,right*16,y*16+8
    for x in range(x0,x1,16):
        stamp(boards.crop((0,0,32,16)).transpose(Image.TRANSPOSE).resize((16,48),Image.NEAREST),x,cy-24)
    for sign in (-1,1):
        yy = cy+sign*21
        box(x0,yy,x1-x0,5,'#654039')
        box(x0,yy+1,x1-x0,2,'#cd8150')
        for x in range(x0+3,x1,18):
            box(x,yy-4,7,11,'#593d3d')
            box(x+1,yy-3,5,5,'#f3b560')

def road_surface():
    # Stroke all centre lines into a common mask before edging the union.
    # This also preserves the lanes across the roundabout and forks.
    asphalt_texture = Image.new('RGBA',(W,H))
    for j in range(0,H,16):
        for i in range(0,W,16):
            asphalt_texture.paste(patch(terrain,(7*i+j)%80,64+(i+3*j)%64),(i,j))
    for radius,ink in [(44,'#756d75'),(42,'#ddd1be'),(40,None)]:
        stencil = Image.new('L',(W,H))
        pen = ImageDraw.Draw(stencil)
        for line in roads:
            pts = [(round(x*16),round(y*16)) for x,y in line]
            pen.line(pts,255,2*radius,joint='curve')
            for x,y in pts:
                pen.ellipse((x-radius,y-radius,x+radius,y+radius),255)
        ground.paste(ink or asphalt_texture,(0,0,W,H),stencil)
    chalk = '#e4d6d3'
    for line in roads:
        length = 0
        for (x,y),(a,b) in zip(line,line[1:]):
            n = round(math.hypot(x-a,y-b)*16)
            for i in range(n):
                length += 1
                u,v = round((x+(a-x)*i/n)*16),round((y+(b-y)*i/n)*16)
                if length%32<14 and not (abs(u-1896)<72 and abs(v-776)<64):
                    box(u,v,2,2,chalk)
    for x in (1352,1744):
        for i in range(7):
            box(x-20+i*6,741,3,71,chalk)
    for y in (549,856):
        for i in range(7):
            box(1861,y+i*6,71,3,chalk)
    for x,y in [(1440,751),(1816,804),(1872,633),(1914,924),(1130,764)]:
        stamp(single(3,'Manhole_1'),x,y)
    for x,car in [(1398,None),(1480,None),(1784,'Car_Left_5')]:
        stamp(terrain.crop((144,128,224,160)),x,712)
        if car:
            put(10,car,x+40,741,3)
    stamp(terrain.crop((224,0,336,48)),1564,732)
    for x,y in [(1304,704),(1708,730),(1836,656),(1840,952),(1480,1320),(1860,1250)]:
        put(3,'Street_Lamp_2',x,y)
    for x,y in [(1720,732),(1380,732),(1846,844),(1846,545)]:
        put(3,'Traffic_Sign_18',x,y)
road_surface()
for border,ink in enumerate(('#724b4a','#e7b867','#913243','#ad4c4a')):
    box(876+border,368,40-border*2,52-border,ink)
for x in (885,896,907):
    draw.polygon([(x,405),(x+3,408),(x,411),(x-3,408)],'#f1b766')

# A planted island and a second band of stone along the river path.
def disc(cx,cy,r,fill):
    draw.ellipse((cx-r,cy-r,cx+r,cy+r),fill)

for r,colour in [(46,'#524552'),(44,'#dec6a2'),(40,'#6c7650'),(38,'#58954c')]:
    disc(1208,776,r,colour)
put(17,'Statue_Putto_2',1208,783,1)
for i in range(12):
    a = i*math.pi/6
    put(3,'Flowers_4' if i%2 else 'Flowers_1',round(1208+30*math.cos(a)),round(782+30*math.sin(a)))
# Stepped outcrops on the ridge and by the waterfall. The posts and
# cliff segments have collision at their bases, like the storefronts.
def ridge(tx,ty,n):
    pic = Image.new('RGBA',(16*n,52))
    for i in range(n):
        u = 128 if i==0 else 160 if i==n-1 else 144
        pic.paste(tiles.crop((u,699,u+16,751)),(16*i,0))
    props.append(dict(**frame('bluff-'+str(n),pic),x=tx*16+8*n,y=ty*16,
                      blocks=[[x,ty-1] for x in range(tx,tx+n)]))


for args in [(1,6,10),(10,5,13),(22,6,7),(29,8,5),(32,11,7),
             (41,11,5),(44,9,3),(49,7,18),(66,6,10),(75,7,12),
             (0,30,7),(28,31,6),(0,83,5)]:
    ridge(*args)
fall = first('Waterfall_16x16',48)
props.append(dict(**frame('falls',fall),x=640,y=189,blocks=[]))
# Distinguish the paths under the trees with split rails, flowers,
# pebbles and outcroppings. Nothing is planted over a doorway.
fences = Image.open(farm/'2_Fences_16x16.png').convert('RGBA')
for x,y,n in [(5,60,6),(23,60,6),(5,79,7),(9,101,6),(26,96,4),
              (30,112,4),(38,112,5),(67,111,7),(83,112,4),(91,112,7),
              (79,26,4),(97,28,6),(76,17,4),(45,20,3),(6,27,4),
              (44,69,6),(54,69,5),(67,91,4),(83,91,5),(49,80,3)]:
    for i in range(n):
        stamp(patch(fences,128+16*(0 if i==0 else 2 if i==n-1 else 1),16),16*(x+i),y*16-14)
# Short shadows set the houses into their plots.
for p in props:
    if not p.get('tag') or p['h']<128:
        continue
    left,base_y = p['x']-p['ax'],p['y']
    shadow = Image.new('RGBA',(p['w'],7))
    ImageDraw.Draw(shadow).polygon([(2,0),(p['w']-2,0),(p['w']-12,6),(9,6)],'#3224424c')
    stamp(shadow,left,base_y)

# Orchard paths and shade trees distinguish the housing pockets.
for i,(tx,ty) in enumerate([(5,64),(23,65),(8,80),(29,76),(34,89),(39,87),
                           (61,79),(69,80),(89,75),(4,95),(15,104),(23,102),
                           (46,102),(56,100),(65,9),(47,28),(76,27),(82,28),
                           (91,28),(98,28),(104,28),(116,14),(116,96)]):
    fruit = ('Apple','Peach','Orange','Lemon')[i%4]
    name = f'Fruit_Tree_{fruit}_Ripe_Big'
    pic = Image.open(farm/f'Single_Files_16x16/Fruit_Trees_16x16/{name}_16x16.png').convert('RGBA')
    props.append(dict(**frame(name,pic),x=tx*16,y=ty*16,blocks=[],passable=True))

# Verify the final ground graph too, including the island and ridges.
generate_paths([])
meadow = grass.copy()
for p in props:
    left,top = p['x']-p['ax'],p['y']-p['ay']
    meadow[max(0,top//16):min(rows,p['y']//16+1),
           max(0,left//16):min(cols,(left+p['w']+15)//16)] = False
# Wildflowers and rushes grow in drifts on the shore and on orchard
# verges. Keep large patches of plain grass between clusters.
wild = random.Random(87)
bank = np.asarray(Image.fromarray(river).filter(ImageFilter.MaxFilter(3)))
blooms = [single(3,f'Flowers_{n}') for n in range(1,6)]
tufts = [farm_object(f'Grass_Tufts_Flowers_{i}.png') for i in range(1,12)]
for x,y in cells(meadow):
    density = math.sin(x*.67+y*.33)+math.cos(y*.9-x*.28)
    if bank[y,x] or density>1.1:
        for i in range(wild.randint(1,4)):
            plant = wild.choice(blooms if wild.random()<.25 else tufts)
            stamp(plant,x*16+wild.randint(-6,6),y*16+wild.randint(-4,3))
    if rng.random()<.20:
        stamp(rng.choice(tufts),x*16,y*16)
    if rng.random()<.10:
        area['ambient']['meadow'].append([x,y])

# Low clusters leave windows on the water. The distant canopy at the
# perimeter is deliberately denser and spills beyond the screen edges.
woods = meadow.copy()
# Keep the bridge landings and the front doors visible from above.
for left,right,y in bridges:
    woods[y-2:y+6,left-2:right+2] = False
for p in props:
    if p.get('tag') or p['h']>64:
        x,y = p['x']//16,p['y']//16
        woods[y:y+6,max(0,x-4):x+5] = False
woods[27:34,58:66] = False
woods[46:54,48:68] = False
woods[106:114,106:118] = False
woods[26:29,26:34] = False
woods[68:75,41:68] = False
woods[91:98,84:96] = False
woods[72:78,88:99] = False
woods[25:30,48:65] = False
for x,y in cells(woods):
    margin = min(x,y,cols-1-x,rows-1-y)
    if not woods[y,x] or rng.random() > (.84 if margin<6 else .38):
        continue
    if margin>4 and not grass[y,max(0,x-1):x+2].all():
        continue
    kind = rng.choice(['Oak_Green','Pine_Green','Oak_Blue_Green','Birch_Green',
                       'Pine_Dark_Green','Oak_Green','Pine_Green','Birch_Brown'])
    size = rng.choice(['Medium','Big','Big','Huge'] if margin<5 else ['Medium','Small','Medium','Big'])
    key = f'Tree_{kind}_{size}'
    pic = Image.open(farm/f'Single_Files_16x16/Trees_16x16/{key}_16x16.png').convert('RGBA')
    pic = pic.crop(pic.getbbox())
    px,py = 16*x+8+rng.randint(-4,4),16*y+15
    # Irregular pockets of flowering trees mark the turns in the trail.
    if kind=='Birch_Brown':
        data = np.array(pic)
        leaves = data[:,:,0].astype(int)>data[:,:,1].astype(int)+18
        data[leaves,2] = np.minimum(255,data[leaves,2].astype(int)+70)
        pic = Image.fromarray(data)
    if margin>4 and not meadow[max(0,y-1):y+1,x].all():
        continue
    shadow = Image.new('RGBA',(46,12))
    ImageDraw.Draw(shadow).ellipse((0,0,45,11),'#18394766')
    stamp(shadow,px-23,py-8)
    props.append(dict(**frame(key,pic),x=px,y=py,blocks=[],passable=True))
    woods[max(0,y-1):y+3,max(0,x-1):x+2] = False

for x,y in cells(woods):
    if rng.random()<.045:
        name = rng.choice(['Rock_Small','Rock_Medium','Rock_Big'])
        pic = farm_object(name+'_16x16.png')
        stamp(pic,x*16,y*16-pic.height//2)

# Direction boards sit beside the decision points at bridges and forks.
for title,x,y,direction in [('MARKET',1102,698,-1),
                             ('MILL',1054,1116,1),('SHOPS',1482,840,1),
                             ('COUNTRY RD',1920,724,1),('GARDEN',414,415,-1)]:
    board = Image.new('RGBA',(8*len(title)+12,40))
    pen = ImageDraw.Draw(board)
    mid = board.width//2
    pen.rectangle((mid-2,16,mid+2,39),'#383246')
    pen.rectangle((mid-1,16,mid,38),'#b2acb1')
    marquee(board,title,0,'#365c55')
    pen.polygon([(mid+10*direction,25),(mid+4*direction,21),(mid+4*direction,29)],'#f6bc50')
    props.append(dict(**frame(title,board),x=x,y=y,blocks=[]))

for x,y in ((1270,468),(1760,530),(990,1546),(144,1340)):
    area['emitters'].append(dict(kind='smoke',x=x,y=y))
starts = dict(mabel=(763,734),cora=(911,722),priya=(1016,722),lena=(1010,639),
              gus=(856,600),sam=(828,571),iris=(1533,666),felix=(739,580),
              hank=(1006,632),tomas=(1736,718),ned=(800,418),olive=(984,422),
              hugo=(1100,582),winnie=(1250,295),tilly=(814,840))
area['npcs'] = [dict(name=n,x=x,y=y) for n,(x,y) in starts.items()]
for p in props:
    if p['frame']=='district-Street_Lamp_2':
        # On the bulb, which hangs left of the post. A big tree hides the lamp at 1240, so it gets no glow.
        if p['x']!=1240: area['lights'].append(dict(kind='lamp',x=p['x']-8,y=p['y']-40))

# Keep walkable scenery in decor. Solid props use the native props sheet
# and the city's cached alpha hit masks. Never duplicate a shared frame.
solid = {p['frame'] for p in props if p['blocks'] or p.get('tag')}
for p in props:
    if p['frame'] in pictures and p['frame'] in solid:
        p.pop('atlas',None)


def pack_sheet(name):
    # Repack only referenced frames. The waterfront export contains whole
    # buildings that have since been replaced, including their roof art.
    keys = {key for p in props if p.get('atlas','props:city') == f'{name}:city'
            for key in p['frames']}
    images = [(k,pictures[k] if k in pictures else sprite({'frame':k})) for k in sorted(keys)]
    atlas = Image.new('RGBA',(2048,4096))
    data = {'frames':{},'meta':{'image':name+'.png','size':{'w':atlas.width}}}
    x,y,row = 0,0,0
    for key,pic in sorted(images, key=lambda item:-item[1].height):
        w,h = pic.size
        if x+w > atlas.width:
            x,y,row = 0,y+row+2,0
        atlas.paste(pic,(x,y))
        data['frames'][key] = dict(frame=dict(x=x,y=y,w=w,h=h),rotated=False,trimmed=False,
                                   spriteSourceSize=dict(x=0,y=0,w=w,h=h),sourceSize=dict(w=w,h=h))
        x += w+2
        row = max(row,h)
    assert y+row+2 <= atlas.height, f'{name} sheet overflow'
    atlas = atlas.crop((0,0,atlas.width,y+row+2))
    data['meta']['size']['h'] = atlas.height
    atlas.save(out/f'{name}.png')
    (out/f'{name}.json').write_text(json.dumps(data,separators=(',',':')))


pack_sheet('props')
pack_sheet('decor')
ground.save(out/'ground-0.png')
(out/'area.json').write_text(json.dumps(area,separators=(',',':')))

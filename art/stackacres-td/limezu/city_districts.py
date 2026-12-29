"""Compile the city on a blank 16 px grid after waterfront.mjs, before anims.py and overview.py.

python3 -I art/stackacres-td/limezu/city_districts.py <packs> <repo>
The upstream export supplies sprites, room destinations and the fishing basin.
Street geometry, lots, approaches, facades and entrances are placed here.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw

packs, repo = map(Path, sys.argv[1:])
theme = packs / 'mext/Modern_Exteriors_16x16/ME_Theme_Sorter_16x16'
out = repo / 'public/stackacres-td/areas/city'
source = json.loads((out / 'area.json').read_text())
if source['height'] != 64:
    raise SystemExit('Run on a fresh waterfront.mjs export.')
W,H = 2496,2048
ground = Image.new('RGBA',(W,H))
draw = ImageDraw.Draw(ground)
terrain = Image.open(theme/'2_City_Terrains_16x16.png').convert('RGBA')
tiles = Image.open(theme/'1_Terrains_and_Fences_16x16.png').convert('RGBA')
animated = theme.parent/'Animated_16x16/Animated_sheets_16x16'
pictures = {}
props = []
area = dict(name='city',width=W//16,height=H//16,tile=16,frames=1,indoor=False,
            spawn=dict(x=2462,y=408),props=props,npcs=[],zones=[],exits=[],arrivals={},
            lights=[],emitters=[],ambient=dict(meadow=[],canopies=[]))
sheet = Image.open(out/'props.png').convert('RGBA')
frames = json.loads((out/'props.json').read_text())['frames']


def box(x,y,w,h,colour):
    draw.rectangle((x,y,x+w-1,y+h-1),colour)


def stamp(pic,x,y):
    ground.alpha_composite(pic,(x,y))


def fill(left,top,right,bottom,sheet,u,v,period=32):
    assert (right-left)%16 == 0 and (bottom-top)%16 == 0
    for y in range(top,bottom,16):
        for x in range(left,right,16):
            a,b = u+x%period,v+y%period
            stamp(sheet.crop((a,b,a+16,b+16)),x,y)


def pave(left,top,right,bottom):
    fill(left,top,right,bottom,terrain,144,0)


def granite(left,top,right,bottom):
    fill(left,top,right,bottom,terrain,624,0)


def brick(left,top,right,bottom):
    fill(left,top,right,bottom,tiles,432,144)


def lawn(left,top,right,bottom):
    fill(left,top,right,bottom,tiles,16,112,16)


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
    for dx in (-pic.width//4,pic.width//4):
        area['lights'].append(dict(kind='window',x=x+dx,y=y-63))


def bay(x,y,car=None):
    stamp(terrain.crop((144,128,224,160)),x,y)
    if car:
        put(10,car,x+40,y+29,3)



# Every street is specified by its centreline endpoints. Five tiles of
# continuous carriageway fit two lanes and the narrow painted median.
avenues = (408,824,1480,1976)
streets = (88,520,1192,1768,2408)
roads = area['roads'] = []
for y in avenues:
    roads.append([40 if y==1480 else 88,y,W if y in (408,1480) else 2408,y])
for x in streets:
    roads.append([x,408,x,1480 if x in (520,1192,1768) else 1976])
roads.append([2200,344,2200,408])  # garage throat
chalk = '#d4ccdb'


def roadway():
    # Form the union first. A curb is legal only on the outer boundary,
    # never across a perpendicular street, a turn or a bridge landing.
    lanes = set()
    for left,top,right,bottom in roads:
        lanes.update((x,y) for x in range(left-40,min(W,right+40),16)
                     for y in range(top-40,bottom+40,16))
    for x,y in sorted(lanes):
        u,v = (7*x+y)%80,64+(x+3*y)%64
        stamp(terrain.crop((u,v,u+16,v+16)),x,y)
    for x,y in sorted(lanes):
        for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
            if (x+16*dx,y+16*dy) in lanes or not 0<=x+16*dx<W:
                continue
            for d,ink in enumerate(('#413944','#716877','#b5abae')):
                box(x+(16+d if dx>0 else -1-d if dx else 0),
                    y+(16+d if dy>0 else -1-d if dy else 0),
                    1 if dx else 16,1 if dy else 16,ink)
    for left,top,right,bottom in roads:
        if top==bottom:
            for x in range(left+72,right-12,32):
                if all(abs(x+6-s)>92 for s in streets) and not (top==408 and abs(x-2200)<48):
                    box(x,top-1,13,2,chalk)
        else:
            for y in range(top+72,bottom-12,32):
                if all(abs(y+6-a)>86 for a in avenues):
                    box(left-1,y,2,13,chalk)
    for y in avenues:
        for x in streets:
            if y==1976 and x not in (88,2408):
                continue
            # Crossings continue the sidewalk past the corners. Keep a
            # clear centre for turning and stop the paint at the kerb.
            for sign in (-1,1):
                if (x+sign*64-8,y-8) in lanes:
                    for i in range(6):
                        box(x+sign*64-16+6*i,y-36,3,72,chalk)
                if (x-8,y+sign*64-8) in lanes:
                    for i in range(6):
                        box(x-36,y+sign*64-16+6*i,72,3,chalk)


# Start with virgin ground. The existing pier and its water mask are a
# single geographical feature with fixed fishing casts and moored boats.
lawn(0,0,W,H)
pave(16,32,2480,896)
pave(16,880,576,1456)
pave(1696,880,2480,1456)
pave(576,1024,1696,1456)
pave(16,1456,2480,1568)
pave(16,1568,144,2032)
pave(2352,1568,2480,2032)
pave(16,1888,2480,2032)
basin = Image.open(out/'ground-0.png').convert('RGBA').crop((1184,1728,3392,2048))
stamp(basin.resize((1104,160), Image.NEAREST),592,864)
area['water'] = source['water']
# Carry an avenue across the river with a pavement on both sides.
pave(1120,864,1264,1024)
pave(1360,864,1424,1024)
for x in (1120,1260,1360,1420,1695):
    box(x,898,4,110,'#514c60')
    box(x+1,898,2,110,'#c9c2bf')
    for y in range(896,1009,16):
        box(x-2,y,8,6,'#5d5662')
        box(x-1,y,6,3,'#e0d6c9')
pond = area['blocked'] = area['ambient']['pond'] = [
    [x,y] for x,y in source['blocked'] if not (70<=x<79 or 85<=x<89)]
mask = Image.open(out/'water.png').convert('RGBA')
for x,w in [(1120,144),(1360,64)]:
    mask.paste((0,0,0,0),((x-592)*2,0,(x+w-592)*2,mask.height))
mask.save(out/'water.png')
for p in source['props']:
    if 592<=p['x']<1056 and p['y']>=875 and not p.get('sway'):
        relocate(p,p['x'],p['y'])
relocate(building('crane'),656,873)
roadside = next(e for e in source['exits'] if e['to']=='roadside')
area['exits'].append(dict(roadside,x=W-10,y=368,h=80))
area['arrivals']['roadside'] = area['spawn']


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


# North promenade. The hotel has an entire forecourt, flanking gardens
# and a separate drop-off bay. No market stalls share its approach.
lawn(32,48,512,304)
brick(48,304,496,336)
brick(112,224,160,304)
brick(352,208,432,304)
shop('chapel',136,240)
shop('postoffice',392,256,392)
for p in source['props']:
    if p['frame'] in ['c123_0','c124_0','c127_0','c130_0','c131_0','c132_0','c137_0']:
        relocate(p,p['x']+48,p['y']-480)
for x in (56,192,320,472):
    put(3,'Tree_5',x,300)
    put(3,'Tree_5',x,180)
for x in (64,112,160,208,256,304,352,400,448):
    put(17,'Bush_14',x,80)
for x in (204,280,440):
    put(3,'Flowers_1',x,288)
    put(3,'Flowers_4',x+16,298)
put(3,'Mailbox_1',448,270)

brick(560,48,1008,336)
for left in (576,896):
    lawn(left,80,left+96,304)
    for y in (128,176,224,272):
        put(3,'Tree_6',left+18 if left==576 else left+78,y)
    for y in (140,268):
        put(3,'Flower_Bush_5',left+48,y)
    put(17,'Statue_Putto_1' if left==576 else 'Statue_Putto_2',left+48,212,1)
hotel = single(12,'Hotel_1')
# Keep every bay including the entrance. Omit two repeating guest floors.
inn = Image.new('RGBA',(272,240))
inn.paste(hotel.crop((0,0,272,112)))
inn.paste(hotel.crop((0,240,272,368)),(0,112))
frontage('inn',inn,784,272)
# A brass-edged runner leads from the drop-off to the lounge.
for inset,colour in enumerate(('#64505a','#daa966','#8d3947','#ac4c50')):
    box(764+inset,272,40-2*inset,52-inset,colour)
for x in (768,798):
    box(x,272,2,47,'#d9935f')
for x in (773,784,795):
    draw.polygon([(x,310),(x+3,313),(x,316),(x-3,313)],'#f1b766')
area['arrivals']['lounge'] = dict(x=784,y=296)
put(12,'Luggage_Trolley_2',844,280,1)
for x in (688,880):
    put(3,'Tree_13',x,300,1)
    put(3,'Street_Lamp_2',x+(-12 if x==688 else 12),343)
    put(3,'Bench_1',x+(-54 if x==688 else 54),353,2)
for x in (738,830):
    put(3,'Flower_Bush_5',x,282)
shop('restaurant',1112,240,1136)
for p in source['props']:
    if p['frame'] in ('rest_menu','rest_pot','rest_table'):
        relocate(p,p['x']+334,p['y']-342)
put(11,'Benched_Table_4',1064,313,2)
put(11,'Benched_Table_3',1160,313,2)
put(3,'Tree_13',1018,284,1)
put(3,'Tree_13',1224,284,1)

# Shops line the opposite side of the restaurant's crossing.
granite(1264,80,1824,336)
for tag,x in [('tailor',1352),('grocery',1528),('bakery',1704)]:
    shop(tag,x,256,x if tag=='grocery' else None)
    for i in (1,2):
        put(17,'Bush_14',x-48+32*i,108)
for x in (1272,1440,1616,1784):
    put(3,'Tree_13',x,271,1)
    put(3,'Flower_Bush_5',x,352)
put(3,'Bench_1',1376,348,2)
put(3,'Bench_1',1664,348,2)
put(3,'Hydrant_1',1310,352)
for p in source['props']:
    if p['frame'] in ('c98_0','c99_0','c100_0'):
        relocate(p,p['x']+1022,p['y']-160)

# Shopping centre and paired garage lanes by the Country Road gate.
mall = single(9,'Mall_1')
mall.alpha_composite(single(9,'Mall_Signboard_1'),(160,92))
mall.alpha_composite(single(9,'Mall_Props_1'),(224,116))
mall.alpha_composite(first('Shopping_Center_Door_2_Left',64),(112,144))
mall.alpha_composite(first('Shopping_Center_Door_2',64),(208,144))
frontage('mall',mall,2000,240)
put(9,'Shopping_Carts_3',1907,302,3,2)
put(9,'Mall_Props_3',2043,244,1)
for x in (2018,2066):
    put(3,'Small_Closed_Trash_Can',x,244)
for x in (1832,2144):
    put(3,'Tree_13',x,232,1)
    for y in (272,304,336):
        put(3,'Flower_Bush_5',x-24 if x==2144 else x,y)
put(3,'Underground_Parking_3',2200,336,6,4)
put(3,'Traffic_Sign_18',2008,358)
put(3,'Parking_Meter_1',1912,344)
for x in (2180,2212):
    put(3,'Green_Closed_Trash_Can',x,198)
lawn(2256,64,2448,288)
for x in (2280,2420):
    for y in (120,180,240,286):
        put(3,'Tree_5',x,y)
put(10,'Bus_Stop_1',2310,348,4)
put(10,'Bus_Stop_Sign_1',2356,352)
area['zones'].append(dict(tag='transit-slot',x=2256,y=288,w=112,h=80))

# The hall and the market face the same avenue from separate blocks.
brick(144,464,464,752)
shop('markethall',304,720)
for x in (160,448):
    put(3,'Tree_13',x,738,1)
    put(3,'Street_Lamp_2',x,768)
for x in (212,396):
    put(3,'Bench_1',x,772,2)
brick(608,480,1104,752)
for x in (592,1120):
    for y in (516,604,692):
        put(3,'Tree_13',x,y,1)
    for y in (556,648):
        put(3,'Flower_Bush_5',x,y)
for tag,x,y in [('stall:5',704,544),('noticeboard',656,560),('well',755,579),
                ('stall:4',1014,601),('cross',848,608),('stall:6',704,617),
                ('stall:1',710,688),('stall:2',853,688),('stall:3',1002,688)]:
    relocate(building(tag),x,y)
for x in (710,1002):
    put(3,'Bench_1',x,752,2)
for x in (648,1064):
    put(3,'Street_Lamp_2',x,750)
    put(3,'Small_Closed_Trash_Can',x,720)
for x in (800,896):
    put(3,'Flower_Bush_5',x,512)
    put(3,'Flower_Bush_5',x,744)
put(3,'Bench_1',848,502,2)
put(3,'Hydrant_1',636,768)

# Emergency vehicles have their own motor court beside the station.
granite(1264,464,1712,752)
frontage('policestation',single(15,'Police_Station_1'),1424,736)
for x in (1600,1648):
    stamp(terrain.crop((0,128,48,208)),x,640)
put(15,'Police_Car_3',1624,718,2,4)
put(15,'Police_Car_4',1672,718,2,4)
put(15,'Parking_Booth_1',1644,610,2)
put(3,'Traffic_Sign_19',1692,624)
put(15,'Police_Box_1',1280,764,1)
put(3,'Hydrant_1',1460,765)
for x in (1320,1360,1544,1664):
    put(3,'Flower_Bush_5',x,770)
shop('gym',1936,672,1968)
shop('firestation',2192,704)
for x in (1860,2034,2330):
    put(3,'Tree_13',x,700,1)
    put(3,'Tree_13',x,516,1)
    put(3,'Flower_Bush_5',x,768)
for x in (2158,2227):
    put(3,'Cone_10',x,728)
for x in (2096,2296):
    put(3,'Hydrant_1',x,752)

for p in source['props']:
    if 'revival' not in p:
        continue
    dx,dy = {'shelter':(62,-480),'grocery':(968,-144),'gym':(776,320),
             'safety':(136,384) if p['x']<1350 else (704,352)}[p['revival']['institution']]
    relocate(p,p['x']+dx,p['y']+dy)

# Group the sale barn with Supply and Grain. The community allotments
# occupy the west bank so the condos have a full open approach behind them.
shop('salebarn',1952,1040,1924)
for x in (1844,2056):
    put(3,'Tree_13',x,966,1)
    put(3,'Bench_1',x,1040,2)
for left,width in ((144,320),(2112,240)):
    lawn(left,896,left+width,1056)
    for x in range(left+16,left+width,32):
        put(17,'Bush_14',x,912)
    for y in (944,1008):
        put(3,'Tree_6',left+16,y)
        put(3,'Tree_6',left+width-16,y)
for x in (220,300,380):
    put(17,'Flowers_Bench_Horizontal',x,946,2)
    put(17,'Flowers_Bench_Horizontal',x,998,2)
put(17,'Big_Wood_Cart_Full_1',426,1040,1)
put(17,'Small_Bench_Horizontal',184,1022,2)
put(11,'Benched_Table_4',2224,1044,2)
for x in (1088,1304,1488,1616):
    put(3,'Tree_9',x,896,1)
for x in (1100,1292,1456,1552):
    put(3,'Street_Lamp_2',x,894)
for x in (1064,1280,1520,1664):
    put(3,'Bench_1',x,1036,2)
for x in (616,736,888,1008,1280,1504,1600):
    put(3,'Tree_9',x,1052)

# Warehouse fronts have a shared loading apron open to the south.
granite(1840,1088,2336,1408)
for tag,x in [('generalstore',1904),('millrow',2056),('elevator',2208),('mill',2312)]:
    shop(tag,x,1312,x if tag in ('generalstore','elevator') else None)
for x in (1848,1984,2136,2320):
    put(3,'Tree_13',x,1408,1)
    put(3,'Flower_Bush_5',x,1144)
for x in (1936,2096,2240):
    put(3,'Bench_1',x,1424,2)
put(3,'Parking_Meter_1',2040,1424)
put(3,'Small_Closed_Trash_Can',2160,1420)
# Herringbone court. Four apartment entrances face two short parallel
# walks, connected by a tree-lined passage along the candy stalls.
brick(144,1088,464,1424)
for x in range(144,448,32):
    put(3,'Tree_5',x,1114)
# A short border of wrought iron with openings toward the river and plaza.
rail = Image.new('RGBA',(16,32))
rail.paste(tiles.crop((368,960,384,976)))
rail.paste(tiles.crop((368,992,384,1008)),(0,16))
for x in range(144,448,16):
    if x<304 or x>368:
        stamp(rail,x,1096)
    if x>=368:
        stamp(rail,x,1248)
for name,x,y,n in [('iris',192,1200,1),('felix',320,1200,2),
                   ('vince',192,1392,3),('winnie',320,1392,3)]:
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
for x in (144,256,376):
    put(3,'Tree_8',x,1216,1)
put(3,'Bench_1',256,1344,2)
put(3,'Street_Lamp_2',450,1216)
put(3,'Street_Lamp_2',390,1420)
put(3,'Candies_Cart_2',392,1336,2)
put(3,'Candies_Cart_3',444,1336,2)
for x in range(160,368,32):
    if x not in (192,320):
        put(17,'Bush_14',x,1424,2)
for y in range(1104,1216,16):
    for x in range(368,464,16):
        stamp(tiles.crop((16,112,32,128)),x,y)
        if (x//16+y//16)%3==0:
            stamp(single(3,'Flowers_1'),x,y)
for x in (372,428):
    put(3,'Tree_7',x,1152)
put(3,'Green_Closed_Trash_Can',242,1128)
put(3,'Green_Closed_Trash_Can',268,1128)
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


granite(576,1072,1136,1440)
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
put(3,'Parking_Meter_1',782,1423)
for x in (1120,568):
    put(3,'Tree_13',x,1344)
for y in (1380,1410):
    put(3,'Flower_Bush_5',1116,y)
for x in (644,882):
    put(3,'Billboard_5' if x<700 else 'Billboard_2',x,1534)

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


# Garden homes. Lanes for the three mid-block walks line up with the
# avenues to the north. Vary the setbacks to keep the front gates clear.
lots = [
    ('mabel',216,1824,None,0), ('gus',392,1856,None,0),
    ('sam',688,1840,'One_Story_House',48), ('rhea',916,1824,'Villa_1',-24),
    ('tilly',1072,1856,'Tree_House_1',-24), ('manager',1304,1856,None,0),
    ('olive',1520,1840,'Japanese_House',-32), ('tomas',1720,1856,None,0),
    ('lena',1896,1824,None,0), ('hugo',2064,1856,'Villa_2',-24),
    ('ned',2256,1840,'Terraced_House_2',-48),
]
for left in (480,1168,1792):
    brick(left,1568,left+48,1888)
for resident,x,y,style,offset in lots:
    tag = 'home:'+resident
    if style is None:
        pic = sprite(building(tag))
    elif style.startswith(('Villa','Tree')):
        pic = single(7,style)
    else:
        pic = Image.open(theme / f'24_Additional_Houses_Singles_16x16/24_Additional_Houses_{style}_16x16.png').convert('RGBA')
    door = x+offset
    frontage(tag,pic,x,y,door)
    pave(door-16,y,door+16,1888)
    put(3,'Mailbox_1',door+32,y+14)
    put(17,'Flowers_Bench_Horizontal',x+48,y)
    put(3,'Tree_1' if x%3 else 'Tree_3',x-52,y+12)
    if resident in ('gus','tilly','hugo','tomas'):
        for i in range(5):
            put(3,'Flowers_4' if i%2 else 'Flowers_1',x-52+i*12,y-18+i%2*9)
    for dx in (-48,48):
        put(17,'Bush_14',door+dx,1888,2)
    for dx in (-28,24):
        put(3,'Flowers_1',door+dx,1876)
    box(x-pic.width//2+10,y,pic.width-20,3,'#607c56')
for x in range(160,2352,32):
    if all(abs(x-c)>52 for c in (504,1192,1816)):
        put(3,'Tree_5' if x%160 else 'Tree_4',x,1606+4*((x//32)%3))
for x in (504,1192,1816):
    put(17,'Grass_Arch_3',x,1890)
    for dx in (-44,44):
        put(3,'Tree_6',x+dx,1880)
for x in (292,824,1392,1976):
    put(3,'Bench_1',x,1922,2)

# The carriageway is the last ground pass. Sidewalks and plazas cannot
# inadvertently overwrite a lane at the end of a block.
roadway()
for x,y,car in [
    (256,368,'Car_Left_3'),(688,368,None),(792,368,'Car_Right_6'),
    (1496,368,'Car_Left_1'),(1918,368,None),(2024,368,'Car_Left_5'),
    (240,784,None),(320,784,'Car_Left_7'),(1904,784,'Car_Right_3'),
    (224,1440,'Car_Right_9'),(304,1440,None),(704,1440,None),
    (784,1440,'Car_Right_3'),(1440,1440,'Car_Left_3'),(1992,1440,None),
    (184,1936,None),(352,1936,'Car_Right_2'),(728,1936,'Car_Left_4'),
    (1304,1936,None),(1656,1936,'Car_Left_5'),(2024,1936,'Car_Right_8')
]:
    bay(x,y-24,car)
stamp(terrain.crop((224,0,336,48)),928,1436)
# Leave both ends of every zebra crossing free of poles and ads.
for x in (192,416,624,1088,1288,1672,1864,2304):
    put(3,'Street_Lamp_2',x,2032)
    if x!=624:
        put(3,'Street_Lamp_2',x,1552)
for x in (624,1088,1888,2304):
    put(3,'Street_Lamp_2',x,474)
for x,y in [(306,436),(635,382),(970,432),(1590,383),(1936,432),(2290,382),
            (63,634),(542,518),(1216,736),(1742,642),(2432,1110),
            (431,802),(679,848),(1304,808),(2194,850),(498,1232),(1166,1232),
            (344,1506),(739,1506),(1374,1458),(1872,1506),(2196,1460),
            (294,2002),(784,2002),(1220,1954),(1900,2002)]:
    stamp(single(3,'Manhole_1'),x-8,y-8)
for x,y in [(320,340),(576,340),(992,340),(1432,340),(2120,340),(178,763),
            (755,764),(1060,764),(1490,764),(2000,764),(1274,1420),(1912,1420)]:
    stamp(single(3,'Grate_1'),x,y)
for x in (216,392,712,1040,1432,1616,1976,2240):
    for y in (480,1552,2032):
        put(3,'Tree_13',x,y)
for x,y in [(430,364),(564,460),(1100,364),(1278,462),(1672,364),
            (568,766),(1240,768),(1812,768),(1816,1436),(2310,1436)]:
    put(3,'Traffic_Sign_18',x,y)

# Planted edges stop short of the road mouths.
for x in range(20,W,38):
    put(3,'Tree_5' if x%5 else 'Tree_4',x,32 if 640<x<928 else 42+3*(x%4))
    put(3,'Tree_2' if x%3 else 'Tree_3',x,2048)
for y in range(80,2024,56):
    if abs(y-1480)>75:
        put(3,'Tree_2',16,y)
    if all(abs(y-c)>80 for c in (408,1480)):
        put(3,'Tree_2',2480,y)

area['arrivals']['bakery'] = dict(x=1736,y=280)
area['arrivals']['bakeshop'] = dict(x=1048,y=1352)
for x,y in ((1134,116),(1736,130),(236,1636),(396,1712),(1900,1640)):
    area['emitters'].append(dict(kind='smoke',x=x,y=y))
# Initial NPC placement before routine interpolation, on the new lots.
starts = dict(mabel=(715,718),cora=(863,706),priya=(1018,704),lena=(1024,623),
              gus=(808,584),sam=(780,555),iris=(1493,282),felix=(691,564),
              hank=(1020,616),tomas=(1712,318),ned=(688,322),olive=(872,326),
              hugo=(304,742),winnie=(250,279),tilly=(682,868))
area['npcs'] = [dict(name=n,x=x,y=y) for n,(x,y) in starts.items()]
# Point toward Food Street from both banks and mark the town exit.
for title,x,y in [('SOUTHBANK',1332,899),('SHOPS',1340,1048),('SHOPS',670,1040),('MARKET',960,522),('COUNTRY RD',2410,355)]:
    board = Image.new('RGBA',(8*len(title)+12,40))
    pen = ImageDraw.Draw(board)
    mid = board.width//2
    pen.rectangle((mid-2,16,mid+2,39),'#383246')
    pen.rectangle((mid-1,16,mid,38),'#b2acb1')
    marquee(board,title,0,'#365c55')
    if title in ('SHOPS','COUNTRY RD'):
        direction = 1 if x < 720 or title=='COUNTRY RD' else -1
        pen.polygon([(mid+10*direction,25),(mid+4*direction,21),(mid+4*direction,29)],'#f6bc50')
    else:
        pen.polygon([(mid+4,22),(mid+12,22),(mid+8,28)],'#f6bc50')
    key = f'{title}-{direction}' if title=='SHOPS' else title
    props.append(dict(**frame(key,board),x=x,y=y,blocks=[]))

for p in props:
    if p['frame']=='district-Street_Lamp_2':
        area['lights'].append(dict(kind='lamp',x=p['x'],y=p['y']-46))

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

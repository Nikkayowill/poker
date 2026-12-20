import numpy as np
from PIL import Image
from px import *
def joy_base(S=50):
    # A wood-rimmed dark dish with a chevron pointing out each way. Dark in the middle so the knob
    # reads against any ground, and nothing like the cream-and-red of a poker chip.
    c=Canvas(S,S); yy,xx=np.mgrid[0:S,0:S]; r=np.hypot(xx+.5-S/2,yy+.5-S/2)
    rim=(r<=S/2-1.5)&(r>=S/2-5.5); c.put(rim,'dirt')
    c.put(rim&(yy<S/2-4)&(r>S/2-3.5),'goldhi'); c.put(rim&(yy>S/2+4)&(r<S/2-3.5),'dirt2')
    c.put(rim&(yy>S/2+4)&(r<S/2-4.5),'dirt3')
    dish=r<S/2-5.5; c.a[dish]=(58,21,17,150)
    n=4
    for dx,dy in ((0,-1),(0,1),(-1,0),(1,0)):
        cx=int(S/2+dx*(S/2-12)); cy=int(S/2+dy*(S/2-12))
        for k in range(n):                       # a triangle, apex pointing out
            for w in range(-k,k+1):
                back=n-1-k                       # how far behind the apex this row sits
                c.px(cx+dx*back+(w if dy else 0), cy+dy*back+(w if dx else 0),'trim')
    c.outline('ink',1,diag=False)
    return c
def joy_nub(S=22):
    # A round green knob, lit from the top left.
    c=Canvas(S,S); yy,xx=np.mgrid[0:S,0:S]; r=np.hypot(xx+.5-S/2,yy+.5-S/2)
    face=r<=S/2-1.5; c.put(face,'green')
    c.put(face&(r>S/2-4.5)&((xx+yy)>S),'green2'); c.put(face&(r>S/2-3)&((xx+yy)>S+2),'green3')
    c.put(face&(r>S/2-4.5)&((xx+yy)<S-4),'greenhi')
    c.put(face&(r<=4.5)&(r>2.5)&(xx<S/2)&(yy<S/2),'greenhi')
    c.outline('ink',1,diag=False); return c
# Everything else in the HUD is cut from the packs by mui.py. Only the joystick is still drawn here.
PARTS={
 'joy':(joy_base(50),0),
 'nub':(joy_nub(22),0),
}

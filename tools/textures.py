"""Procedural storm, wet pavement and ink textures (Pillow, numpy, scipy)."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import map_coordinates, gaussian_filter
rng=np.random.default_rng(2099)
N=1024
y,x=np.mgrid[:N,:N]/N
def noise(n,m=None):
    m=m or n
    return map_coordinates(rng.standard_normal((m,n)),[y*m,x*n],order=3,mode='grid-wrap')
def u(a):return np.uint8(np.clip(a,0,255))
def save(a,name):Image.fromarray(a).save('public/'+name+'.png',optimize=True)
fbm=sum(noise(2**i)*.63**(i-2) for i in range(2,10))
storm=sum(abs(noise(2**i,2**(i+1)))*.7**(i-2) for i in range(2,10))
stone=fbm*22+noise(124)*16+rng.normal(0,19,(N,N))
wave=sum(noise(2**i,2**(i+2))*.77**(i-4) for i in range(4,9))
a=np.stack([u(127+stone),u(128+wave*41),u(128+fbm*40)],axis=2)
Image.fromarray(a).save('public/road.webp',quality=93)
save(u(32+fbm*21+storm*36),'cloud')
spatter=noise(107)*.3+noise(256)*.6+noise(480)*.6+noise(26)*.32+noise(512,32)*.23+rng.standard_normal((N,N))*.42
ink=Image.fromarray(u(490-spatter*156))
dr=ImageDraw.Draw(ink)
for i in range(1450):
    r=rng.integers(30,200)
    a,b=rng.uniform([0,0],[N,N])
    l=rng.exponential(12)
    dr.line((a,b,a+l,b-l*.3),int(r),int(rng.choice([1,1,1,2,3])))
save(np.array(ink),'wear')

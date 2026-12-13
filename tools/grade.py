"""Colour-grade a 2400x1420 capture of the cover camera."""
from PIL import Image, ImageFilter
import numpy as np,sys
im=Image.open(sys.argv[1]).convert('RGB')
a=np.float32(im)/255
glow=Image.fromarray(np.uint8(np.maximum(a-.54,0)*255))
for size,weight in [(6,.36),(32,.46),(85,.28)]:
    a+=weight*np.float32(glow.filter(ImageFilter.GaussianBlur(size)))/255
a=np.maximum(a-[.042,.076,.088],0)**[1.38,1.47,1.39]*[1.1,.92,1.18]
a[:,:,0]+=.10*a[:,:,2]**2
a+=np.array([.009,.016,.031])
a+=np.random.default_rng(133).normal(0,.017,(a.shape[0],a.shape[1],1))
Image.fromarray(np.uint8(np.clip(a,0,1)*255)).save('public/chow-kit.webp',quality=90)

import sys, glob
from PIL import Image
files = sys.argv[2:]; out=sys.argv[1]
tiles=[]
for f in files:
    im=Image.open(f).convert("RGBA"); im.thumbnail((360,360))
    bg=Image.new("RGBA",(380,380),(150,40,120,255)); bg.alpha_composite(im,((380-im.width)//2,(380-im.height)//2)); tiles.append(bg)
cols=4; rows=(len(tiles)+cols-1)//cols
S=Image.new("RGBA",(cols*380,rows*380),(0,0,0,255))
for i,t in enumerate(tiles): S.paste(t,((i%cols)*380,(i//cols)*380))
S.convert("RGB").save(out)

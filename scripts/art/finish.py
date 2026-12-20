import json, numpy as np, cv2
from PIL import Image
erase = {"discopus":[(0,690,455,1220)], "goosegt":[(780,0,960,330)]}
# ground type: wheels/feet/hover etc and whether anchor is shadow (hover)
meta = {
 "shrimplift":{"motion":"wheels"}, "toastcat":{"motion":"feet"}, "hippo":{"motion":"hover"},
 "frogburger":{"motion":"hop"}, "bananaffe":{"motion":"shuffle"}, "goosegt":{"motion":"wheels"},
 "discopus":{"motion":"tentacles"}, "cow":{"motion":"feet"},
}
out={}
for k,m in meta.items():
    im=np.array(Image.open(f"cut/{k}_raw.png").convert("RGBA"))
    a=im[...,3].copy()
    for (x0,y0,x1,y1) in erase.get(k,[]): a[y0:y1,x0:x1]=0
    # keep main component + any big ones touching it
    n,lab,st,_=cv2.connectedComponentsWithStats((a>40).astype(np.uint8),8)
    if n>1:
        big=np.argmax(st[1:,cv2.CC_STAT_AREA])+1
        keep=np.zeros(n,bool); keep[big]=True
        for i in range(1,n):
            if st[i,cv2.CC_STAT_AREA]>0.04*st[big,cv2.CC_STAT_AREA]: keep[i]=True
        mask=keep[lab]
        mask=cv2.dilate(mask.astype(np.uint8),np.ones((5,5),np.uint8))>0
        a=np.where(mask,a,0)
    # tighten edge: erode 1px and decontaminate dark fringe
    a=cv2.erode(a,np.ones((3,3),np.uint8))
    rgb=im[...,:3].astype(np.float32)
    edge=(a>0)&(a<230)
    rgb[edge]=np.clip(rgb[edge]*1.12+8,0,255)
    im=np.dstack([rgb.astype(np.uint8),a])
    ys,xs=np.where(a>20)
    y0,y1,x0,x1=ys.min(),ys.max(),xs.min(),xs.max()
    pad=int(0.06*max(y1-y0,x1-x0))
    H,W=a.shape
    crop=im[max(0,y0-pad):min(H,y1+pad), max(0,x0-pad):min(W,x1+pad)]
    img=Image.fromarray(crop).resize((crop.shape[1]//2,crop.shape[0]//2),Image.LANCZOS)
    arr=np.array(img); aa=arr[...,3]
    # foot anchor: bottom-most rows, centroid of the lowest 6% of opaque pixels
    ys,xs=np.where(aa>60); yb=ys.max(); band=ys>yb-(ys.max()-ys.min())*0.06
    fx=float(xs[band].mean()); fy=float(yb)
    if m["motion"]=="hover": fy=float(yb)+arr.shape[0]*0.35   # shadow sits below the hoverer
    img.save(f"cut/{k}.png")
    out[k]={"w":img.width,"h":img.height,"anchor":[round(fx/img.width,3),round(fy/img.height,3)],**m}
    print(k,img.size,out[k]["anchor"])
json.dump(out,open("cut/sprites.json","w"),indent=1)

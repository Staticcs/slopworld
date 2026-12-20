import sys, numpy as np
from PIL import Image
from rembg import remove, new_session
sess = new_session(sys.argv[1] if len(sys.argv)>1 else "isnet-general-use")
banner = Image.open("src/banner.png").convert("RGB")
logo = Image.open("src/logo.png").convert("RGB")
boxes = {
 "shrimplift": (banner,(10,45,478,600)),
 "toastcat":   (banner,(425,220,752,598)),
 "hippo":      (banner,(608,122,888,328)),
 "frogburger": (banner,(1268,218,1578,592)),
 "bananaffe":  (banner,(1452,28,1758,412)),
 "goosegt":    (banner,(1538,292,2018,632)),
 "discopus":   (banner,(1748,22,2172,632)),
 "cow":        (logo,(522,36,704,142)),
}
for k,(src,b) in boxes.items():
    c = src.crop(b)
    up = c.resize((c.width*2,c.height*2), Image.LANCZOS)
    out = remove(up, session=sess, post_process_mask=True)
    out.save(f"cut/{k}_raw.png")
    print(k, out.size)

"""Bake textures for the 3D pufferfish planet (Slopworld). Deterministic. Outputs to the app's public/art/planet/."""
import numpy as np, cv2, math, os
from PIL import Image
rng = np.random.default_rng(11)
OUT = "/home/claude/slopworld/public/art/planet"
os.makedirs(OUT, exist_ok=True)

def fbm(h, w, base, octaves=5, gain=0.55, wrap=False):
    t = np.zeros((h, w), np.float32); a = 1.0; s = base; n = 0
    for _ in range(octaves):
        gh, gw = max(2, int(h / s)), max(2, int(w / s))
        r = rng.standard_normal((gh + 3, gw + 3)).astype(np.float32)
        if wrap: r[:, -3:] = r[:, :3]
        r = cv2.resize(r, (int((gw + 3) * w / gw), int((gh + 3) * h / gh)), interpolation=cv2.INTER_CUBIC)[:h, :w]
        t += a * r; n += a; a *= gain; s = max(2, s / 2)
    return t / n
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], np.float32) / 255
def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]

# 1) crown cap: the ground painting with a soft alpha edge, so the planet skin shows beyond the moss
g = cv2.cvtColor(cv2.imread("out/ground.png"), cv2.COLOR_BGR2RGB)
a = cv2.imread("out/crown_alpha.png", 0)
rgba = np.dstack([g, a])
cap = Image.fromarray(rgba).resize((3072, 2048), Image.LANCZOS)
cap.save(f"{OUT}/crown.webp", quality=88, method=6)

# 2) pufferfish skin: equirectangular, north pole = crown, south = cream belly
H, W = 1024, 2048
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
lat = (0.5 - yy / H) * math.pi          # +pi/2 north .. -pi/2 south
n1 = fbm(H, W, 220, 4, wrap=True); n2 = fbm(H, W, 40, 4, wrap=True); n3 = fbm(H, W, 6, 3, wrap=True)
skin = mix(hexc('#d94f14'), hexc('#f2852f'), smooth(-0.6, 0.8, n1 + 0.4 * n2))
belly = smooth(0.15, -0.55, lat + 0.15 * n1)  # cream toward the south
skin = mix(skin, hexc('#f1d9b5'), belly * 0.92)
# speckles and pores
spots = (rng.random((H, W)) < 0.004).astype(np.float32)
spots = cv2.GaussianBlur(cv2.dilate(spots, np.ones((3, 3))), (0, 0), 1.6) * 3
skin = mix(skin, hexc('#9a3410'), np.clip(spots, 0, 1) * (1 - belly) * 0.55)
pores = cv2.GaussianBlur((rng.random((H, W)) < 0.02).astype(np.float32), (0, 0), 0.8) * 2
skin = mix(skin, hexc('#c8a27a'), np.clip(pores, 0, 1) * belly * 0.35)
skin *= (1 + 0.08 * n3[..., None] + 0.05 * n2[..., None])
# wet sheen streaks
sheen = smooth(0.55, 1.0, fbm(H, W, 120, 3, wrap=True)) * 0.08
skin += sheen[..., None]
cv2.imwrite(f"{OUT}/skin.jpg", cv2.cvtColor((np.clip(skin, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
bump = np.clip(0.5 + 0.25 * n2 + 0.15 * n3 + 0.5 * np.clip(spots, 0, 1) * 0.3 + 0.3 * np.clip(pores, 0, 1) * belly, 0, 1)
cv2.imwrite(f"{OUT}/skin-bump.jpg", (bump * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])

# 3) eye: equirect for a sphere whose +Z looks out. three.js SphereGeometry: x=-cos(u)sin(v), y=cos(v), z=sin(u)sin(v)
H, W = 1024, 2048
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
u = xx / W * 2 * math.pi; v = yy / H * math.pi
dx, dy, dz = -np.cos(u) * np.sin(v), np.cos(v), np.sin(u) * np.sin(v)
ang = np.arccos(np.clip(dz, -1, 1))                    # angle from +Z
az = np.arctan2(dy, dx)
sclera = mix(hexc('#f3ece2'), hexc('#e8d8cc'), smooth(0.3, 1.4, ang))
veins_n = np.abs(fbm(H, W, 30, 4, wrap=True))
veins = smooth(0.02, 0.0, veins_n) * smooth(0.6, 1.3, ang)
sclera = mix(sclera, hexc('#c4463a'), veins * 0.55)
IR, PU = 0.62, 0.30
iris_t = np.clip(ang / IR, 0, 1)
fib = 0.5 + 0.5 * np.sin(az * 46 + 4 * fbm(H, W, 20, 2, wrap=True))
iris = mix(hexc('#3b2108'), hexc('#d68a1e'), smooth(0.25, 0.95, iris_t) * (0.75 + 0.25 * fib))
iris = mix(iris, hexc('#f0b23c'), smooth(0.45, 0.8, iris_t) * (1 - smooth(0.8, 1.0, iris_t)) * fib * 0.5)
iris = mix(iris, hexc('#1a0e05'), smooth(0.9, 1.0, iris_t))  # limbal ring
eye = mix(sclera, iris, 1 - smooth(IR - 0.015, IR + 0.015, ang))
eye = mix(eye, hexc('#050505'), 1 - smooth(PU - 0.01, PU + 0.01, ang))
cv2.imwrite(f"{OUT}/eye.jpg", cv2.cvtColor((np.clip(eye, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])

# 4) fin: translucent orange membrane with rays, alpha shaped like a fan
S = 512
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
cx, cy = 40, S / 2
r = np.hypot(xx - cx, yy - cy) / (S - 60); th = np.arctan2(yy - cy, xx - cx)
fan = (np.abs(th) < 1.1).astype(np.float32) * (r < 1.0 - 0.06 * np.cos(th * 9) ** 2)
fan = cv2.GaussianBlur(fan, (0, 0), 1.5)
rays = 0.5 + 0.5 * np.cos(th * 18)
col = mix(hexc('#f7b067'), hexc('#ffd9a8'), r.clip(0, 1))
col = mix(col, hexc('#e0701e'), rays ** 6 * 0.7)
alpha = fan * (0.55 + 0.35 * rays ** 6) * (1 - 0.3 * r.clip(0, 1))
Image.fromarray(np.dstack([(np.clip(col, 0, 1) * 255).astype(np.uint8), (np.clip(alpha, 0, 1) * 255).astype(np.uint8)])).save(f"{OUT}/fin.png")
print("baked", os.listdir(OUT))

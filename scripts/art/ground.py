"""Paint Slop City ground: the mossy crown of the pufferfish planet, overhead.
Outputs: out/ground.png (full), out/walk.json (walkable data). Deterministic (seed)."""
import json, math, numpy as np, cv2
rng = np.random.default_rng(7)
W, H = 3600, 2400
def noise(scale, seed_shift=0, aniso=None):
    gw, gh = max(2, int(W/scale)), max(2, int(H/scale))
    n = rng.standard_normal((gh+3, gw+3)).astype(np.float32)
    n = cv2.resize(n, (int((gw+3)*W/gw), int((gh+3)*H/gh)), interpolation=cv2.INTER_CUBIC)[:H, :W]
    return n
def fbm(base, octaves=5, gain=0.55):
    t = np.zeros((H, W), np.float32); a = 1.0; s = base; norm = 0
    for _ in range(octaves):
        t += a*noise(s); norm += a; a *= gain; s = max(2, s/2)
    return t/norm
def smooth(e0, e1, x):
    t = np.clip((x-e0)/(e1-e0), 0, 1); return t*t*(3-2*t)
def hexc(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)],np.float32)/255
def mix(a, b, t): return a*(1-t[...,None]) + b*t[...,None]

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# ---------- layout ----------
plaza = (1650, 1250, 360)
PATH_W = 230
paths = {
  "west":  [(1330,1240),(1000,1190),(620,1130),(250,1085),(0,1070)],
  "north": [(1660,900),(1610,640),(1660,360),(1720,0)],
  "east":  [(1990,1265),(2240,1278),(2420,1282),(2740,1280),(3080,1235),(3600,1180)],
  "south": [(1430,1530),(1180,1800),(980,2080),(860,2400)],
}
# river centreline (S-curve, right third), spring pond near top, spills off crown at bottom
river_pts = []
for t in np.linspace(0, 1, 240):
    y = 470 + t*1900
    x = 2570 + 190*math.sin(t*math.pi*2.1 + 0.4) + 120*t
    river_pts.append((x, y))
river_w = lambda t: 150 + 40*math.sin(t*9)  # width varies
bridge = {"x0": 2380, "x1": 2790, "y": 1281, "w": 210}

# ---------- crown (meadow) vs pufferfish skin ----------
cx, cy, rx, ry = 1760, 1130, 1900, 1180
d_ell = np.sqrt(((xx-cx)/rx)**2 + ((yy-cy)/ry)**2)
d_ell += 0.06*fbm(500, 4)
crown = 1 - smooth(0.93, 1.0, d_ell)                     # 1 = meadow
outside = np.clip((d_ell-0.97)/0.5, 0, 1)                # 0 at rim → 1 far out (towards limb)

# ---------- masks ----------
def poly_mask(pts, width, soft=18):
    m = np.zeros((H, W), np.uint8)
    cv2.polylines(m, [np.int32(pts)], False, 255, int(width), cv2.LINE_AA)
    return cv2.GaussianBlur(m, (0, 0), soft).astype(np.float32)/255
path_raw = np.zeros((H, W), np.float32)
for p in paths.values(): path_raw = np.maximum(path_raw, poly_mask(p, PATH_W))
pd = np.sqrt((xx-plaza[0])**2 + (yy-plaza[1])**2)
plaza_m = 1 - smooth(plaza[2]-6, plaza[2]+6, pd)
edge_n = fbm(60, 3)
path_m = smooth(0.42, 0.58, path_raw + 0.16*edge_n) * (1-plaza_m)
# river
riv = np.zeros((H, W), np.uint8)
for i in range(len(river_pts)-1):
    t = i/len(river_pts)
    cv2.line(riv, np.int32(river_pts[i]), np.int32(river_pts[i+1]), 255, int(river_w(t)), cv2.LINE_AA)
pcx, pcy = river_pts[0]
ang = np.linspace(0, 2*np.pi, 90, endpoint=False)
rad = 190 + 14*np.sin(ang*3+1.3) + 9*np.sin(ang*5+0.2) + 5*np.sin(ang*9)
pond = np.stack([pcx + rad*1.25*np.cos(ang), pcy - 70 + rad*0.78*np.sin(ang)], 1)
cv2.fillPoly(riv, [np.int32(pond)], 255, cv2.LINE_AA)   # spring pond
dv_r = np.sqrt(((np.array([p[0] for p in river_pts])-cx)/rx)**2 + ((np.array([p[1] for p in river_pts])-cy)/ry)**2)
exit_i = int(np.argmax(dv_r > 1.0)); exit_pt = river_pts[exit_i]
riv = (riv.astype(np.float32) * (1-smooth(0.99, 1.03, np.sqrt(((xx-cx)/rx)**2 + ((yy-cy)/ry)**2)))).astype(np.uint8)
riv = np.where(riv > 127, 255, 0).astype(np.uint8)
riv_dist = cv2.distanceTransform(255-riv, cv2.DIST_L2, 5)    # distance outside water
riv_in = cv2.distanceTransform(riv, cv2.DIST_L2, 5)          # depth inside water
inside = (riv_in > 0).astype(np.float32)
water = smooth(0.0, 3.0, riv_in) * inside
bank = (1-smooth(0, 46, riv_dist + 14*fbm(30,2))) * (1-water)
# bridge deck
bridge_m = np.zeros((H, W), np.float32)
bm = (xx > bridge["x0"]) & (xx < bridge["x1"]) & (np.abs(yy-bridge["y"]) < bridge["w"]/2)
bridge_m[bm] = 1
bridge_m = cv2.GaussianBlur(bridge_m, (0,0), 1.2)

# ---------- albedo ----------
n_lo = fbm(420, 4); n_mid = fbm(70, 4); n_hi = noise(3)
blades = cv2.filter2D(rng.standard_normal((H, W)).astype(np.float32), -1,
                      np.eye(7, dtype=np.float32)[::-1]/7)               # diagonal blade streaks
blades = cv2.GaussianBlur(blades, (0,0), 0.6)
g_dark, g_mid, g_lite, g_dry = hexc('#3f5a1c'), hexc('#6f9130'), hexc('#9cba48'), hexc('#a9a64a')
grass = mix(g_dark, g_mid, smooth(-0.6, 0.5, n_lo + 0.5*n_mid))
grass = mix(grass, g_lite, smooth(0.2, 1.1, n_mid + 0.35*n_lo) * 0.7)
grass = mix(grass, g_dry, smooth(0.55, 1.2, n_lo) * 0.45)
clump = fbm(9, 3)
grass *= (1 + 0.28*blades[..., None] + 0.07*n_hi[..., None] + 0.16*clump[...,None])
grass = mix(grass, grass*0.55, smooth(0.35, 0.9, -clump)*0.6)
# flowers + clover specks
for col, dens, sz in [('#f6c6dc', 0.00035, 2.2), ('#fff4dc', 0.0003, 1.8), ('#f3d34a', 0.0002, 1.8), ('#c58ad6',0.00012,2.0)]:
    f = (rng.random((H, W)) < dens*(0.4+smooth(-0.2,0.9,n_mid))).astype(np.float32)
    f = cv2.GaussianBlur(cv2.dilate(f, np.ones((2,2))), (0,0), sz*0.5)
    f = np.clip(f*6, 0, 1)
    grass = mix(grass, hexc(col), f*0.95)
# dirt path
dirt = mix(hexc('#7d6044'), hexc('#a8875f'), smooth(-0.7, 0.7, fbm(90, 4)))
grav = rng.random((H, W)).astype(np.float32)
pebble = cv2.GaussianBlur((grav > 0.985).astype(np.float32), (0,0), 0.9)*3
dirt = dirt*(1 + 0.12*n_hi[...,None]) + pebble[...,None]*np.array([0.25,0.22,0.18],np.float32)
dirt = mix(dirt, dirt*0.82, smooth(0.25, 0.6, path_raw)*0 + (1-smooth(0.5,0.85,path_raw+0.1*edge_n))*0.6)   # darker trampled edges
# plaza cobbles (voronoi) — warm lavender stone
px0, py0, R = plaza
seed = np.zeros((H, W), np.uint8)
step = 17
for gy in range(int(py0-R-60), int(py0+R+60), step):
    for gx in range(int(px0-R-60), int(px0+R+60), step):
        sx = gx + rng.uniform(-5, 5) + (step/2 if (gy//step)%2 else 0); sy = gy + rng.uniform(-5, 5)
        if 0 <= sx < W and 0 <= sy < H: seed[int(sy), int(sx)] = 1
y0b, y1b, x0b, x1b = int(py0-R-80), int(py0+R+80), int(px0-R-80), int(px0+R+80)
sub = 1-seed[y0b:y1b, x0b:x1b]
dist, lab = cv2.distanceTransformWithLabels(sub, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
nl = lab.max()+1
stone_tint = rng.uniform(-0.6, 0.6, (nl, 3)).astype(np.float32)
stone_val = rng.uniform(0.92, 1.04, nl).astype(np.float32)
base_stone = hexc('#b4a3ae')
stone = base_stone*stone_val[lab][..., None] + 0.035*stone_tint[lab]
# per-cell edge distance via label boundary
lb = lab.astype(np.float32)
edges = (np.abs(cv2.Sobel(lb, cv2.CV_32F, 1, 0, ksize=1)) + np.abs(cv2.Sobel(lb, cv2.CV_32F, 0, 1, ksize=1)) > 0).astype(np.uint8)
edist = cv2.distanceTransform(1-edges, cv2.DIST_L2, 3)
bevel = smooth(0.2, 3.2, edist)
# ring motif: inner ring of darker stones, centre disc in cream
pdl = pd[y0b:y1b, x0b:x1b]
ring = ((pdl > 150) & (pdl < 185)).astype(np.float32)
stone = mix(stone, hexc('#7f6f86')*stone_val[lab][...,None], ring)
stone = mix(stone, hexc('#e9dcc6')*stone_val[lab][...,None], (pdl < 150).astype(np.float32))
stone *= (1 + 0.07*n_hi[y0b:y1b, x0b:x1b, None])
mortar = hexc('#857781')
stone = mix(mortar*np.ones_like(stone), stone, bevel)
stone_full = np.zeros((H, W, 3), np.float32); stone_full[y0b:y1b, x0b:x1b] = stone
bevel_full = np.zeros((H, W), np.float32); bevel_full[y0b:y1b, x0b:x1b] = bevel
# strawberry-milk river
water_n = fbm(120, 3)
flow = cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0,0), 3)
flow = cv2.filter2D(flow, -1, np.ones((25,1),np.float32)/25)   # streaks along flow (mostly vertical)
milk = mix(hexc('#d9658f'), hexc('#f3a6c2'), smooth(-0.6, 0.8, water_n + 0.04*riv_in))
milk *= (1 + 0.10*flow[...,None])
depth = smooth(0, 70, riv_in)
milk = mix(milk*0.78, milk, depth)                       # bank shadow at the edges
ridge = 1-np.abs(cv2.filter2D(fbm(50, 3), -1, np.ones((31,3),np.float32)/93))
sheen = smooth(0.86, 0.99, ridge)*depth
milk = mix(milk, hexc('#ffe3ee'), sheen*0.55)
foam = (1-smooth(0, 12, riv_in)) * smooth(0.0, 0.8, fbm(14, 2)+0.3) * inside
milk = mix(milk, hexc('#fff0f4'), foam*0.85)
mud = mix(hexc('#3b281b'), hexc('#6b4c33'), smooth(0, 40, riv_dist))
mud = mix(mud, hexc('#9a5b6a'), (1-smooth(0, 9, riv_dist))*0.5)   # pink stain at waterline
# bridge planks: cream-painted timber
plank_i = ((xx - bridge["x0"]) // 34).astype(np.int32)
plank_v = 0.88 + 0.14*np.sin(plank_i*12.9898)**2
grain = cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0,0), 0.8)
grain = cv2.filter2D(grain, -1, np.ones((1,1),np.float32)); grain = cv2.filter2D(grain, -1, np.ones((15,1),np.float32)/15)
gap = (((xx - bridge["x0"]) % 34) < 3).astype(np.float32)
wood = hexc('#e6d2ad')*(plank_v*(1+0.22*grain))[...,None]
wood = mix(wood, hexc('#5c4a3a'), gap*0.9)
edge_rail = (np.abs(yy-bridge["y"]) > bridge["w"]/2-16).astype(np.float32)
wood = mix(wood, hexc('#c7b593')*(1+0.08*grain[...,None]), edge_rail)

# pufferfish skin: orange, speckled, cream toward the belly (south)
skin_n = fbm(160, 4)
skin = mix(hexc('#e2571a'), hexc('#f2852f'), smooth(-0.6, 0.8, skin_n))
skin = mix(skin, hexc('#efd2ad'), smooth(1400, 2500, yy + 300*skin_n)*0.85)
spots = cv2.GaussianBlur((rng.random((H, W)) < 0.0018).astype(np.float32), (0,0), 2.2)*14
skin = mix(skin, hexc('#a8380e'), np.clip(spots,0,1)*0.6)
skin *= (1 + 0.06*n_hi[...,None] + 0.05*n_mid[...,None])

# ---------- compose albedo ----------
alb = mix(skin, grass, crown)
moss_on_skin = smooth(0.1, 0.9, crown + 0.5*fbm(40, 3) - 0.2)
alb = mix(alb, grass*0.9, np.clip(moss_on_skin - crown, 0, 1))
alb = mix(alb, dirt, path_m*crown)
alb = mix(alb, stone_full, plaza_m)
alb = mix(alb, mud, bank*crown)
alb = mix(alb, milk, water*crown)
alb = mix(alb, wood, bridge_m)

# ---------- scenery props: shrubs, trees, boulders ----------
pads = [(640, 560, 300), (3080, 560, 280), (3080, 1880, 300)]   # reserved building lots (top-left, top-right, lower-right)
d_all = np.sqrt(((xx-cx)/rx)**2 + ((yy-cy)/ry)**2)
block = cv2.dilate((path_raw > 0.08).astype(np.uint8), np.ones((61,61),np.uint8)).astype(bool) | (pd < plaza[2]+80) | (riv_dist < 70)
canopy_h = np.zeros((H, W), np.float32); canopy_m = np.zeros((H, W), np.float32); rock_m = np.zeros((H, W), np.float32)
props = []
def free(x, y, r):
    xi, yi = int(x), int(y)
    if not (0 <= xi < W and 0 <= yi < H): return False
    if block[yi, xi] or d_all[yi, xi] > 0.95 or riv_dist[yi, xi] < r + 40: return False
    for (px_, py_, pr) in pads:
        if math.hypot(x-px_, y-py_) < pr + r*0.5: return False
    for (qx, qy, qr, _) in props:
        if math.hypot(x-qx, y-qy) < (qr + r)*0.75: return False
    return True
def blob(x, y, r, lobes, target, hscale):
    x0, x1, y0, y1 = int(max(0,x-r*1.6)), int(min(W,x+r*1.6)), int(max(0,y-r*1.6)), int(min(H,y+r*1.6))
    X, Y = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
    dome = np.zeros_like(X)
    for (lx, ly, lr) in lobes:
        dd = np.sqrt((X-lx)**2 + (Y-ly)**2)/lr
        dome = np.maximum(dome, np.sqrt(np.clip(1-dd*dd, 0, 1)))
    target[y0:y1, x0:x1] = np.maximum(target[y0:y1, x0:x1], dome*hscale)
tries = 0
while tries < 9000 and len(props) < 260:
    tries += 1
    x, y = rng.uniform(80, W-80), rng.uniform(80, H-80)
    dv = d_all[int(y), int(x)]
    near_river = riv_dist[int(y), int(x)] < 260
    if rng.random() > (0.15 + 1.4*max(0, dv-0.55) + (0.5 if near_river else 0)): continue
    kind = rng.choice(["shrub", "tree", "rock"], p=[0.62, 0.2, 0.18])
    r = {"shrub": rng.uniform(34, 62), "tree": rng.uniform(85, 135), "rock": rng.uniform(16, 34)}[kind]
    if not free(x, y, r): continue
    props.append((x, y, r, kind))
    n = 5 if kind != "rock" else 2
    lobes = [(x + rng.uniform(-0.45, 0.45)*r, y + rng.uniform(-0.45, 0.45)*r, r*rng.uniform(0.55, 0.8)) for _ in range(n)] + [(x, y, r*0.7)]
    if kind == "rock": blob(x, y, r, lobes, rock_m, 1.0)
    else: blob(x, y, r, lobes, canopy_m, 1.0 if kind == "tree" else 0.75)
leaf = noise(2.2)*0.6 + noise(6)*0.5
leaf_col = mix(hexc('#2b4a17'), hexc('#5f8a2a'), smooth(-0.8, 0.9, leaf + 1.2*n_mid))
leaf_col = mix(leaf_col, hexc('#8cae3e'), smooth(0.6, 1.3, leaf)*0.5)
canopy = smooth(0.02, 0.12, canopy_m)
rock = smooth(0.02, 0.15, rock_m)
rock_col = mix(hexc('#8f8790'), hexc('#bdb2b8'), smooth(-0.6, 0.6, noise(5)))
rock_col = mix(rock_col, hexc('#9aa24a'), smooth(0.5, 1.0, noise(8))*0.35)   # lichen
cast = np.zeros((H, W), np.float32)
M = np.float32([[1, 0, 0], [0, 1, 0]])
for (m, off) in ((canopy_m, 0.55), (rock_m, 0.35)):
    pass
cast = cv2.warpAffine(np.maximum(canopy_m*1.4, rock_m), np.float32([[1,0,46],[0,1,38]]), (W, H))
cast = cv2.GaussianBlur(np.clip(cast*2.5, 0, 1), (0,0), 10)
alb = mix(alb, leaf_col, canopy)
alb = mix(alb, rock_col, rock)
# ---------- height & lighting ----------
h = (0.9*n_mid + 0.9*blades*crown + 0.25*n_hi + 1.6*clump*crown)*(1-water)*(1-bridge_m)
h -= 2.5*path_m*crown + 1.0*pebble*path_m
h += 1.8*bevel_full*plaza_m
h -= (9*smooth(0, 30, riv_in)*crown + 4*bank)*(1-bridge_m)
h += 0.35*water*flow*(1-bridge_m)
h += 2.0*bridge_m + 0.8*grain*bridge_m
h += 70*canopy_m + 30*canopy_m*leaf + 40*rock_m
h -= 160*outside**2                                       # dome falls away beyond crown
h += 1.2*skin_n*(1-crown)
# spines on the skin: cones casting shadow to lower-right
spines = []
for _ in range(2600):
    x, y = rng.uniform(0, W), rng.uniform(0, H)
    dv = math.sqrt(((x-cx)/rx)**2 + ((y-cy)/ry)**2)
    if dv < 1.02 or dv > 1.5: continue
    spines.append((x, y, rng.uniform(8, 15)*(1.2-0.35*(dv-1)), dv))
sp_shadow = np.zeros((H, W), np.float32)
gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3)/8; gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3)/8
nx, ny, nz = -gx, -gy, np.ones_like(h)
nn = np.sqrt(nx*nx+ny*ny+nz*nz); nx/=nn; ny/=nn; nz/=nn
L = np.array([-0.55, -0.6, 0.58]); L /= np.linalg.norm(L)
lam = np.clip(nx*L[0] + ny*L[1] + nz*L[2], 0, 1)
ao = np.clip(1 - 0.06*(cv2.GaussianBlur(h, (0,0), 14) - h), 0.55, 1.15)
shade = (0.42 + 0.72*lam) * ao * (1 - 0.5*cast*(1-canopy)*(1-rock))
col = alb*shade[..., None]
# specular glints on milk
spec = np.clip(lam*water - 0.9, 0, 1)*8
col += spec[...,None]*np.array([1, 0.92, 0.95], np.float32)*0.5
# warm sun bias upper-left, cool rim lower-right (from logo lighting)
sun = np.exp(-(((xx+300)/2600)**2 + ((yy+300)/2000)**2))
col *= (1 + 0.12*sun[...,None]*np.array([1.0,0.6,0.25],np.float32))
# thorns: near-vertical spines project up-screen, leaning outward with distance from the crown
spines.sort(key=lambda t: t[1])
sh = np.zeros((H, W), np.float32)
for (x, y, r, dv) in spines:
    ox, oy = (x-cx)/rx, (y-cy)/ry; on = math.hypot(ox, oy); ox, oy = ox/on, oy/on
    lean = min(1.0, (dv-1.0)*2.2)
    dx, dy = 0.25*ox*lean + 0.0, -1.0 + 0.9*lean*max(0, oy) ; dn = math.hypot(dx, dy); dx, dy = dx/dn, dy/dn
    L = r*4.2
    px, py = -dy, dx
    b1 = (x+px*r, y+py*r); b2 = (x-px*r, y-py*r); tip = (x+dx*L, y+dy*L)
    sh_tip = (x + L*0.9, y + L*0.55)
    cv2.fillPoly(sh, [np.int32([b1, b2, sh_tip])], 1, cv2.LINE_AA)
sh = cv2.GaussianBlur(sh, (0,0), 3)
col *= (1 - 0.5*sh*(1-crown))[...,None]
over = (np.clip(col,0,1)*255).astype(np.uint8).copy()
for (x, y, r, dv) in spines:
    ox, oy = (x-cx)/rx, (y-cy)/ry; on = math.hypot(ox, oy); ox, oy = ox/on, oy/on
    lean = min(1.0, (dv-1.0)*2.2)
    dx, dy = 0.25*ox*lean, -1.0 + 0.9*lean*max(0, oy); dn = math.hypot(dx, dy); dx, dy = dx/dn, dy/dn
    L = r*4.2; px, py = -dy, dx; r = r*0.7
    b1 = (x+px*r, y+py*r); b2 = (x-px*r, y-py*r); bm_ = (x, y+r*0.35); tip = (x+dx*L, y+dy*L)
    fade = max(0.0, 1 - (dv-1.0)/0.55)
    lit  = np.array([238, 196, 140])*fade + np.array([5,7,15])*(1-fade)
    dark = np.array([168, 92, 40])*fade + np.array([5,7,15])*(1-fade)
    left, right = (b1, b2) if px < 0 else (b2, b1)
    cv2.fillPoly(over, [np.int32(np.round(np.array([left, bm_, tip])*4))], tuple(int(v) for v in lit), cv2.LINE_AA, shift=2)
    cv2.fillPoly(over, [np.int32(np.round(np.array([bm_, right, tip])*4))], tuple(int(v) for v in dark), cv2.LINE_AA, shift=2)
col = over.astype(np.float32)/255
# bridge: side beams, posts, and a shadow cast on the milk to the lower-right
bx0, bx1, by, bw = bridge["x0"], bridge["x1"], bridge["y"], bridge["w"]
shb = np.zeros((H, W), np.float32)
cv2.rectangle(shb, (bx0+22, int(by-bw/2+30)), (bx1+22, int(by+bw/2+34)), 1, -1)
shb = cv2.GaussianBlur(shb, (0,0), 9) * water * (1-bridge_m)
col *= (1 - 0.45*shb)[...,None]
o = (np.clip(col,0,1)*255).astype(np.uint8).copy()
for yb in (int(by-bw/2), int(by+bw/2)):
    cv2.rectangle(o, (bx0-6, yb-9), (bx1+6, yb+9), (196, 178, 146), -1, cv2.LINE_AA)
    cv2.line(o, (bx0-6, yb-9), (bx1+6, yb-9), (240, 228, 204), 2, cv2.LINE_AA)
    cv2.line(o, (bx0-6, yb+9), (bx1+6, yb+9), (110, 92, 72), 3, cv2.LINE_AA)
    for xp in np.linspace(bx0, bx1, 6):
        cv2.circle(o, (int(xp), yb), 13, (120, 100, 78), -1, cv2.LINE_AA)
        cv2.circle(o, (int(xp)-3, yb-3), 9, (226, 212, 186), -1, cv2.LINE_AA)
col = o.astype(np.float32)/255
# limb: fade skin into deep space, blue rim light near the limb
limb = smooth(0.18, 0.62, outside)
space = np.zeros_like(col); space[...] = hexc('#05070f')
stars = (rng.random((H, W)) > 0.99965).astype(np.float32)
stars = cv2.GaussianBlur(stars, (0,0), 0.7)*3*(rng.random((H,W))*0.7+0.3)
space += stars[...,None]*np.array([0.85,0.9,1],np.float32)
rim = np.exp(-((outside-0.42)/0.09)**2) * smooth(0.0, 1.0, (xx/W + yy/H)-0.6)
col = mix(col, space, limb)
col += rim[...,None]*np.array([0.18,0.45,1.0],np.float32)*0.45
ex, ey = exit_pt
fall = np.zeros((H, W), np.float32)
for k in range(46):
    x = ex + rng.uniform(-80, 80); ln = rng.uniform(140, 420)
    cv2.line(fall, (int(x), int(ey-20)), (int(x + (x-ex)*0.4), int(ey + ln)), rng.uniform(0.4, 1.0), int(rng.uniform(6, 16)), cv2.LINE_AA)
fall = cv2.GaussianBlur(fall, (0,0), 5)
fall *= np.clip(1 - (yy-ey)/460, 0, 1) * (yy > ey-60)
spill = np.clip(fall, 0, 1)
col = mix(col, hexc('#f6b0c8')*(0.75+0.35*flow[...,None]), spill*0.9)
mist = cv2.GaussianBlur(spill, (0,0), 30)
col += mist[...,None]*np.array([0.25,0.12,0.18],np.float32)
col = np.clip(col, 0, 1)
img = (col*255).astype(np.uint8)
cap_alpha = np.clip(np.maximum(crown, np.clip(moss_on_skin, 0, 1)*0.85), 0, 1)
cap_alpha = cv2.GaussianBlur(cap_alpha, (0,0), 6)
cv2.imwrite("out/crown_alpha.png", (cap_alpha*255).astype(np.uint8))
cv2.imwrite("out/ground.png", cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
# small preview
cv2.imwrite("/tmp/ground_small.jpg", cv2.cvtColor(cv2.resize(img, (1800, 1200), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
# walkable data
json.dump({"world": {"w": W, "h": H}, "plaza": {"x": plaza[0], "y": plaza[1], "r": plaza[2]},
           "pathWidth": PATH_W, "paths": paths, "bridge": bridge,
           "river": [(round(x), round(y)) for x, y in river_pts[::8]],
           "props": [[round(p[0]), round(p[1]), round(p[2]), p[3]] for p in props], "pads": pads, "waterfall": {"x": round(exit_pt[0]), "y": round(exit_pt[1])}, "crown": {"cx": cx, "cy": cy, "rx": rx, "ry": ry}}, open("out/walk.json", "w"), indent=1)
print("ok", img.shape)

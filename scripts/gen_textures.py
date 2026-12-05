"""Generate tileable PBR-ish textures for the Rushd 3D site.
Usage: python -I gen_textures.py <out_dir> <logo_png>
"""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
LOGO = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def smooth(t):
    return t * t * (3 - 2 * t)


def value_noise(size, cx, cy, seed):
    """Periodic value noise, size x size, cx/cy cells (tileable)."""
    r = np.random.default_rng(seed)
    g = r.random((cy, cx))
    ys = np.linspace(0, cy, size, endpoint=False)
    xs = np.linspace(0, cx, size, endpoint=False)
    y0 = np.floor(ys).astype(int); x0 = np.floor(xs).astype(int)
    fy = smooth(ys - y0)[:, None]; fx = smooth(xs - x0)[None, :]
    y1 = (y0 + 1) % cy; x1 = (x0 + 1) % cx
    a = g[y0][:, x0]; b = g[y0][:, x1]; c = g[y1][:, x0]; d = g[y1][:, x1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(size, cx, cy, octaves, seed, gain=0.5):
    out = np.zeros((size, size)); amp = 1.0; tot = 0
    for o in range(octaves):
        out += amp * value_noise(size, cx * 2 ** o, cy * 2 ** o, seed + o * 31)
        tot += amp; amp *= gain
    return out / tot


def to_img(arr):
    return Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8))


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def save(name, arr, q=88):
    img = to_img(arr)
    img.save(os.path.join(OUT, name), quality=q, optimize=True)
    print('wrote', name, img.size)


def blur(arr, r):
    if arr.ndim == 2:
        im = Image.fromarray((np.clip(arr, 0, 1) * 65535).astype(np.uint16).astype(np.float32), mode='F') if False else None
    # simple separable box blur with wrap (tileable)
    out = arr.copy()
    for axis in (0, 1):
        acc = np.zeros_like(out)
        for k in range(-r, r + 1):
            acc += np.roll(out, k, axis)
        out = acc / (2 * r + 1)
    return out


def hexc(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])

# ---------------------------------------------------------------- travertine
def travertine(size=1024, cols=2, rows=4, seed=1, base='#ddd0bb', dark='#bba98f', light='#efe6d6', name='travertine', joint_px=3, pore_density=2600, pore_dark=0.22):
    H = np.zeros((size, size)); C = np.zeros((size, size, 3))
    pw = size // cols; ph = size // rows
    r = np.random.default_rng(seed)
    # banding field: stretched noise, generated once larger and cut per panel
    for j in range(rows):
        for i in range(cols):
            off = r.integers(0, 10000)
            band = fbm(size, 2, 24, 5, off)  # strongly horizontal
            band2 = fbm(size, 4, 64, 3, off + 7)
            warp = fbm(size, 3, 6, 3, off + 3)
            v = band * 0.7 + band2 * 0.3
            v = np.roll(v, int(warp.mean() * 100), 0)
            sl = (slice(j * ph, (j + 1) * ph), slice(i * pw, (i + 1) * pw))
            vv = v[sl]
            tint = r.uniform(-0.035, 0.035)
            b = hexc(base) + tint; d = hexc(dark) + tint; l = hexc(light) + tint
            t = np.clip((vv - 0.35) * 2.2, 0, 1)[..., None]
            col = d * (1 - t) + b * t
            hl = np.clip((vv - 0.62) * 4, 0, 1)[..., None]
            col = col * (1 - hl * 0.6) + l * hl * 0.6
            C[sl] = col
            H[sl] = vv * 0.25
    # pores: elongated horizontal pits
    n_pores = int(size * size / pore_density)
    pore = np.zeros((size, size))
    px = r.integers(0, size, n_pores); py = r.integers(0, size, n_pores)
    pl = (r.pareto(2.6, n_pores) * 3 + 1.5).clip(2, 14).astype(int); pt = r.integers(1, 2, n_pores)
    img = Image.new('L', (size, size), 0); dr = ImageDraw.Draw(img)
    for x, y, l_, t_ in zip(px, py, pl, pt):
        dr.ellipse([x - l_, y - t_, x + l_, y + t_], fill=int(r.uniform(120, 255)))
    pore = np.asarray(img.filter(ImageFilter.GaussianBlur(0.8))) / 255.0
    C *= (1 - pore[..., None] * pore_dark)
    C += (hexc('#9a8264') - C) * pore[..., None] * 0.15
    H -= pore * 0.22
    # fine grain
    grain = fbm(size, 128, 128, 2, seed + 99)
    C *= (0.96 + grain[..., None] * 0.08)
    H += grain * 0.04
    # joints
    joint = np.zeros((size, size))
    for i in range(cols + 1):
        x = (i * pw) % size
        for k in range(-joint_px // 2, joint_px - joint_px // 2):
            joint[:, (x + k) % size] = 1
    for j in range(rows + 1):
        y = (j * ph) % size
        for k in range(-joint_px // 2, joint_px - joint_px // 2):
            joint[(y + k) % size, :] = 1
    jb = blur(joint, 1)
    C = C * (1 - jb[..., None] * 0.55) + hexc('#6f5c47') * jb[..., None] * 0.25
    H -= jb * 0.6
    rough = 0.62 + pore * 0.3 + grain * 0.06 + jb * 0.2
    save(f'{name}_color.jpg', C)
    save(f'{name}_normal.jpg', normal_from_height(H, 6.0), q=92)
    save(f'{name}_rough.jpg', np.repeat(np.clip(rough, 0, 1)[..., None], 3, -1), q=85)


# facade + interiors: honed cream travertine, no baked joints (the facade shader draws the panel joints)
travertine(seed=11, base='#e3dacb', dark='#c4b59c', light='#f4efe6', joint_px=0, pore_density=1400, pore_dark=0.3)
travertine(size=1024, cols=2, rows=2, seed=5, base='#e2d4bc', dark='#bba585', light='#f2e9d8', name='paving', joint_px=4)

# ---------------------------------------------------------------- oak
def oak(size=1024, planks=6, seed=3):
    r = np.random.default_rng(seed)
    C = np.zeros((size, size, 3)); H = np.zeros((size, size))
    pw = size // planks
    yy = np.arange(size)[:, None] / size
    for p in range(planks):
        off = r.integers(0, 9999)
        warp = fbm(size, 2, 4, 4, off) * 3.0
        fine = fbm(size, 4, 96, 3, off + 5)
        xs = np.arange(size)[None, :] / size
        freq = r.uniform(28, 46)
        rings = np.sin((xs * freq * 2.2 + warp * 0.22 + fine * 0.35) * math.pi * 2) * 0.5 + 0.5
        rings = rings ** 4
        streak = fbm(size, 48, 2, 3, off + 9)
        g = rings * 0.35 + streak * 0.45 + fine * 0.2
        tint = r.uniform(-0.05, 0.05)
        base = hexc('#a77b52') + tint; darkc = hexc('#6e4a2c') + tint; lightc = hexc('#c79b6c') + tint
        t = g[..., None]
        col = lightc * (1 - t) + darkc * t * 0.9 + base * 0.1
        sl = slice(p * pw, (p + 1) * pw)
        C[:, sl] = col[:, sl]
        H[:, sl] = (1 - g[:, sl]) * 0.3
        # plank end joints
        ey = r.integers(0, size)
        C[max(0, ey - 1):ey + 1, sl] *= 0.55
        H[max(0, ey - 1):ey + 1, sl] -= 0.4
    for p in range(planks + 1):
        x = (p * pw) % size
        C[:, max(0, x - 1):x + 1] *= 0.45
        H[:, max(0, x - 1):x + 1] -= 0.5
    # grain runs vertically in texture space (v = length)
    pores = (fbm(size, 256, 8, 2, seed + 50) > 0.7).astype(float)
    C *= (1 - pores[..., None] * 0.12)
    save('oak_color.jpg', C)
    save('oak_normal.jpg', normal_from_height(H, 3.0), q=92)


oak()

# ---------------------------------------------------------------- sand
def sand(size=1024, seed=11):
    big = fbm(size, 4, 4, 5, seed)
    rip = fbm(size, 6, 40, 3, seed + 3)
    ripples = np.sin((np.arange(size)[:, None] / size * 70 + big * 8) * math.pi * 2) * 0.5 + 0.5
    v = big * 0.6 + rip * 0.2 + ripples * 0.2
    c1 = hexc('#cfa97c'); c2 = hexc('#e6c89f'); c3 = hexc('#b88c5f')
    C = c3 * (1 - v[..., None]) + c2 * v[..., None]
    C = C * 0.7 + c1 * 0.3
    r = np.random.default_rng(seed)
    img = Image.new('L', (size, size), 0); dr = ImageDraw.Draw(img)
    for _ in range(9000):
        x, y = r.integers(0, size, 2); s = r.uniform(0.5, 2.2)
        dr.ellipse([x - s, y - s, x + s, y + s], fill=int(r.uniform(80, 255)))
    peb = np.asarray(img) / 255.0
    C = C * (1 - peb[..., None] * 0.35) + hexc('#8a6a4a') * peb[..., None] * 0.2
    grain = fbm(size, 256, 256, 1, seed + 9)
    C *= (0.93 + grain[..., None] * 0.14)
    save('sand_color.jpg', C)
    save('sand_normal.jpg', normal_from_height(v * 0.5 + peb * 0.4 + grain * 0.1, 3.0), q=90)


sand()

# ---------------------------------------------------------------- concrete
def concrete(size=1024, seed=21):
    v = fbm(size, 6, 6, 6, seed)
    spots = fbm(size, 64, 64, 2, seed + 4)
    C = hexc('#9d968c') * (0.82 + v[..., None] * 0.3) * (0.95 + spots[..., None] * 0.1)
    # formwork panel lines
    for x in (0, size // 2):
        C[:, x:x + 2] *= 0.8
    C[0:2, :] *= 0.8
    r = np.random.default_rng(seed)
    for _ in range(4):
        x, y = r.integers(40, size - 40, 2)
        yy, xx = np.ogrid[:size, :size]
        m = ((xx - x) ** 2 + (yy - y) ** 2) < 36
        C[m] *= 0.6
    save('concrete_color.jpg', C)
    save('concrete_normal.jpg', normal_from_height(v * 0.3 + spots * 0.2, 2.0), q=88)


concrete()

# ---------------------------------------------------------------- linen / fabric
def fabric(size=512, seed=31, col='#e9e3d8', name='linen'):
    x = np.arange(size)
    weave = (np.sin(x[None, :] * math.pi * 2 / 4) * np.sin(x[:, None] * math.pi * 2 / 4)) * 0.5 + 0.5
    slub = fbm(size, 8, 64, 3, seed)
    v = weave * 0.4 + slub * 0.6
    C = hexc(col) * (0.9 + v[..., None] * 0.14)
    save(f'{name}_color.jpg', C)
    save(f'{name}_normal.jpg', normal_from_height(v, 1.5), q=88)


fabric()

# ---------------------------------------------------------------- water ripple normal
def water(size=512, seed=41):
    h = fbm(size, 4, 4, 5, seed) * 0.7 + fbm(size, 16, 12, 3, seed + 2) * 0.3
    save('water_normal.jpg', normal_from_height(h, 10.0), q=90)


water()

# ---------------------------------------------------------------- asphalt
def asphalt(size=512, seed=51):
    v = fbm(size, 64, 64, 3, seed)
    C = hexc('#3d3a37') * (0.8 + v[..., None] * 0.4)
    save('asphalt_color.jpg', C)


asphalt()

# ---------------------------------------------------------------- city facade (day color + night emissive)
def city(size=512, seed=61):
    r = np.random.default_rng(seed)
    C = np.zeros((size, size, 3)); E = np.zeros((size, size, 3))
    cols, rows = 8, 16
    cw, ch = size // cols, size // rows
    base = hexc('#cdbda3')
    C[:] = base
    C *= (0.9 + fbm(size, 8, 8, 3, seed)[..., None] * 0.2)
    for j in range(rows):
        for i in range(cols):
            x0 = i * cw + 4; x1 = (i + 1) * cw - 4; y0 = j * ch + 4; y1 = (j + 1) * ch - 6
            C[y0:y1, x0:x1] = hexc('#3e4650') * r.uniform(0.7, 1.2)
            if r.random() < 0.42:
                warm = r.random() < 0.8
                c = hexc('#ffb35c') if warm else hexc('#dfe8ff')
                c = c * r.uniform(0.35, 1.0)
                E[y0:y1, x0:x1] = c
                # blind / gradient
                g = np.linspace(1.0, 0.65, y1 - y0)[:, None, None]
                E[y0:y1, x0:x1] *= g
    save('city_color.jpg', C)
    save('city_emissive.jpg', E)


city()

# ---------------------------------------------------------------- foliage cards (RGBA png)
def frond(w=1024, h=256, seed=71):
    S = 2
    img = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0)); dr = ImageDraw.Draw(img)
    r = np.random.default_rng(seed)
    cy = h * S / 2
    # rachis from left (base) to right (tip)
    dr.line([(0, cy), (w * S, cy)], fill=(120, 110, 60, 255), width=5 * S)
    n = 120
    for k in range(n):
        t = 0.04 + 0.95 * k / n
        x = t * w * S
        L = (h * S * 0.48) * math.sin(math.pi * min(1, t * 1.05)) ** 0.7 * (1 - 0.2 * t)
        for side in (-1, 1):
            ang = math.radians(r.uniform(28, 42))
            x2 = x + math.cos(ang) * L * 0.9
            y2 = cy + side * math.sin(ang) * L * 1.6
            g = r.uniform(0.75, 1.1)
            c0 = (int(70 * g), int(92 * g), int(38 * g), 255)
            c1 = (int(150 * g), int(150 * g), int(70 * g), 255)
            steps = 6
            for s in range(steps):
                a = s / steps; b = (s + 1) / steps
                col = tuple(int(c0[i] * (1 - a) + c1[i] * a) for i in range(4))
                wdt = max(1, int((11 * S) * (1 - a * 0.8)))
                dr.line([(x + (x2 - x) * a, cy + (y2 - cy) * a), (x + (x2 - x) * b, cy + (y2 - cy) * b)], fill=col, width=wdt)
    img = img.resize((w, h), Image.LANCZOS)
    img.save(os.path.join(OUT, 'frond.png'), optimize=True)
    print('wrote frond.png')


frond()


def leaves(size=512, seed=81, palette=((62, 84, 46), (98, 118, 66), (140, 150, 96)), name='leaves', n=900, lw=(5, 11), lh=(2, 4)):
    S = 2
    img = Image.new('RGBA', (size * S, size * S), (0, 0, 0, 0))
    r = np.random.default_rng(seed)
    cx = cy = size * S / 2
    for _ in range(n):
        ang = r.uniform(0, math.pi * 2); rad = (r.random() ** 0.6) * size * S * 0.46
        x = cx + math.cos(ang) * rad; y = cy + math.sin(ang) * rad * 0.9
        L = r.uniform(*lw) * S * 2; T = r.uniform(*lh) * S * 2
        leaf = Image.new('RGBA', (int(L * 2 + 4), int(L * 2 + 4)), (0, 0, 0, 0))
        ld = ImageDraw.Draw(leaf)
        shade = 0.6 + 0.4 * (1 - y / (size * S)) + r.uniform(-0.1, 0.1)
        base = palette[r.integers(0, len(palette))]
        col = tuple(int(min(255, c * shade)) for c in base) + (255,)
        ld.ellipse([L + 2 - L, L + 2 - T, L + 2 + L, L + 2 + T], fill=col)
        leaf = leaf.rotate(r.uniform(0, 360), resample=Image.BICUBIC)
        img.alpha_composite(leaf, (int(x - L - 2), int(y - L - 2)))
    img = img.resize((size, size), Image.LANCZOS)
    img.save(os.path.join(OUT, f'{name}.png'), optimize=True)
    print('wrote', name)


leaves()
leaves(seed=82, palette=((120, 128, 104), (150, 156, 130), (96, 108, 84)), name='olive_leaves', n=1100, lw=(6, 12), lh=(1.5, 2.6))


def grass(size=512, seed=91):
    S = 2
    img = Image.new('RGBA', (size * S, size * S), (0, 0, 0, 0)); dr = ImageDraw.Draw(img)
    r = np.random.default_rng(seed)
    for _ in range(260):
        x0 = size * S / 2 + r.normal(0, size * S * 0.12)
        h = r.uniform(0.45, 0.95) * size * S
        bend = r.normal(0, size * S * 0.18)
        g = r.uniform(0.7, 1.15)
        col0 = (int(118 * g), int(110 * g), int(62 * g), 255)
        col1 = (int(196 * g), int(176 * g), int(118 * g), 255)
        steps = 10
        for s in range(steps):
            a = s / steps; b = (s + 1) / steps
            p0 = (x0 + bend * a * a, size * S - h * a); p1 = (x0 + bend * b * b, size * S - h * b)
            col = tuple(int(col0[i] * (1 - a) + col1[i] * a) for i in range(4))
            dr.line([p0, p1], fill=col, width=max(1, int(5 * S * (1 - a))))
    img = img.resize((size, size), Image.LANCZOS)
    img.save(os.path.join(OUT, 'grass.png'), optimize=True)
    print('wrote grass')


grass()

# ---------------------------------------------------------------- palm trunk
def trunk(w=256, h=1024, seed=101):
    r = np.random.default_rng(seed)
    v = fbm(w if w == h else 1024, 8, 32, 4, seed)[:h, :w]
    C = hexc('#8a7458') * (0.75 + v[..., None] * 0.45)
    img = to_img(C).convert('RGB'); dr = ImageDraw.Draw(img)
    rows = 28
    for j in range(rows):
        y = j * h / rows
        for i in range(4):
            x = i * w / 4 + (j % 2) * w / 8
            dr.polygon([(x, y), (x + w / 8, y + h / rows * 0.7), (x + w / 4, y)], outline=(70, 56, 40))
            dr.line([(x, y + 1), (x + w / 4, y + 1)], fill=(64, 52, 38), width=3)
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    img.save(os.path.join(OUT, 'trunk_color.jpg'), quality=88)
    print('wrote trunk')


trunk()

# ---------------------------------------------------------------- logo variants
logo = Image.open(LOGO).convert('RGBA')
a = np.asarray(logo)[..., 3]
white = np.zeros((logo.size[1], logo.size[0], 4), np.uint8)
white[..., :3] = 255; white[..., 3] = a
Image.fromarray(white).resize((1024, 402), Image.LANCZOS).save(os.path.join(OUT, 'logo_white.png'), optimize=True)
# mark only (left glyph) for the monolith
mark = Image.fromarray(white).crop((0, 0, 620, 754)).resize((310, 377), Image.LANCZOS)
mark.save(os.path.join(OUT, 'logo_mark_white.png'), optimize=True)
print('logos done')

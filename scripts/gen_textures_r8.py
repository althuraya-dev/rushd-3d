"""Round 8: higher-resolution, less regular travertine / paving / oak (2048 desktop, 1024 mobile '_m').
Usage: python -I gen_textures_r8.py <out_dir>
Bedding with domain warp, intermittent veins, pores clustered in the darker beds and elongated
along them, large-scale staining and iron tint; oak with per-plank tone, cathedral grain and pores.
"""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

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



def save_both(name, arr, q=86):
    """full size + a half-size '_m' variant for phones"""
    img = to_img(arr)
    img.save(os.path.join(OUT, name), quality=q, optimize=True)
    base, ext = os.path.splitext(name)
    img.resize((img.size[0] // 2, img.size[1] // 2), Image.LANCZOS).save(os.path.join(OUT, base + '_m' + ext), quality=q, optimize=True)
    print('wrote', name, img.size)


def save_half(name, arr, q=86):
    img = to_img(arr)
    img = img.resize((img.size[0] // 2, img.size[1] // 2), Image.LANCZOS)
    img.save(os.path.join(OUT, name), quality=q, optimize=True)
    print('wrote', name, img.size)


def warp_rows(field, warp, amp):
    size = field.shape[0]
    rows = (np.arange(size)[:, None] + (warp * amp).astype(int)) % size
    cols = np.broadcast_to(np.arange(size)[None, :], field.shape)
    return field[rows, cols]


def travertine2(size=2048, seed=11, base='#e3dacb', dark='#c2b29a', light='#f4efe6', name='travertine', cols=1, rows=1, joint_px=0, pores=1.0, rough_base=0.6):
    r = np.random.default_rng(seed)
    band = fbm(size, 2, 14, 6, seed)
    band2 = fbm(size, 3, 60, 4, seed + 7)
    stri = fbm(size, 2, 220, 3, seed + 13)
    warp = fbm(size, 3, 3, 4, seed + 3) - 0.5
    warp2 = fbm(size, 8, 6, 3, seed + 5) - 0.5
    v = band * 0.5 + band2 * 0.3 + stri * 0.2
    v = warp_rows(v, warp + warp2 * 0.35, size * 0.06)
    v = (v - v.min()) / (v.max() - v.min())
    b = hexc(base); d = hexc(dark); l = hexc(light)
    t = smooth(np.clip((v - 0.3) * 1.6, 0, 1))[..., None]
    C = d * (1 - t) + b * t
    hl = smooth(np.clip((v - 0.66) * 3.2, 0, 1))[..., None]
    C = C * (1 - hl * 0.55) + l * hl * 0.55
    # intermittent hairline veins along the bedding
    vein_f = np.abs(np.sin(v * math.pi * 22))
    gate = np.clip((fbm(size, 6, 3, 3, seed + 21) - 0.5) * 4, 0, 1)
    vein = np.exp(-(vein_f / 0.05) ** 2) * gate
    C *= (1 - vein[..., None] * 0.09)
    # staining: very low frequency tone shifts + a little iron in places
    stain = fbm(size, 2, 2, 4, seed + 31)
    C *= (0.965 + stain[..., None] * 0.07)
    iron = np.clip((fbm(size, 3, 5, 4, seed + 41) - 0.68) * 3.0, 0, 1)
    C += (hexc('#c79f74') - C) * iron[..., None] * 0.16
    H = v * 0.22
    # pores: clustered in the darker beds, elongated along the bedding
    n_try = int(size * size / 700 * pores)
    px = r.integers(0, size, n_try); py = r.integers(0, size, n_try)
    w_ = (1 - v[py, px]) ** 2.2
    keep = r.random(n_try) < w_ * 1.3
    px, py = px[keep], py[keep]
    n = len(px)
    pl = (r.pareto(1.8, n) * 5.0 + 3.0).clip(3, 46) * (size / 2048)
    pt = (r.uniform(0.6, 1.6, n) * (size / 2048)).clip(0.5, 2.2)
    img = Image.new('L', (size, size), 0); dr = ImageDraw.Draw(img)
    for x, y, l_, t_ in zip(px, py, pl, pt):
        a = r.uniform(140, 255)
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                if 0 <= x + ox + l_ and x + ox - l_ < size and 0 <= y + oy + t_ and y + oy - t_ < size:
                    dr.ellipse([x + ox - l_, y + oy - t_, x + ox + l_, y + oy + t_], fill=int(a))
    pore = np.asarray(img.filter(ImageFilter.GaussianBlur(0.7 * size / 2048))) / 255.0
    # fine striation keeps the stone crisp at close range
    C *= (0.975 + stri[..., None] * 0.05)
    C *= (1 - pore[..., None] * 0.24)
    C += (hexc('#9c8466') - C) * pore[..., None] * 0.18
    H -= pore * 0.3
    # fine grain (honed surface)
    grain = fbm(size, 256, 256, 2, seed + 99)
    C *= (0.97 + grain[..., None] * 0.06)
    H += grain * 0.03
    jb = np.zeros((size, size))
    if joint_px:
        pw = size // cols; ph = size // rows
        joint = np.zeros((size, size))
        for i in range(cols + 1):
            x = (i * pw) % size
            joint[:, [(x + k) % size for k in range(-joint_px // 2, joint_px - joint_px // 2)]] = 1
        for j in range(rows + 1):
            y = (j * ph) % size
            joint[[(y + k) % size for k in range(-joint_px // 2, joint_px - joint_px // 2)], :] = 1
        jb = blur(joint, 1)
        # per-slab tone
        for j in range(rows):
            for i in range(cols):
                C[j * ph:(j + 1) * ph, i * pw:(i + 1) * pw] *= 1 + r.uniform(-0.035, 0.035)
        C = C * (1 - jb[..., None] * 0.5) + hexc('#6f5c47') * jb[..., None] * 0.22
        H -= jb * 0.6
    rough = rough_base + pore * 0.3 + grain * 0.05 + jb * 0.2 - hl[..., 0] * 0.05 + stain * 0.04
    save_both(f'{name}_color.jpg', C)
    save_both(f'{name}_normal.jpg', normal_from_height(H, 7.0), q=88)
    save_half(f'{name}_rough.jpg', np.repeat(np.clip(rough, 0, 1)[..., None], 3, -1), q=85)


def oak2(size=2048, planks=6, seed=3):
    r = np.random.default_rng(seed)
    C = np.zeros((size, size, 3)); H = np.zeros((size, size))
    pw = size // planks
    xs = np.arange(size)[None, :] / size
    for p in range(planks):
        off = int(r.integers(0, 9999))
        warp = fbm(size, 2, 3, 4, off) * 3.0
        fine = fbm(size, 160, 3, 3, off + 5)
        freq = r.uniform(26, 44)
        # cathedral grain: rings bent by a slow warp along the length
        yy = np.arange(size)[:, None] / size
        # cathedral arches: the ring phase depends on the distance from a wandering pith line
        pith = 0.5 + (fbm(size, 1, 3, 3, off + 11) - 0.5) * 0.6
        # rift-sawn oak: fine, nearly straight grain; a faint cathedral drift near the pith line
        cath = xs * freq * 2.6 + np.sqrt(np.abs(xs - pith) + 0.01) * 3.0 - yy * r.uniform(0.3, 0.9) * np.exp(-np.abs(xs - pith) * 8)
        rings = np.sin((cath + warp * 0.05 + fine * 0.18) * math.pi * 2) * 0.5 + 0.5
        rings = rings ** 3
        streak = fbm(size, 64, 2, 3, off + 9)
        g = rings * 0.3 + streak * 0.5 + fine * 0.2
        tint = r.uniform(-0.06, 0.06)
        warm = r.uniform(-0.03, 0.03)
        base = hexc('#a77b52') + tint + np.array([warm, 0, -warm]); darkc = hexc('#6e4a2c') + tint; lightc = hexc('#c99d6e') + tint
        tt = g[..., None]
        col = lightc * (1 - tt) + darkc * tt * 0.9 + base * 0.1
        sl = slice(p * pw, (p + 1) * pw)
        C[:, sl] = col[:, sl]
        H[:, sl] = (1 - g[:, sl]) * 0.3
        ey = int(r.integers(0, size))
        C[max(0, ey - 2):ey + 1, sl] *= 0.6
        H[max(0, ey - 2):ey + 1, sl] -= 0.4
    for p in range(planks + 1):
        x = (p * pw) % size
        C[:, max(0, x - 2):x + 1] *= 0.5
        H[:, max(0, x - 2):x + 1] -= 0.5
    pores = (fbm(size, 384, 10, 2, seed + 50) > 0.7).astype(float)
    C *= (1 - pores[..., None] * 0.1)
    H -= pores * 0.05
    # finish: slightly uneven sheen
    C *= (0.975 + fbm(size, 3, 3, 3, seed + 70)[..., None] * 0.05)
    save_both('oak_color.jpg', C)
    save_half('oak_normal.jpg', normal_from_height(H, 3.0), q=90)


travertine2(seed=11)
travertine2(seed=5, base='#e2d4bc', dark='#bba585', light='#f2e9d8', name='paving', cols=2, rows=2, joint_px=6, pores=0.8, rough_base=0.66)
oak2()

"""Device scenes for the MarketFlow home page: this page's drawn MarketFlow screens on the owner's
Canva device mockups in hadia/resources (the same mockups and method as
hadia/brand/build/scenes.py, whose screen corners are reused here).

    SHOTS=<dir with shot-tablet.png, shot-phone.png, shot-laptop.png> python scripts/landing-scenes.py

The shots are 2x captures of the mockup components in src/components/landing/mockups.tsx, laid
out at each device's screen size (tablet 520 x 765, phone 390 x 810, laptop 960 x 640). The
mockups are 318 px Canva previews, so they are enlarged with Lanczos and sharpened; each screen is
downscaled to its size on the device before the perspective warp. A changed picture must get a new
file name (cache safety) and the new name in src/components/landing/scenes.ts.
"""
import os
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

RES = os.environ.get("RES", "D:/Projects/Codevertex/hadia/resources")
SHOTS = os.environ["SHOTS"]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "images", "landing")
os.makedirs(OUT, exist_ok=True)


def sharpen(im, radius=1.6, percent=70):
    return im.filter(ImageFilter.UnsharpMask(radius=radius, percent=percent, threshold=2))


def enlarge(im, scale):
    return sharpen(im.resize((im.width * scale, im.height * scale), Image.LANCZOS))


def grow(quad, px):
    """Pushes each corner outwards, so no placeholder edge shows round the warped screen."""
    c = np.mean(np.array(quad, float), axis=0)
    out = []
    for p in quad:
        v = np.array(p, float) - c
        out.append(tuple(np.array(p, float) + v / np.linalg.norm(v) * px))
    return out


def coeffs(src, dst):
    """Perspective coefficients mapping dst points back to src, as PIL's transform wants."""
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    return np.linalg.solve(np.array(m, float), np.array(src, float).reshape(8))


def rounded(size, radius):
    mask = Image.new("L", (size[0] * 2, size[1] * 2), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] * 2 - 1, size[1] * 2 - 1), radius * 2, fill=255)
    return mask.resize(size, Image.LANCZOS)


def skin_mask(base):
    """255 except on skin, so a finger over the screen stays in front of it."""
    a = np.asarray(base.convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = (r > g + 18) & (r > b + 32) & (r > 110)
    m = Image.fromarray(np.where(skin, 0, 255).astype("uint8"))
    return m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.4))


def place(base, screen, quad, radius, aspect=None, keep_skin=False, pad=2):
    q = grow(quad, pad)
    w = int(max(np.hypot(*np.subtract(q[1], q[0])), np.hypot(*np.subtract(q[2], q[3]))))
    h = int(max(np.hypot(*np.subtract(q[3], q[0])), np.hypot(*np.subtract(q[2], q[1]))))
    aspect = aspect or w / h
    if aspect > w / h:
        h = int(w / aspect)
    sw, sh = screen.size
    crop = (0, 0, int(sh * aspect), sh) if sw / sh > aspect else (0, 0, sw, int(sw / aspect))
    s = screen.convert("RGB").crop(crop).resize((w * 2, h * 2), Image.LANCZOS)
    mask = rounded((w * 2, h * 2), radius * 2)
    c = coeffs([(0, 0), (w * 2, 0), (w * 2, h * 2), (0, h * 2)], q)
    warped = s.transform(base.size, Image.PERSPECTIVE, c, Image.BICUBIC)
    m = mask.transform(base.size, Image.PERSPECTIVE, c, Image.BICUBIC)
    if keep_skin:
        m = ImageChops.multiply(m, skin_mask(base))
    base.paste(warped, (0, 0), m)
    return base


def device(src, shot, name, radius, quad, scale=3, box=None, aspect=None, keep_skin=False, pad=2):
    big = enlarge(Image.open(f"{RES}/{src}").convert("RGB"), scale)
    screen = Image.open(f"{SHOTS}/{shot}.png")
    out = place(big, screen, [(x * scale, y * scale) for x, y in quad], radius, aspect, keep_skin, pad)
    if box:
        out = out.crop(tuple(v * scale for v in box))
    path = os.path.join(OUT, f"{name}.webp")
    out.save(path, quality=84, method=6)
    print(name, out.size, os.path.getsize(path) // 1024, "KB")


# Chapter 2: the posting plan and Inbox on the tablet held in two hands.
device("mockups-tvs and tablets (1).png", "shot-tablet", "post-plan-tablet", 20, box=(0, 110, 318, 350),
       quad=[(143.3, 141.7), (247.3, 179.3), (182.7, 330.3), (78.7, 292.7)], keep_skin=True, pad=5)
# Chapter 3: the WhatsApp approval on the phone in a hand; the thumb stays outside the screen.
device("mockups-phones (2).png", "shot-phone", "approve-whatsapp-phone", 24, scale=4, box=(40, 25, 250, 165),
       quad=[(110, 52.8), (159.6, 36.4), (200.4, 136.8), (158.5, 158.2)], pad=-12)
# Chapter 6: the pipeline, follow-up and research suggestions on the laptop by the plants.
device("mockups-comps (2).png", "shot-laptop", "results-pipeline-laptop", 8, aspect=1.5, pad=3,
       quad=[(179.7, 202), (267.5, 225), (239.2, 308), (153.6, 274)])

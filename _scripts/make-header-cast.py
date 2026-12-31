"""Make the header pictures of the satire cast: a body that stands behind the header line, and hands that hang over it.

    python _scripts/make-header-cast.py [path to metacurrents-studio]

Only puts existing puppet parts from the studio together. Each picture is saved with its hands as a separate file of the
same size, so the page can hide the body below the line and keep the hands in front of it. LINE is where the line crosses.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SITE = Path(__file__).resolve().parent.parent
STUDIO = Path(sys.argv[1]) if len(sys.argv) > 1 else SITE.parent / "metacurrents-studio"
PUBLIC = STUDIO / "public"
OUT = SITE / "assets" / "images" / "cast"
HEIGHT, LINE = 260, 230  # both in saved pixels, about twice the size on screen
BIG = 4  # draw larger, then shrink

HEADS = json.loads(re.search(r"HEADS[^=]*= (\{.*\});", (STUDIO / "src" / "heads.ts").read_text("utf8"), re.S).group(1))


def part(name, box=None):
    image = Image.open(PUBLIC / name).convert("RGBA")
    image = image.crop(box) if box else image
    return image.crop(image.getbbox())


def head(who, mood):
    """The head without the neck and collar of its photo, cut along the recorded jaw."""
    info = HEADS[who][mood]["shut"]
    image = Image.open(PUBLIC / info["src"]).convert("RGBA")
    w, h = image.size
    jaw = [(x * w, y * h) for x, y in info["jaw"]]
    mask = Image.new("L", image.size, 0)
    right, left = max(jaw)[0], min(jaw)[0]
    pad = 0.03 * w
    ear = jaw[0][1]
    draw = ImageDraw.Draw(mask)
    draw.rectangle((0, 0, w, ear), fill=255)
    draw.polygon([(right + pad, ear), *jaw, (left - pad, ear)], fill=255)
    for x, out in ((right, 0.07 * w), (left, -0.07 * w)):  # whole ears
        draw.polygon([(x - out, ear), (x + out, ear), (x + out, ear + 0.10 * h), (x, ear + 0.22 * h), (x - out, ear + 0.22 * h)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(w / 500))
    alpha = np.minimum(np.array(image.getchannel("A")), np.array(mask))
    image.putalpha(Image.fromarray(alpha))
    return image.crop(image.getbbox())


def paste(canvas, image, x, y, height, turn=0, flip=False, squeeze=1.0):
    """Put a part on the canvas, centred on x with its top at y (saved pixels)."""
    if flip:
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    k = height * BIG / image.height
    image = image.resize((round(image.width * k * squeeze), round(image.height * k)), Image.Resampling.LANCZOS)
    if turn:
        image = image.rotate(turn, Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(image, (round(x * BIG - image.width / 2), round(y * BIG)))


def tint(image, glove, cuff):
    """Recolour a mitten and its white cuff, keeping the felt texture."""
    data = np.array(image).astype(float)
    rgb = data[..., :3]
    light = rgb.mean(-1, keepdims=True)
    white = ((rgb.max(-1) - rgb.min(-1)) < 28)[..., None] & (light > 150)
    data[..., :3] = np.where(white, np.array(cuff) * light / 225, np.array(glove) * light / 172).clip(0, 255)
    return Image.fromarray(data.astype("uint8"), "RGBA")


def blank(width):
    return Image.new("RGBA", (width * BIG, HEIGHT * BIG))


def save(name, body, hands):
    size = (body.width // BIG, HEIGHT)
    for suffix, image in (("", body), ("-hands", hands)):
        image.resize(size, Image.Resampling.LANCZOS).save(OUT / f"header-{name}{suffix}.webp", quality=88, method=6)
    print(name, size)


def split(image, boxes):
    """Copy the hands out of a body picture. Boxes are fractions of it."""
    w, h = image.size
    only = Image.new("RGBA", image.size)
    for x0, y0, x1, y1 in boxes:
        box = (round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h))
        only.paste(image.crop(box), box)
    return only


def main():
    left = part("puppets/hot-air/grip-hands.png", (0, 0, 110, 461))
    right = part("puppets/hot-air/grip-hands.png", (110, 0, 221, 461))

    # Rick: both hands on the edge, amazed
    body, hands = blank(200), blank(200)
    suit = part("puppets/desk/rick-a.png")
    for canvas, image in ((body, suit), (hands, split(suit, [(0.11, 0.80, 0.36, 1), (0.56, 0.80, 0.84, 1)]))):
        paste(canvas, image, 100, 119, 128)
    paste(body, head("rick", "shocked"), 98, 2, 142)
    save("rick", body, hands)

    # Desmond: leaning on the edge, not impressed. The chair behind him is left out.
    body, hands = blank(200), blank(200)
    coat = part("puppets/desk/desmond-a.png")
    data = np.array(coat)
    w, h = coat.size
    ys, xs = np.mgrid[0:h, 0:w]
    data[(ys > 0.38 * h) & (xs > (0.90 - 0.09 * (ys / h - 0.40)) * w), 3] = 0
    coat = Image.fromarray(data)
    for canvas, image in ((body, coat), (hands, split(coat, [(0, 0.64, 0.21, 0.9), (0.17, 0.72, 0.485, 0.885)]))):
        paste(canvas, image, 100, 114, 150)
    paste(body, head("desmond", "sideeye"), 112, 2, 134, turn=-2)
    save("desmond", body, hands)

    # Sabrina and Sandora: the finished pictures, with mittens to match their own
    for who, old, glove, cuff, places in (
        ("sabrina", "sabrina-proud", (240, 226, 205), (190, 20, 28), ((left, 42), (right, 150))),
        ("sandora", "sandora-laughing", (226, 178, 146), (225, 220, 210), ((left, 40), (right, 146))),
    ):
        picture = Image.open(OUT / f"{old}.webp").convert("RGBA")
        body, hands = blank(193), blank(193)
        paste(body, picture, 96, 10, 220)
        for mitten, x in places:
            paste(hands, tint(mitten, glove, cuff), x, 204, 46)
        save(who, body, hands)

    dangling_rick()


def wool(image, color=(40, 60, 98), keep=()):
    """Recolour the denim of a body part to the blue of his suit. `keep` holds polygons (fractions) to leave alone."""
    w, h = image.size
    data = np.array(image).astype(float)
    light = data[..., :3].mean(-1, keepdims=True)
    mask = Image.new("L", image.size, 255)
    for polygon in keep:
        ImageDraw.Draw(mask).polygon([(x * w, y * h) for x, y in polygon], fill=0)
    mask = np.array(mask.filter(ImageFilter.GaussianBlur(1)))[..., None] / 255
    blue = np.array(color) * (0.25 + 0.75 * light / 105)
    data[..., :3] = (blue * mask + data[..., :3] * (1 - mask)).clip(0, 255)
    return Image.fromarray(data.astype("uint8"), "RGBA")


def limb(canvas, k, image, pivot, at, length, angle, ends=None, stretch=1.0):
    """Hang a part from a joint. `pivot` and `ends` are fractions of the picture; `at`, `length` are in screen pixels.
    The angle is 0 for straight down and grows towards the right. Returns where the next joint is."""
    scale = length * k / image.height
    image = image.resize((round(image.width * scale * stretch), round(image.height * scale)), Image.Resampling.LANCZOS)
    w, h = image.size
    px, py = pivot[0] * w, pivot[1] * h
    reach = int(np.hypot(w, h)) + 2
    square = Image.new("RGBA", (2 * reach, 2 * reach))
    square.paste(image, (round(reach - px), round(reach - py)))
    square = square.rotate(angle, Image.Resampling.BICUBIC)
    x, y = round(at[0] * k - reach), round(at[1] * k - reach)
    layer = Image.new("RGBA", canvas.size)
    layer.paste(square, (x, y))
    canvas.alpha_composite(layer)
    if ends:
        dx, dy, a = (ends[0] - pivot[0]) * w, (ends[1] - pivot[1]) * h, np.radians(angle)
        return at[0] + (dx * np.cos(a) + dy * np.sin(a)) / k, at[1] + (-dx * np.sin(a) + dy * np.cos(a)) / k


def dangling_rick():
    """For phones: Rick hangs off the header line by one hand, about to fall. Same head size as in the wide header.
    Saved at three times the size on screen, 150 x 212. The line crosses his fist at 12, and he swings around that point, 63 from the left."""
    width, height, k = 150, 212, 2 * BIG
    canvas = Image.new("RGBA", (200 * k, 260 * k))  # drawn upright, then swung so that his weight is under the hand
    folder = "puppets/potato/"
    sleeve = wool(part(folder + "upper.png"))
    fist = wool(part(folder + "fist.png"), keep=[[(0, 0), (1, 0), (1, 0.312), (0, 0.312)]])
    hand = wool(part(folder + "fore.png"), keep=[[(0, 0.66), (1, 0.66), (1, 1), (0, 1)]])
    thigh = wool(part(folder + "thigh.png"), (33, 50, 83))
    shin = wool(part(folder + "shin.png"), (33, 50, 83), keep=[[(0, 0.785), (1, 0.785), (1, 1), (0, 1)]])
    chest = wool(part(folder + "torso.png"), keep=[
        [(0.42, 0.14), (0.58, 0.14), (0.6, 0.55), (0.51, 0.62), (0.42, 0.54)],
        [(0.24, 0), (0.78, 0), (0.74, 0.21), (0.6, 0.15), (0.42, 0.15), (0.29, 0.22)], [(0.49, 0.665), (0.55, 0.665), (0.55, 0.725), (0.49, 0.725)]])

    neck = (80, 88)
    knee = limb(canvas, k, thigh, (0.5, 0.1), (74, 146), 40, -4, (0.5, 0.9))
    limb(canvas, k, shin, (0.45, 0.08), knee, 44, -34, stretch=0.95)
    knee = limb(canvas, k, thigh, (0.5, 0.1), (97, 144), 40, 52, (0.5, 0.9))
    limb(canvas, k, shin, (0.45, 0.08), knee, 44, 14, stretch=0.95)
    elbow = limb(canvas, k, sleeve, (0.5, 0.12), (103, 101), 40, 118, (0.5, 0.92))
    limb(canvas, k, hand, (0.5, 0.08), elbow, 48, 172)
    elbow = limb(canvas, k, sleeve, (0.5, 0.12), (58, 100), 42, 202, (0.5, 0.92))
    limb(canvas, k, chest, (0.5, 0.05), neck, 72, 8)
    limb(canvas, k, fist, (0.6, 0.93), elbow, 62, 8)
    face = head("rick", "scared")
    limb(canvas, k, face, (0.5, 0.97), (neck[0] + 1, neck[1] + 6), 66, 6)
    grip = (47, 19)  # the middle of his fist
    out = Image.new("RGBA", (400 * k, 400 * k))
    out.paste(canvas, ((200 - grip[0]) * k, (200 - grip[1]) * k))
    out = out.rotate(-17, Image.Resampling.BICUBIC)
    left, top = (200 - 63) * k, (200 - 12) * k
    out = out.crop((left, top, left + width * k, top + height * k))
    out.resize((width * 3, height * 3), Image.Resampling.LANCZOS).save(OUT / "header-rick-dangling.webp", quality=88, method=6)
    print("rick-dangling", (width, height), out.getbbox())


if __name__ == "__main__":
    main()

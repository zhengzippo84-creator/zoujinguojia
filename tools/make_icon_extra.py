# -*- coding: utf-8 -*-
"""新增「门 + 时间轴」两版图标（C1 拱门+竖排节点 / C2 拱门+台阶），并生成四版对比图。
用法：python tools/make_icon_extra.py
"""
import os
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "icons")
os.makedirs(OUT, exist_ok=True)

SS = 4
BASE = 1024
SIZES = [512, 256, 192, 128, 64, 48, 32, 16]

RED_TOP = (209, 69, 59)
RED_BOTTOM = (143, 29, 24)
WHITE = (255, 255, 255)


def gradient(size):
    y, x = np.mgrid[0:size, 0:size]
    t = np.clip((x + y) / (2.0 * (size - 1)), 0, 1)[..., None]
    arr = (np.array(RED_TOP) * (1 - t) + np.array(RED_BOTTOM) * t).astype(np.uint8)
    return Image.fromarray(arr, "RGB")


def plate(size):
    s = size * SS
    bg = gradient(s).convert("RGBA")
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
    out = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    return out


def arch_mask(w, h, r):
    """上圆下方（拱门）形状的蒙版"""
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=255)
    d.rectangle([0, r, w - 1, h - 1], fill=255)
    return m


def draw_door_dots(size):
    """C1：拱门 + 竖排三点（时间轴）"""
    s = size * SS
    img = plate(size)
    k = s / 512.0

    # 外拱门（白）
    ow, oh = int(212 * k), int(332 * k)
    ox, oy = int(150 * k), int(90 * k)
    outer = arch_mask(ow, oh, int(106 * k))

    # 内开口（挖空）
    iw, ih = int(132 * k), int(252 * k)
    ix, iy = int(190 * k), int(130 * k)
    inner = arch_mask(iw, ih, int(66 * k))

    layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    layer.paste(Image.new("RGBA", (ow, oh), WHITE + (255,)), (ox, oy), outer)
    cut = Image.new("L", (s, s), 0)
    cut.paste(inner, (ix, iy))
    layer.putalpha(Image.composite(Image.new("L", (s, s), 0), layer.split()[3], cut))
    img.alpha_composite(layer)

    # 门内三点
    d = ImageDraw.Draw(img)
    for y in (188, 256, 324):
        r = 15 * k
        cy = y * k
        d.ellipse([256 * k - r, cy - r, 256 * k + r, cy + r], fill=WHITE + (255,))
    return img


def draw_door_steps(size):
    """C2：拱门 + 三级台阶（走近）"""
    s = size * SS
    img = plate(size)
    k = s / 512.0

    ow, oh = int(232 * k), int(332 * k)
    ox, oy = int(140 * k), int(90 * k)
    outer = arch_mask(ow, oh, int(116 * k))
    iw, ih = int(152 * k), int(252 * k)
    ix, iy = int(180 * k), int(130 * k)
    inner = arch_mask(iw, ih, int(76 * k))

    layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    layer.paste(Image.new("RGBA", (ow, oh), WHITE + (255,)), (ox, oy), outer)
    cut = Image.new("L", (s, s), 0)
    cut.paste(inner, (ix, iy))
    layer.putalpha(Image.composite(Image.new("L", (s, s), 0), layer.split()[3], cut))
    img.alpha_composite(layer)

    # 门内台阶：三级，越往下越宽（居中于 256）
    d = ImageDraw.Draw(img)
    steps = [(206, 96), (256, 128), (306, 160)]
    for y, w in steps:
        x0 = (256 - w / 2) * k
        d.rounded_rectangle([x0, y * k, (x0 + w * k), (y + 34) * k],
                            radius=10 * k, fill=WHITE + (235,))
    return img


def export(img, name):
    big = img.resize((BASE, BASE), Image.LANCZOS)
    for size in SIZES:
        big.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, f"{name}-{size}.png"))
    big.save(os.path.join(OUT, f"{name}.png"))
    return big


def preview4(images):
    W, H = 1760, 620
    sheet = Image.new("RGB", (W, H), (14, 15, 18))
    d = ImageDraw.Draw(sheet)
    try:
        f = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 24)
        fs = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 17)
    except Exception:
        f = fs = ImageFont.load_default()

    d.text((44, 30), "走近国家 · 四版图标对比", font=f, fill=(232, 234, 239))

    labels = ["C1 拱门 + 时间轴（新）", "C2 拱门 + 台阶（新）", "B 印章版", "A 时间轴版"]
    x = 44
    for label, img in zip(labels, images):
        d.text((x, 92), label, font=fs, fill=(150, 158, 172))
        icon = img.resize((210, 210), Image.LANCZOS)
        sheet.paste(icon, (x, 122), icon)
        # 尺寸阶梯
        sx = x
        for size in (48, 32, 16):
            small = img.resize((size, size), Image.LANCZOS)
            sheet.paste(small, (sx, 356), small)
            sx += size + 16
        # 白底
        d.rectangle([x, 420, x + 210, 560], fill=(250, 251, 252))
        icon_w = img.resize((120, 120), Image.LANCZOS)
        sheet.paste(icon_w, (x + 45, 430), icon_w)
        x += 300

    d.text((44, 580), "下面一排是 48 / 32 / 16 px 实际大小；每版下方白底为浅色环境效果。", font=fs, fill=(110, 118, 132))
    sheet.save(os.path.join(OUT, "preview-4.png"))


def main():
    # 复用已有 A / B 的 1024 图
    a = Image.open(os.path.join(OUT, "icon-timeline.png")).convert("RGBA")
    b = Image.open(os.path.join(OUT, "icon-seal.png")).convert("RGBA")
    c1 = export(draw_door_dots(BASE), "icon-door-dots")
    c2 = export(draw_door_steps(BASE), "icon-door-steps")
    preview4([c1, c2, b, a])
    print("已生成 C1/C2 与四版对比图 preview-4.png")


if __name__ == "__main__":
    main()

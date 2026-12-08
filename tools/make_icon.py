# -*- coding: utf-8 -*-
"""生成「走近国家」图标：A 时间轴版 / B 印章版，输出多尺寸 PNG + ICO + 预览图。
用法：python tools/make_icon.py
"""
import os
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "icons")
os.makedirs(OUT, exist_ok=True)

SS = 4                    # 超采样倍数
BASE = 1024               # 设计尺寸
SIZES = [512, 256, 192, 180, 128, 64, 48, 32, 16]

RED_TOP = (209, 69, 59)
RED_BOTTOM = (143, 29, 24)
WHITE = (255, 255, 255)


def gradient(size, top, bottom):
    """135° 线性渐变"""
    y, x = np.mgrid[0:size, 0:size]
    t = (x + y) / (2.0 * (size - 1))
    t = np.clip(t, 0, 1)[..., None]
    arr = (np.array(top) * (1 - t) + np.array(bottom) * t).astype(np.uint8)
    return Image.fromarray(arr, "RGB")


def rounded_mask(size, radius):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def base_plate(size, radius_ratio=0.22):
    s = size * SS
    bg = gradient(s, RED_TOP, RED_BOTTOM).convert("RGBA")
    mask = rounded_mask(s, int(s * radius_ratio))
    plate = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    plate.paste(bg, (0, 0), mask)
    return plate


def draw_timeline(size):
    """A：时间轴 + 文档行"""
    s = size * SS
    img = base_plate(size)
    d = ImageDraw.Draw(img)
    k = s / 512.0

    # 竖线（时间轴主轴）
    spine_x = 150 * k
    d.rounded_rectangle([spine_x - 5 * k, 118 * k, spine_x + 5 * k, 394 * k],
                        radius=5 * k, fill=WHITE + (90,))

    rows = [(160, 210), (256, 168), (352, 126)]
    alphas = [255, 220, 180]
    for (y, w), a in zip(rows, alphas):
        cy = y * k
        # 节点
        r = 24 * k
        d.ellipse([spine_x - r, cy - r, spine_x + r, cy + r], fill=WHITE + (a,))
        # 文本行
        x0 = 208 * k
        d.rounded_rectangle([x0, cy - 22 * k, x0 + w * k, cy + 22 * k],
                            radius=22 * k, fill=WHITE + (a,))
    return img


def draw_seal(size):
    """B：印章 + 国"""
    s = size * SS
    img = base_plate(size)
    d = ImageDraw.Draw(img)
    k = s / 512.0

    # 内框
    inset = 46 * k
    d.rounded_rectangle([inset, inset, s - inset, s - inset],
                        radius=18 * k, outline=WHITE + (95,), width=max(1, int(7 * k)))

    # 国 字
    font = None
    for path in (r"C:\Windows\Fonts\simhei.ttf", r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\msyh.ttc"):
        if os.path.exists(path):
            font = ImageFont.truetype(path, int(330 * k))
            break
    if font is None:
        font = ImageFont.load_default()

    text = "国"
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    # 视觉居中：略向上移，抵消汉字重心
    x = (s - tw) / 2 - bbox[0]
    y = (s - th) / 2 - bbox[1] - 10 * k
    d.text((x, y), text, font=font, fill=WHITE + (255,))
    return img


def export(img, name):
    big = img.resize((BASE, BASE), Image.LANCZOS)
    paths = []
    for size in SIZES:
        p = os.path.join(OUT, f"{name}-{size}.png")
        big.resize((size, size), Image.LANCZOS).save(p)
        paths.append(p)
    # 主文件
    big.save(os.path.join(OUT, f"{name}.png"))
    return big


def make_preview(a, b):
    W, H = 1500, 560
    sheet = Image.new("RGB", (W, H), (14, 15, 18))
    d = ImageDraw.Draw(sheet)
    try:
        f = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 22)
        fs = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 16)
    except Exception:
        f = fs = ImageFont.load_default()

    d.text((40, 28), "走近国家 · 图标方案", font=f, fill=(232, 234, 239))

    # 左：深色底 B
    d.text((60, 90), "B 印章版（推荐）", font=fs, fill=(134, 142, 156))
    sheet.paste(b.resize((220, 220), Image.LANCZOS), (60, 120), b.resize((220, 220), Image.LANCZOS))

    # 中：深色底 A
    d.text((360, 90), "A 时间轴版", font=fs, fill=(134, 142, 156))
    sheet.paste(a.resize((220, 220), Image.LANCZOS), (360, 120), a.resize((220, 220), Image.LANCZOS))

    # 右：白底对比
    d.rectangle([660, 110, 900, 350], fill=(255, 255, 255))
    sheet.paste(b.resize((200, 200), Image.LANCZOS), (680, 130), b.resize((200, 200), Image.LANCZOS))

    # 尺寸阶梯
    d.text((60, 380), "实际显示尺寸（深色 / 浅色底）", font=fs, fill=(134, 142, 156))
    x = 60
    for size in (128, 64, 48, 32, 16):
        icon = b.resize((size, size), Image.LANCZOS)
        sheet.paste(icon, (x, 420), icon)
        x += size + 24
    x2 = 60
    for size in (128, 64, 48, 32, 16):
        d.rectangle([x2 - 10, 410, x2 + size + 10, 420 + size + 10], fill=(247, 248, 250))
        icon = b.resize((size, size), Image.LANCZOS)
        sheet.paste(icon, (x2, 420), icon)
        x2 += size + 24

    d.text((900, 420), "浏览器标签页 16px 下：", font=fs, fill=(134, 142, 156))
    icon16 = b.resize((16, 16), Image.LANCZOS)
    sheet.paste(icon16, (900, 450), icon16)
    sheet.save(os.path.join(OUT, "preview.png"))


def main():
    a = draw_timeline(BASE)
    b = draw_seal(BASE)
    export(a, "icon-timeline")
    export(b, "icon-seal")

    # favicon.ico（多尺寸）
    b.resize((256, 256), Image.LANCZOS).save(
        os.path.join(OUT, "favicon.ico"),
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    )
    # apple-touch-icon
    b.resize((180, 180), Image.LANCZOS).save(os.path.join(OUT, "apple-touch-icon.png"))
    make_preview(a, b)
    print("图标已生成：", OUT)
    for f in sorted(os.listdir(OUT)):
        print("  ", f, round(os.path.getsize(os.path.join(OUT, f)) / 1024, 1), "KB")


if __name__ == "__main__":
    main()

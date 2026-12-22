"""Compose a local contact sheet from the most recent browser test run."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "preview" / "screenshots"
OUT = ROOT / "preview" / "overview.jpg"

W, H = 2260, 1210
BG_TOP = (245, 240, 229)
BG_BOTTOM = (231, 224, 210)
INK = (24, 38, 30)
MUTED = (95, 109, 99)
LIME = (211, 243, 107)
CORAL = (255, 126, 92)


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


zcool = str(ROOT / "app" / "assets" / "fonts" / "ZCOOLXiaoWei-Regular.ttf")
space = str(ROOT / "app" / "assets" / "fonts" / "SpaceGrotesk-Variable.ttf")
yahei = r"C:\Windows\Fonts\msyh.ttc"
yahei_bold = r"C:\Windows\Fonts\msyhbd.ttc"

# Warm editorial stage, with the same restrained lime/coral glows as the app.
canvas = Image.new("RGB", (W, H), BG_TOP)
draw = ImageDraw.Draw(canvas)
for y in range(H):
    t = y / (H - 1)
    color = tuple(round(BG_TOP[i] * (1 - t) + BG_BOTTOM[i] * t) for i in range(3))
    draw.line([(0, y), (W, y)], fill=color)

glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse((1590, -380, 2630, 660), fill=(*LIME, 120))
gd.ellipse((-380, 760, 520, 1500), fill=(*CORAL, 42))
glow = glow.filter(ImageFilter.GaussianBlur(130))
canvas = Image.alpha_composite(canvas.convert("RGBA"), glow).convert("RGB")
draw = ImageDraw.Draw(canvas)

# Masthead — product name and function, no marketing slogan.
draw.text((80, 52), "拾略", font=font(zcool, 86), fill=INK)
draw.text((274, 94), "S H I L U E", font=font(space, 22), fill=MUTED)
draw.text((80, 156), "游戏攻略图册", font=font(yahei_bold, 29), fill=INK)
version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
draw.text((W - 80 - 170, 98), f"v{version}", font=font(space, 22), fill=MUTED)
draw.line((80, 202, W - 80, 202), fill=(24, 38, 30, 36), width=2)

screens = [
    ("23-home-demo.png", "01", "书架", "网格与列表 · 按最近更新排列"),
    ("24-post-demo.png", "02", "攻略册", "左右翻页 · 编辑名称与备注"),
    ("26-viewer-demo.png", "03", "看图", "原图留存 · 双击缩放 · 轻点隐藏工具栏"),
    ("32-images-batch.png", "04", "所有攻略图", "长按多选 · 全选 · 批量删除与撤销"),
    ("29-settings-demo.png", "05", "我的", "收藏概览 · 主题与数据"),
]

panel_w, panel_h = 390, 844
gap = 34
left = (W - (panel_w * len(screens) + gap * (len(screens) - 1))) // 2
top = 232

for index, (filename, number, title, subtitle) in enumerate(screens):
    x = left + index * (panel_w + gap)
    y = top
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((x + 4, y + 22, x + panel_w - 4, y + panel_h + 24), radius=38, fill=(18, 32, 23, 74))
    shadow = shadow.filter(ImageFilter.GaussianBlur(28))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), shadow).convert("RGB")
    draw = ImageDraw.Draw(canvas)
    shot = Image.open(SHOTS / filename).convert("RGB").resize((panel_w * 2, panel_h * 2), Image.Resampling.LANCZOS)
    shot = shot.resize((panel_w, panel_h), Image.Resampling.LANCZOS)
    mask = Image.new("L", (panel_w, panel_h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, panel_w - 1, panel_h - 1), radius=34, fill=255)
    canvas.paste(shot, (x, y), mask)
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((x, y, x + panel_w - 1, y + panel_h - 1), radius=34, outline=(24, 38, 30, 45), width=2)
    badge_y = top + panel_h + 28
    draw.rounded_rectangle((x, badge_y, x + 48, badge_y + 30), radius=10, fill=LIME)
    num_font = font(space, 15)
    nb = draw.textbbox((0, 0), number, font=num_font)
    draw.text((x + 24 - (nb[2] - nb[0]) / 2, badge_y + 15 - (nb[3] - nb[1]) / 2 - nb[1]), number, font=num_font, fill=INK)
    draw.text((x + 60, badge_y - 3), title, font=font(yahei_bold, 20), fill=INK)
    draw.text((x, badge_y + 48), subtitle, font=font(yahei, 13), fill=MUTED)

canvas.save(OUT, "JPEG", quality=91, subsampling=0, optimize=True)
print(f"Wrote {OUT} ({W}x{H})")

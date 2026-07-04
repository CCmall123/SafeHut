"""
SafeHut tabBar 图标生成器
统一风格：画在 240×240 画布上（源数据 ×10 精度），最后落盘到 192×192 PNG
单色线性图标，4 个图标 × 2 状态 = 8 个 PNG
"""
from PIL import Image, ImageDraw
import os

CANVAS = 240     # 画布尺寸 = 24 × 10
COLOR_NORMAL = (90, 107, 92, 255)      # #5A6B5C
COLOR_SELECTED = (91, 168, 143, 255)   # #5BA88F
LW = 18          # 线宽（10×版本）

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'miniprogram', 'images')
os.makedirs(OUTPUT_DIR, exist_ok=True)


def save_icon(draw, name):
    img = draw._image
    out = os.path.join(OUTPUT_DIR, name)
    img.resize((192, 192), Image.LANCZOS).save(out, 'PNG')
    print(f'  saved {out}')


def make(color):
    img = Image.new('RGBA', (CANVAS, CANVAS), (0, 0, 0, 0))
    return ImageDraw.Draw(img), color


# ============ 1. 首页：房子 ============
def icon_home():
    d, c = make(COLOR_NORMAL)
    # 房身五边形（房顶 + 房身一气呵成）
    poly = [(120, 45), (205, 115), (205, 195), (35, 195), (35, 115)]
    d.polygon(poly, outline=c, width=LW)
    # 屋顶斜线（强调）
    d.line([(35, 120), (120, 45), (205, 120)], fill=c, width=LW)
    # 门
    d.rounded_rectangle([102, 145, 138, 195], radius=8, outline=c, width=LW)
    return d


def icon_home_sel():
    d, c = make(COLOR_SELECTED)
    poly = [(120, 45), (205, 115), (205, 195), (35, 195), (35, 115)]
    d.polygon(poly, outline=c, width=LW)
    d.line([(35, 120), (120, 45), (205, 120)], fill=c, width=LW)
    d.rounded_rectangle([102, 145, 138, 195], radius=8, outline=c, width=LW)
    return d


# ============ 2. 菜谱：翻开的书 ============
def icon_recipes():
    d, c = make(COLOR_NORMAL)
    # 左页
    d.rounded_rectangle([35, 45, 117, 195], radius=10, outline=c, width=LW)
    # 右页
    d.rounded_rectangle([123, 45, 205, 195], radius=10, outline=c, width=LW)
    # 中缝
    d.line([(120, 45), (120, 195)], fill=c, width=LW)
    # 左页文字线（3 条）
    for y in [80, 110, 140]:
        d.line([(55, y), (102, y)], fill=c, width=int(LW * 0.7))
    # 右页文字线（2 条）
    for y in [80, 110]:
        d.line([(138, y), (185, y)], fill=c, width=int(LW * 0.7))
    return d


def icon_recipes_sel():
    d, c = make(COLOR_SELECTED)
    d.rounded_rectangle([35, 45, 117, 195], radius=10, outline=c, width=LW)
    d.rounded_rectangle([123, 45, 205, 195], radius=10, outline=c, width=LW)
    d.line([(120, 45), (120, 195)], fill=c, width=LW)
    for y in [80, 110, 140]:
        d.line([(55, y), (102, y)], fill=c, width=int(LW * 0.7))
    for y in [80, 110]:
        d.line([(138, y), (185, y)], fill=c, width=int(LW * 0.7))
    return d


# ============ 3. 冰箱：双门 ============
def icon_fridge():
    d, c = make(COLOR_NORMAL)
    # 外框
    d.rounded_rectangle([55, 25, 185, 215], radius=18, outline=c, width=LW)
    # 上下门分界线
    d.line([(55, 95), (185, 95)], fill=c, width=LW)
    # 把手（上）
    d.line([(72, 55), (72, 75)], fill=c, width=LW)
    # 把手（下）
    d.line([(72, 125), (72, 185)], fill=c, width=LW)
    return d


def icon_fridge_sel():
    d, c = make(COLOR_SELECTED)
    d.rounded_rectangle([55, 25, 185, 215], radius=18, outline=c, width=LW)
    d.line([(55, 95), (185, 95)], fill=c, width=LW)
    d.line([(72, 55), (72, 75)], fill=c, width=LW)
    d.line([(72, 125), (72, 185)], fill=c, width=LW)
    return d


# ============ 4. 我的：人形 ============
def icon_profile():
    d, c = make(COLOR_NORMAL)
    # 头
    d.ellipse([85, 35, 155, 105], outline=c, width=LW)
    # 肩膀 + 身体（圆弧）
    d.arc([35, 120, 205, 240], start=200, end=340, fill=c, width=LW)
    return d


def icon_profile_sel():
    d, c = make(COLOR_SELECTED)
    d.ellipse([85, 35, 155, 105], outline=c, width=LW)
    d.arc([35, 120, 205, 240], start=200, end=340, fill=c, width=LW)
    return d


# ============ 主流程 ============
pairs = [
    ('tab-home', icon_home, icon_home_sel),
    ('tab-recipes', icon_recipes, icon_recipes_sel),
    ('tab-fridge', icon_fridge, icon_fridge_sel),
    ('tab-profile', icon_profile, icon_profile_sel),
]

for name, fn_n, fn_s in pairs:
    save_icon(fn_n(), f'{name}.png')
    save_icon(fn_s(), f'{name}-selected.png')

print('\nDone. 8 个图标已生成到 miniprogram/images/')
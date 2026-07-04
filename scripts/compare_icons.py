"""把 4 个未选中图标拼成一张对比图，看整体协调度"""
from PIL import Image
import os

icons = ['tab-home', 'tab-recipes', 'tab-fridge', 'tab-profile']
imgs = [Image.open(os.path.join('d:/SafeHut/miniprogram/images', f'{n}.png')) for n in icons]
labels = ['首页', '菜谱', '冰箱', '我的']

W, H = 192, 192
GAP = 24
total_w = W * 4 + GAP * 3 + 40
total_h = H + 60
canvas = Image.new('RGBA', (total_w, total_h), (245, 250, 248, 255))

for i, img in enumerate(imgs):
    x = 20 + i * (W + GAP)
    canvas.paste(img, (x, 20), img)

canvas.save('d:/SafeHut/scripts/tabbar_compare.png')
print('saved d:/SafeHut/scripts/tabbar_compare.png')
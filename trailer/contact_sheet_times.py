#!/usr/bin/env python3
"""One frame a second, with its time: contact_sheet_times.py FRAMES OUT.jpg [columns] [every_n_frames]"""
import glob, sys
from PIL import Image, ImageDraw, ImageFont

src, out = sys.argv[1:3]
every = int(sys.argv[4]) if len(sys.argv) > 4 else 30
fs = [f for f in sorted(glob.glob(src + '/f*.jpg')) if int(f[-9:-4]) % every == 0]
im = [Image.open(f).convert('RGB') for f in fs]
tall = im[0].height > im[0].width
cols = int(sys.argv[3]) if len(sys.argv) > 3 else (8 if tall else 7)
w = 270 if tall else 384
h, g = round(w * im[0].height / im[0].width), 4
sheet = Image.new('RGB', (cols * (w + g) - g, -(-len(im) // cols) * (h + g) - g), (70, 70, 70))
d, font = ImageDraw.Draw(sheet), ImageFont.load_default(15)
for i, m in enumerate(im):
    x, y = i % cols * (w + g), i // cols * (h + g)
    sheet.paste(m.resize((w, h), Image.LANCZOS), (x, y))
    t = f'{int(fs[i][-9:-4]) / 30:.1f}'
    d.rectangle((x, y, x + 9 * len(t) + 6, y + 19), fill=(0, 0, 0))
    d.text((x + 4, y + 1), t, font=font, fill=(255, 228, 130))
sheet.save(out, quality=90)

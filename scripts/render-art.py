# Turns scripts/art-svg/*.svg into small transparent .webp stickers. Needs: pip install playwright pillow
import glob, io, os
from PIL import Image
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '../src/assets/art')
with sync_playwright() as p:
    page = p.chromium.launch().new_page()
    for f in sorted(glob.glob(here + '/art-svg/*.svg')):
        svg = open(f).read(); w, h = [int(x) for x in svg.split('viewBox="0 0 ')[1].split('"')[0].split()]
        page.set_viewport_size({'width': w + 40, 'height': h + 40})
        page.set_content(f'<body style="margin:20px;background:transparent">{svg.replace("<svg ", "<svg style=overflow:visible;display:block ", 1)}')
        im = Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((520, 520))
        im.save(f'{out}/{os.path.basename(f)[:-4]}.webp', quality=84, method=6)

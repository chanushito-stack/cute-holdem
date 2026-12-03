import os
from playwright.sync_api import sync_playwright
ROOT = '/workspace/repos/cute-holdem'
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width':1200,'height':630}, device_scale_factor=1)
    pg.goto('file://' + os.path.join(ROOT,'tests','og_template.html'))
    pg.wait_for_timeout(1800)
    pg.screenshot(path=os.path.join(ROOT,'og.png'))
    print('rendered')
    b.close()

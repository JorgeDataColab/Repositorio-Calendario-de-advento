"""Gera public/og-image.jpg (1200×630) a partir de scripts/og/og-image.html.
Uso:  python3 scripts/og/render.py   (requer: pip install playwright && python -m playwright install chromium)
"""
import asyncio, os
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "preview-calendario-2026.jpg")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        await pg.goto("file://" + os.path.join(HERE, "og-image.html"))
        await pg.evaluate("document.fonts.ready")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT, type="jpeg", quality=88)
        await b.close()
    print("✓", os.path.normpath(OUT))


asyncio.run(main())

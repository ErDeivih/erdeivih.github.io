from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_page(viewport={"width": 1280, "height": 1000})
    pg.goto("http://127.0.0.1:4322/en/", wait_until="networkidle"); pg.wait_for_timeout(900)
    pg.screenshot(path=r"F:/Proyectos/portfolio/capturas/portada-2026-11-30/escritorio-en.png")
    b.close()

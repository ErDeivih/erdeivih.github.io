from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:4322"; OUT = r"F:/Proyectos/portfolio/capturas/rediseno"
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    d = b.new_page(viewport={"width": 1440, "height": 950})
    d.goto(BASE + "/", wait_until="networkidle"); d.wait_for_timeout(1200)
    d.screenshot(path=f"{OUT}/v3-hero.png")
    m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True)
    m.goto(BASE + "/", wait_until="networkidle"); m.wait_for_timeout(900)
    m.screenshot(path=f"{OUT}/v3-hero-movil.png")
    b.close()

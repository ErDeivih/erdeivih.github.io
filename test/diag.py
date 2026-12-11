from playwright.sync_api import sync_playwright
msgs, failed, reqs = [], [], []
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_page(viewport={"width": 1280, "height": 900})
    pg.on("pageerror", lambda e: msgs.append("PAGEERROR " + str(e)[:300]))
    pg.on("console", lambda m: msgs.append(m.type + ": " + m.text[:200]) if m.type in ("error", "warning") else None)
    pg.on("requestfailed", lambda r: failed.append(r.url + " -> " + str(r.failure)[:120]))
    pg.on("response", lambda r: reqs.append((r.status, r.url)) if "/_astro/" in r.url else None)
    pg.goto("http://127.0.0.1:4321/", wait_until="networkidle")
    pg.wait_for_timeout(1500)
    state = pg.evaluate("({js: document.documentElement.className, n: document.querySelectorAll('.reveal').length, hidden: document.querySelectorAll('.reveal:not(.in-view)').length, io: typeof IntersectionObserver, h1: (document.querySelector('h1')||{}).textContent})")
    print("STATE", state)
    print("MSGS", msgs[:8])
    print("FAILED", failed[:5])
    print("ASTRO_RESP", reqs[:8])
    b.close()

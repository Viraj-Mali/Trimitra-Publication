import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = [
  { path: "/", titleIncludes: "Trimitra Publication" },
  { path: "/books", titleIncludes: "All Books" },
  { path: "/combos", titleIncludes: "Combo Offers" },
  { path: "/about-author", titleIncludes: "About Author" },
  { path: "/cart", titleIncludes: "Shopping Cart" },
  { path: "/login", titleIncludes: "Customer Login" },
  { path: "/register", titleIncludes: "Create Account" },
  { path: "/forgot-password", titleIncludes: "Forgot Password" },
  { path: "/track-order", titleIncludes: "Track Order" },
  { path: "/contact", titleIncludes: "Contact Us" },
  { path: "/faq", titleIncludes: "FAQ" },
  { path: "/legal/privacy-policy", titleIncludes: "Privacy Policy" },
  { path: "/legal/terms-and-conditions", titleIncludes: "Terms and Conditions" },
  { path: "/legal/shipping-policy", titleIncludes: "Shipping Policy" },
  { path: "/legal/payment-policy", titleIncludes: "Payment Policy" },
  { path: "/legal/cancellation-policy", titleIncludes: "Cancellation Policy" },
  { path: "/legal/return-refund-policy", titleIncludes: "Return and Refund Policy" },
];

const VIEWPORTS = [
  { name: "mobile-375", width: 375, height: 812 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "laptop-1024", width: 1024, height: 768 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
];

test.describe("Storefront Routes, Accessibility & Interactive Flows", () => {
  test("all public storefront & legal pages render cleanly without console or page errors", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    let currentPath = "/";

    page.on("requestfailed", (req) => {
      const errText = req.failure()?.errorText || "";
      if (errText && errText !== "net::ERR_ABORTED") {
        consoleErrors.push(`[requestfailed ${currentPath}] ${req.url()} -> ${errText}`);
      }
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(`[console ${currentPath}] ${msg.text()}`);
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`[pageerror ${currentPath}] ${err.message}`);
    });

    for (const route of PUBLIC_ROUTES) {
      currentPath = route.path;
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(200);
      await expect(page).toHaveTitle(new RegExp(route.titleIncludes, "i"));
      await expect(page.locator("h1").first()).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("keyboard skip link, FAQ accordion, and password visibility toggle work accessibly", async ({
    page,
  }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expect(skipLink).toBeFocused();

    // FAQ accordion interaction
    await page.goto("/faq");
    const firstFaqBtn = page.getByRole("button", {
      name: /physical printed books/i,
    });
    await expect(firstFaqBtn).toHaveAttribute("aria-expanded", "true");
    await firstFaqBtn.click();
    await expect(firstFaqBtn).toHaveAttribute("aria-expanded", "false");

    // Login password unmask toggle
    await page.goto("/login");
    const pwInput = page.locator("#login-password");
    const toggleBtn = page.getByRole("button", { name: "Show password" });
    await expect(pwInput).toHaveAttribute("type", "password");
    await toggleBtn.click();
    await expect(pwInput).toHaveAttribute("type", "text");
    await expect(
      page.getByRole("button", { name: "Hide password" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("books catalog filter form updates URL search parameters cleanly", async ({
    page,
  }) => {
    await page.goto("/books");
    await page.fill("#catalog-q", "Samhita");
    await page.selectOption("#catalog-lang", "Marathi");
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page).toHaveURL(/q=Samhita/);
    await expect(page).toHaveURL(/language=Marathi/);
  });
});

test.describe("Responsive Viewports (375px to 1440px)", () => {
  for (const vp of VIEWPORTS) {
    test(`no horizontal overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const path of ["/", "/books", "/cart", "/login", "/faq"]) {
        await page.goto(path);
        const overflow = await page.evaluate(() => {
          return (
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth
          );
        });
        expect(overflow, `Horizontal overflow detected on ${path} at ${vp.name}`).toBe(
          false
        );
      }
    });
  }

  test("mobile navigation drawer opens and closes cleanly at 375px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/books");
    const openBtn = page.getByRole("button", { name: "Open menu" });
    await expect(openBtn).toBeVisible();
    await openBtn.click();
    await expect(page.locator("#mobile-primary-menu")).toBeVisible();
    await page.getByRole("button", { name: "Close menu" }).click();
    await expect(page.locator("#mobile-primary-menu")).toBeHidden();
  });
});

test.describe("Live Server Security Headers & API Guards", () => {
  test("returns security headers and enforces API auth/CSRF protections", async ({
    request,
  }) => {
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const headers = healthRes.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");

    // Cross-origin CSRF attempt rejected with 403
    const csrfRes = await request.post("/api/contact", {
      headers: {
        origin: "https://attacker.example",
        "content-type": "application/json",
      },
      data: {
        name: "Evil",
        email: "evil@example.com",
        subject: "Test",
        message: "Cross origin test message",
      },
    });
    expect(csrfRes.status()).toBe(403);

    // Unauthenticated admin mutation rejected
    const adminRes = await request.post("/api/admin/books", {
      headers: {
        origin: "http://127.0.0.1:3099",
        "content-type": "application/json",
      },
      data: {},
    });
    expect(adminRes.status()).toBe(403);

    // Unauthenticated Shiprocket webhook rejected
    const srWebhookRes = await request.post("/api/webhooks/shiprocket", {
      data: { awb: "AWB123", current_status: "Delivered" },
    });
    expect([401, 503]).toContain(srWebhookRes.status());

    // SEO endpoints
    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    expect(await sitemapRes.text()).toContain("padartha-vigyan-navigator");
  });

  test("renders seeded 7 Navigator books (₹299), 7-book combo (₹1,999), and brand logo cleanly", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByAltText("Trimitra Publication logo").first()).toBeVisible();
    await expect(page.getByText(/Padartha Vigyan Navigator/i).first()).toBeVisible();
    await expect(page.getByText(/₹299\.00|₹299/).first()).toBeVisible();
    await expect(page.getByText(/₹1,999\.00|₹1,999/).first()).toBeVisible();

    // Slide-over Cart Drawer opens when adding a book
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    await expect(page.getByRole("heading", { name: /Your Cart \(1\)/i })).toBeVisible();
    await page.getByRole("button", { name: "Close cart drawer" }).click();
    await expect(page.getByRole("heading", { name: /Your Cart \(1\)/i })).toBeHidden();

    // Reload with populated cart in localStorage and verify zero hydration/console errors
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.reload({ waitUntil: "networkidle" });
    await expect(
      page.getByRole("button", { name: "Shopping cart, 1 items" })
    ).toBeVisible();
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

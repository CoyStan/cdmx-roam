// Keep one real input path for side jobs. The setting survives closing
// Pause within a session, so a second visit may already be expanded.
export async function openPauseActivities(page, touch) {
  const button = page.locator(".pause .pause-more");
  await button.waitFor({ state: "visible" });
  if (await button.getAttribute("aria-expanded") === "false") {
    if (touch) await button.tap();
    else await button.click();
  }
  await page.locator(".pause .pause-outings").waitFor({ state: "visible" });
}

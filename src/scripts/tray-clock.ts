/** The visitor's own time above the date, written the way their system does. */
const clock = document.querySelector<HTMLElement>('[data-tray-clock]')!;

function tick() {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  clock.textContent = `${time}\n${now.toLocaleDateString()}`;
  setTimeout(tick, 60_000 - (now.getTime() % 60_000));
}

tick();

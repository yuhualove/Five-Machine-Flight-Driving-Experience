// 使用相机投影的屏幕位置。DOM 节点循环使用，不向渲染器逐个提交图标。
export function overlay() {
  const layer = document.getElementById('markers'),
    compass = document.getElementById('ticks');
  const pool = [],
    ticks = [];
  for (let i = -4; i <= 4; i++) {
    const tick = document.createElement('span');
    compass.append(tick);
    ticks.push(tick);
  }
  function heading(deg) {
    const shift = deg % 10;
    compass.style.transform = 'translateX(' + (-shift * 10) / 9 + '%)';
    ticks.forEach((tick, i) => {
      const value = String((Math.floor(deg / 10) * 10 + (i - 4) * 10 + 360) % 360).padStart(3, '0');
      if (tick.textContent !== value) tick.textContent = value;
      tick.classList.toggle('occluded', Math.abs((i - 4) * 10 - shift) < 8.6);
    });
  }
  function draw(markers, aim, visible, inset) {
    let used = 0,
      bars = 0;
    const focused = markers[0]?.priority > 1;
    const compact = innerWidth < 700 || innerHeight < 580;
    const dx = compact ? 11 : 15;
    if (visible)
      for (const a of markers) {
        if (
          inset &&
          a.x > inset.x - 8 &&
          a.x < inset.x + inset.width + 8 &&
          a.y > inset.y - 6 &&
          a.y < inset.y + inset.height + 24
        )
          continue;
        if (
          a.y <
            (innerWidth <= 700 && innerHeight > innerWidth
              ? innerWidth * 0.37
              : Math.min(innerHeight * 0.13, 118)) &&
          (a.x < innerWidth * 0.22 ||
            a.x > innerWidth * 0.85 ||
            Math.abs(a.x - innerWidth * 0.5) < Math.max(125, innerWidth * 0.145))
        )
          continue;
        if (a.x < 6 || a.x > innerWidth - 6 || a.y < 10 || a.y > innerHeight - 7) continue;
        if (!a.priority && aim && Math.hypot(a.x - aim.x, a.y - aim.y) < 18) continue;
        let close = false;
        for (let i = 0; i < used; i++) {
          const b = pool[i];
          if (Math.abs(b.x - a.x) < dx && Math.abs(b.y - a.y) < dx) {
            close = true;
            break;
          }
        }
        if (close) continue;
        if (!pool[used]) {
          const el = document.createElement('div');
          const bar = document.createElement('b');
          el.append(bar);
          layer.append(el);
          pool.push({ el, bar });
        }
        const item = pool[used++],
          { el, bar } = item;
        item.x = a.x;
        item.y = a.y;
        el.hidden = false;
        el.style.transform = 'translate(' + a.x + 'px,' + a.y + 'px)';
        el.className =
          (a.ally ? 'friend' : 'enemy') + (a.priority > 1 ? ' focus' : '') + (a.locking ? ' lock' : '');
        bar.hidden = !a.priority || bars >= 3 || (focused && a.priority === 1);
        if (!bar.hidden) {
          bars++;
          bar.style.setProperty('--hp', Math.max(0, a.hp / a.max) * 100 + '%');
          bar.style.opacity = a.priority === 1 ? Math.min(1, (a.until - a.time) / 0.24) : 1;
        }
      }
    for (let i = used; i < pool.length; i++) pool[i].el.hidden = true;
  }
  return { heading, draw };
}

import { tacticalMap } from './map.js';
import { overlay } from './overlay.js';
import {
  HOME,
  SUMMIT,
  CAPACITY,
  SORTIE_FUEL,
  LAUNCH_TIME,
  RESUPPLY_ALTITUDE,
  ground,
  distance,
  clamp,
  course,
  bombTarget,
  needsResupply,
} from './sim.js';

const byId = (id) => document.getElementById(id);
const percent = (i, value) => {
  i.style.width = `${clamp(value, 0, 100)}%`;
};
const txt = (i, value) => {
  if (i.textContent !== String(value)) i.textContent = value;
};
const number = (i, count = 2) => String(Math.round(i)).padStart(count, '0');
const degrees = (angle) => (angle * 180) / Math.PI;

function activeThreat(enemies, front, target, previous) {
  const frontLine = enemies.filter(
    (enemy) => enemy.progress >= front - 0.1 && enemy.progress <= front + 0.23,
  );
  const candidates = frontLine.length ? frontLine : enemies;
  let threat,
    best = Infinity;
  for (const candidate of candidates) {
    const cost =
      distance(target.x, target.z, candidate.x, candidate.z) +
      Math.abs(candidate.progress - front) * 130 -
      (candidate === previous ? 8 : 0);
    if (cost < best) {
      best = cost;
      threat = candidate;
    }
  }
  return threat;
}

function turnCue(player, waypoint, touch) {
  const angle = course(player.x, player.z, waypoint.x, waypoint.z) - player.yaw;
  const relative = Math.round(degrees(Math.atan2(Math.sin(angle), Math.cos(angle))));
  if (Math.abs(relative) <= 8) return '↑ 正前';
  const left = relative < 0;
  const direction = left ? '← 左' : '右 →';
  const key = left ? 'A' : 'D';
  return `${touch ? '' : `${key} `}${direction} ${Math.abs(relative)}°`;
}

export function createUI() {
  const hud = byId('flight');
  const intro = byId('intro');
  const spectate = byId('spectate');
  const pause = byId('paused');
  const result = byId('result');
  const pauseDialog = pause.querySelector('.dialog');
  const resultDialog = result.querySelector('.dialog');
  const pauseReason = byId('pause-reason');
  const damage = byId('damage');
  const toast = byId('toast');
  const lifeLabel = byId('life-label'),
    hitLoss = byId('hit-loss');
  let hitUntil = 0;
  const navCue = byId('navigation-cue'),
    routeInput = byId('route-input'),
    waypointLabel = byId('waypoint');
  const carrierDirection = byId('carrier-direction'),
    speed = byId('speed'),
    heading = byId('heading');
  const airWarning = byId('air-warning'),
    airTime = byId('air-time'),
    airProgress = byId('air-progress');
  const airTitle = airWarning.querySelector('b');
  const battlePower = byId('battle-power'),
    alliedPower = byId('allied-power'),
    enemyPower = byId('enemy-power');
  const frontTrend = byId('front-trend');
  const order = byId('order'),
    sub = byId('order-sub'),
    altitude = byId('altitude');
  const mapToggle = byId('map-toggle'),
    mapDetail = byId('map-detail');
  const progressLabel = byId('progress-label'),
    progress = byId('progress');
  const retreatWarning = byId('retreat-warning');
  const aimText = byId('aim-text'),
    spread = byId('spread');
  const aimTitle = aimText.querySelector('b'),
    aimDetail = aimText.querySelector('span');
  const battleView = byId('battle-view'),
    battleViewHit = byId('battle-view-hit'),
    battleViewFront = byId('battle-view-front');
  const touchControl = matchMedia('(pointer: coarse)');
  const audioButtons = ['intro-audio', 'pause-audio'].map(byId);
  const gauges = ['ammo', 'fuel', 'life'].map(byId),
    lifeBar = byId('life-bar');
  const drawMap = tacticalMap(byId('map'));
  const symbols = overlay(),
    trace = byId('trace');
  let lastLife = 100;
  let lastMode,
    lastPaused = false,
    nextMap = 0,
    toastAt = 0,
    hurt = 0,
    airDuration = 1.5,
    lastThreat;
  let retreatAnnounced = false;
  mapToggle.addEventListener('click', () => {
    mapDetail.hidden = !mapDetail.hidden;
    mapToggle.setAttribute('aria-expanded', String(!mapDetail.hidden));
    nextMap = 0;
  });
  function buttons(handlers) {
    for (const [id, handler] of Object.entries(handlers)) byId(id).addEventListener('click', handler);
  }

  function updateMode(game, paused, reason) {
    document.body.classList.toggle('title', game.mode === 'title');
    document.body.classList.toggle('observer', game.player.dead);
    intro.hidden = game.mode !== 'title';
    hud.hidden = game.mode !== 'flight';
    hud.inert = paused;
    spectate.hidden = game.mode !== 'observe';
    spectate.inert = paused;
    battlePower.hidden = hud.hidden && spectate.hidden;
    battlePower.inert = paused;
    result.hidden = game.mode !== 'result';
    pause.hidden = !paused;
    pauseReason.hidden = reason !== 'focus';
    if (paused && !lastPaused) pauseDialog.focus({ preventScroll: true });
    if (game.mode !== lastMode) {
      if (game.mode === 'result') {
        const data = game.result;
        txt(byId('result-title'), data.victory ? '友军夺取山顶' : '友军撤出战场');
        txt(
          byId('result-copy'),
          data.victory
            ? data.alive
              ? '蓝旗已升起。歼-8E 保持飞行，友军控制了山头。'
              : '歼-8E 已坠毁。地面部队继续推进，最终夺下山头。'
            : game.retreatRemaining === 0
              ? '战线长时间未能推进，友军撤离了阵地。'
              : data.alive
                ? '歼-8E 保持飞行，友军未能压过防线。'
                : '歼-8E 已坠毁，友军撤离了阵地。',
        );
        txt(byId('stat-sorties'), `${data.sorties} 次`);
        txt(byId('stat-removed'), `${data.removed} 处`);
        const seconds = Math.round(data.time);
        txt(byId('stat-time'), `${Math.floor(seconds / 60)}:${number(seconds % 60)}`);
        resultDialog.focus({ preventScroll: true });
      }
      if (game.mode === 'title' && lastMode) byId('start').focus({ preventScroll: true });
      nextMap = 0;
    }
    if (!paused && (lastPaused || game.mode !== lastMode)) {
      if (game.mode === 'flight') hud.focus({ preventScroll: true });
      if (game.mode === 'observe') spectate.focus({ preventScroll: true });
    }
    lastMode = game.mode;
    lastPaused = paused;
  }

  function notice(message, time, good, duration = 3, type = '') {
    if (
      time < toastAt &&
      ((type === 'miss' && toast.dataset.event !== 'miss') ||
        (toast.dataset.event === 'reserve' && type !== 'reserve' && time < toastAt - 1.9))
    )
      return;
    txt(toast, message);
    toast.className = good ? 'toast on good' : 'toast on';
    toast.dataset.event = type;
    toastAt = time + duration;
  }

  function updateAirWarning(game, enemies) {
    let remaining = Infinity,
      duration = airDuration,
      incoming = false;
    for (const shell of game.shells) {
      const arrival = shell.flight - shell.age;
      if (arrival < remaining) {
        remaining = arrival;
        duration = shell.flight;
        incoming = true;
      }
    }
    if (!incoming) {
      for (const enemy of enemies) {
        if (enemy.airCharge > 0) remaining = Math.min(remaining, enemy.airCharge);
      }
    }
    airWarning.hidden = !Number.isFinite(remaining);
    if (airWarning.hidden) return;
    txt(airTitle, incoming ? '敌弹来袭 · 改变航向或高度' : '对空火力锁定 · 改变航向或高度');
    txt(airTime, `${(Math.ceil(remaining * 10) / 10).toFixed(1)} 秒`);
    percent(airProgress, (remaining / duration) * 100);
  }

  return {
    buttons,
    reset() {
      nextMap = 0;
      toastAt = 0;
      hitUntil = 0;
      lastLife = 100;
      percent(trace, 100);
      hurt = 0;
      airDuration = 1.5;
      retreatAnnounced = false;
      lastThreat = undefined;
      txt(toast, '');
      toast.className = 'toast';
    },
    audioState(enabled) {
      for (const button of audioButtons) {
        txt(button, enabled ? '音效开' : '音效关');
        button.setAttribute('aria-pressed', String(enabled));
      }
    },
    watchSpeed(speed) {
      txt(byId('watch-speed'), `观战 ${speed} 倍速`);
    },
    events(events, game) {
      for (const event of events) {
        if (event.type === 'impact') {
          const hits = [];
          if (event.removed) hits.push(`命中 · 清除 ${event.removed} 处火力`);
          if (event.wounded) hits.push(`击伤 ${event.wounded} 名敌军`);
          notice(
            hits.join(' · ') || (event.y > 0.5 ? '未命中' : '落点入海'),
            game.time,
            hits.length > 0,
            3,
            event.wounded ? 'wounded' : event.removed ? 'impact' : 'miss',
          );
        }
        if (event.type === 'wave') {
          notice(
            event.direction ? `敌军伏兵从${event.direction}出击` : event.message || '敌军增援抵达',
            game.time,
            false,
            3.5,
            'reserve',
          );
        }
        if (event.type === 'resupply') notice('补给完成 · 弹药、燃油和机体已恢复', game.time, true, 4.4);
        if (event.type === 'airWarning') airDuration = event.seconds;
        if (event.type === 'airImpact') {
          if (!event.hit) notice('已躲开 · 敌弹落空', game.time, true, 1.3);
        }
        if (event.type === 'death') txt(byId('death-title'), event.cause);
        if (event.type === 'hurt') {
          hurt = Math.max(hurt, event.light ? 0.36 : 1);
          txt(hitLoss, `${event.light ? '步兵扫射' : '机体受损'} −${event.damage ?? 16}%`);
          hitUntil = game.time + (__FORMATION__ ? 1.2 : 0.35);
        }
      }
    },
    update(game, paused, dt, aimInfo, reason, inset, markers) {
      symbols.draw(markers, aimInfo, game.mode === 'flight' || game.mode === 'observe', inset);
      updateMode(game, paused, reason);
      hurt = Math.max(0, hurt - dt * 2.3);
      damage.style.opacity = game.time < hitUntil ? hurt * 0.55 : 0;
      if (battlePower.hidden) return;
      const enemies = game.enemies.filter((enemy) => enemy.alive);
      const allies = game.allies.filter((ally) => ally.alive).length;
      txt(alliedPower, allies);
      txt(enemyPower, enemies.length);
      frontTrend.dataset.trend =
        game.lastFront > 0.002 ? 'advance' : game.lastFront < -0.002 ? 'retreat' : 'hold';
      const trends = { advance: '蓝军推进', retreat: '蓝军后撤', hold: '战线胶着' };
      txt(frontTrend, trends[frontTrend.dataset.trend]);
      const retreat = game.retreatRemaining;
      const retreatText = retreat == null ? '' : `距撤退 ${Math.ceil(retreat)} 秒`;
      const advance = Math.round(clamp(game.front * 100, 0, game.result?.victory ? 100 : 99));
      retreatWarning.hidden = !retreatText;
      txt(retreatWarning, retreatText);
      txt(progressLabel, `${advance}%`);
      percent(progress, advance);
      if (game.mode === 'observe') return;
      if (retreatText && !retreatAnnounced) notice('战线停滞 · 掩护蓝军推进', game.time, false);
      retreatAnnounced = Boolean(retreatText);
      updateAirWarning(game, enemies);
      battleView.hidden = !inset;
      if (inset) {
        battleView.style.left = `${inset.x}px`;
        battleView.style.top = `${inset.y}px`;
        battleView.style.width = `${inset.width}px`;
        battleView.style.height = `${inset.height}px`;
        txt(battleViewHit, `已压制 ${inset.count} 处火力`);
        battleViewFront.hidden = !inset.advancing;
      }
      if (game.time > toastAt) toast.className = 'toast';
      toast.classList.toggle(
        'with-inset',
        Boolean(inset) && toast.dataset.event === 'impact' && toast.classList.contains('good'),
      );
      const player = game.player;
      hitLoss.hidden = game.time >= hitUntil;
      txt(lifeLabel, player.life <= 18 ? '危急' : player.life <= (__FORMATION__ ? 70 : 42) ? '受损' : '机体');
      const fuel = (player.fuel / SORTIE_FUEL) * 100;
      const levels = [(player.ammo / CAPACITY) * 100, fuel, player.life];
      for (const [i, value] of [player.ammo, fuel, player.life].entries()) {
        const label = gauges[i];
        txt(label, Math.ceil(value));
        if (i === 2) percent(lifeBar, value);
        label.parentElement.dataset.level =
          levels[i] <= 18 ? 'critical' : levels[i] <= 42 ? 'warning' : 'normal';
      }
      if (player.life !== lastLife) {
        trace.classList.toggle('loss', player.life < lastLife);
        percent(trace, player.life);
        lastLife = player.life;
      }

      const height = Math.max(0, player.y - ground(player.x, player.z));
      const launching = player.launch < LAUNCH_TIME;
      const low = !launching && height < 21;
      const returning = player.departed && (player.ammo <= 3 || player.fuel <= 24 || player.life <= 40);
      const target = bombTarget(player);
      const covered = enemies.filter(
        (enemy) => distance(enemy.x, enemy.z, target.x, target.z) <= target.radius,
      ).length;
      lastThreat = activeThreat(enemies, game.front, target, lastThreat);
      let waypoint = { ...SUMMIT, label: '山顶旗位', type: 'summit' };
      if (returning) waypoint = { ...HOME, label: '航母', type: 'home' };
      else if (lastThreat) waypoint = { x: lastThreat.x, z: lastThreat.z, label: '前线敌军', type: 'enemy' };
      const touch = touchControl.matches;
      const climbHint = touch ? '按「升」抬高飞机' : '按 ↑ 爬升';
      const diveHint = touch ? '按「降」下降' : '按 ↓ 下降';

      let status = '压制前线敌军';
      let extra = '';
      if (launching) {
        status = '自动离舰';
        extra = touch ? '飞机持续前飞，左侧调速转向，右侧升降' : '飞机持续前飞，W / S 调速，A / D 压翼转向';
      } else if (player.edgeLimited) {
        status = '正在自动转回战区';
        extra = low ? `${climbHint}，避开地形` : '飞回战区后可手动转向';
      } else if (low) {
        status = '高度过低';
        extra = `${climbHint}，避开地形`;
      } else if (player.homeNudge > 0) {
        status = '再次出击';
        extra = '补给完成，飞回海岛支援';
      } else if (returning) {
        status = '返航补给';
        extra = player.y >= RESUPPLY_ALTITUDE ? `${diveHint}，再飞进航母光圈` : '飞进航母光圈自动补给';
      } else if (!lastThreat) {
        status = '掩护友军登顶';
        extra = '飞向山顶旗位';
      }
      txt(order, status);
      txt(sub, extra);
      sub.hidden = !extra;
      order.parentElement.dataset.tone = low || player.edgeLimited || returning ? 'warning' : 'normal';
      txt(speed, number(player.speed, 3));
      const bearing = ((degrees(player.yaw) % 360) + 360) % 360;
      txt(heading, `${number(Math.round(bearing) % 360, 3)}°`);
      symbols.heading(bearing);
      txt(altitude, number(height, 3));
      altitude.parentElement.dataset.low = String(low);

      navCue.dataset.target = waypoint.type;
      navCue.hidden =
        launching || player.edgeLimited || low || (!returning && covered > 0) || !airWarning.hidden;
      if (!navCue.hidden) {
        const range = distance(player.x, player.z, waypoint.x, waypoint.z);
        txt(routeInput, turnCue(player, waypoint, touch));
        txt(waypointLabel, `${waypoint.label} ${Math.round(range)} 米`);
        carrierDirection.hidden = returning || !player.departed || !needsResupply(player);
        if (!carrierDirection.hidden) {
          const direction = turnCue(player, HOME, true);
          txt(carrierDirection, `可补给 ${direction}`);
        }
      }
      if (!mapDetail.hidden && game.time >= nextMap) {
        drawMap(game, waypoint);
        nextMap = game.time + 0.105;
      }
      aimText.hidden = !aimInfo;
      if (!aimInfo) return;
      spread.hidden = !__FORMATION__;
      if (__FORMATION__) txt(spread, `散布半径 ${Math.round(target.radius)} 米`);
      const blocked = player.ammo <= 0 || player.cooldown > 0;
      let statusText = covered
        ? __FORMATION__
          ? `圈内 ${covered} 处`
          : `覆盖 ${covered} 处`
        : aimInfo.water
          ? '水面'
          : '圈内无敌军';
      let action = covered
        ? touch
          ? '点击投放'
          : '空格投放'
        : __FORMATION__
          ? '调整航向'
          : `${Math.round(target.radius)} m`;
      if (blocked) action = player.ammo <= 0 ? '弹药耗尽' : '投放冷却';
      txt(aimTitle, statusText);
      txt(aimDetail, action);
      aimText.dataset.state = blocked ? 'wait' : covered ? 'enemy' : 'clear';
      const narrow = innerWidth < 700 || innerHeight < 580;
      const r = aimInfo.radiusPixels;
      let x = aimInfo.x + r * 0.91,
        y = aimInfo.y + r * 0.45;
      const width = narrow ? 142 : Math.max(161, Math.min(258, innerHeight * 0.229, innerWidth * 0.144));
      const instrument = innerWidth * (innerWidth > 1050 ? 0.818 : 0.85) - Math.max(60, width * 0.41);
      if (!narrow) x = Math.min(x, instrument - width);
      if (narrow && innerWidth > innerHeight) x = aimInfo.x + Math.max(35, r * 0.91);
      const lowEdge = innerHeight - (touch ? 115 : 62);
      let align = 'right';
      if (
        x + width > innerWidth - 12 ||
        innerWidth / innerHeight < 1.2 ||
        x < aimInfo.x + 28 ||
        y > lowEdge
      ) {
        align = 'center';
        x = clamp(aimInfo.x, width * 0.5 + 8, innerWidth - width * 0.5 - 8);
        y = Math.min(
          innerWidth < innerHeight
            ? innerHeight - (touch ? Math.min(265, innerHeight * 0.36) : 145)
            : lowEdge,
          aimInfo.y + r * 0.85 + 15,
        );
        if (y < aimInfo.y + 24) y = aimInfo.y - r * 0.82 - 40;
      }
      aimText.style.left = `${x}px`;
      aimText.style.top = `${y}px`;
      aimText.dataset.align = align;
    },
  };
}

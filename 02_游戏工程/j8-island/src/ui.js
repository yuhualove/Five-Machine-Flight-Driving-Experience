import { HOME, SUMMIT, MAP_SCALE, CAPACITY, SORTIE_FUEL, LAUNCH_TIME, RESUPPLY_ALTITUDE,
  terrainHeight, ground, distance, clamp, course, bombTarget, needsResupply } from './sim.js';

const byId = (id) => document.getElementById(id);
const percent = (i,value) => { i.style.width = `${clamp(value,0,100)}%`; };
const txt = (i,value) => { if (i.textContent !== String(value)) i.textContent = value; };
const number = (i,count=2) => String(Math.round(i)).padStart(count,'0');
const degrees = angle => angle * 180 / Math.PI;

function tacticalMap() {
  const map = byId('map');
  const ctx = map.getContext('2d');
  const base = document.createElement('canvas');
  base.width = map.width;
  base.height = map.height;
  const b = base.getContext('2d');
  const rect = { x: -384 * MAP_SCALE, z: -242 * MAP_SCALE, width: 760 * MAP_SCALE, height: 626 * MAP_SCALE };
  const px = (x) => (x - rect.x) * map.width / rect.width;
  const pz = (z) => (z - rect.z) * map.height / rect.height;
  const fill = (color,x,y,width,height) => { ctx.fillStyle = color; ctx.fillRect(x,y,width,height); };
  b.fillStyle = '#122b38';
  b.fillRect(0,0,map.width,map.height);
  for (let py = 0; py < map.height; py += 2) {
    for (let screenX = 0; screenX < map.width; screenX += 2) {
      const h = terrainHeight(rect.x + screenX/map.width*rect.width,rect.z + py/map.height*rect.height);
      const color = h > 50 ? '#607164' : h > 34 ? '#4e685d' : h > 18 ? '#415f58' : h > 7 ? '#3c5b58' : h > .5 ? '#546854' : h > -3 ? '#254954' : null;
      if (color) {
        b.fillStyle = color;
        b.fillRect(screenX,py,2,2);
      }
    }
  }
  b.strokeStyle = '#a8cbd329';
  b.beginPath();
  for (let x = 22; x < map.width; x += 42) { b.moveTo(x,0); b.lineTo(x,map.height); }
  for (let y = 22; y < map.height; y += 42) { b.moveTo(0,y); b.lineTo(map.width,y); }
  b.stroke();
  b.fillStyle = '#b3e8e4';
  b.font = 'bold 19px sans-serif';
  b.textAlign = 'right';
  b.fillText('北 ↑',map.width-12,25);
  return function draw(game, waypoint) {
    ctx.drawImage(base,0,0);
    const x = clamp(px(game.player.x),12,map.width-12);
    const y = clamp(pz(game.player.z),12,map.height-12);
    if (game.player.departed && needsResupply(game.player)) {
      ctx.beginPath();
      ctx.ellipse(px(HOME.x),pz(HOME.z),HOME.radius*map.width/rect.width,HOME.radius*map.height/rect.height,0,0,2*Math.PI);
      ctx.strokeStyle = '#87e9e4ab';
      ctx.setLineDash([5,5]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(px(waypoint.x),pz(waypoint.z));
    ctx.strokeStyle = waypoint.type === 'home' ? '#a1eee5ac' : '#ffe5a5a6';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5,5]);
    ctx.stroke();
    ctx.setLineDash([]);
    fill('#bdcece',px(HOME.x)-6,pz(HOME.z)-26,12,52);
    fill('#405d65',px(HOME.x)-1,pz(HOME.z)-22,2,44);
    for (const [units,color] of [[game.allies,'#76e9f5'],[game.enemies,'#ff8164']]) {
      for (const unit of units) {
        if (!unit.alive) continue;
        const size = unit.kind === 'tank' ? 5.5 : 3.7;
        fill(color,px(unit.x)-size/2,pz(unit.z)-size/2,size,size);
      }
    }
    const summitX = px(SUMMIT.x), summitY = pz(SUMMIT.z);
    ctx.strokeStyle = '#ffda94';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(summitX,summitY-9);
    ctx.lineTo(summitX+9,summitY);
    ctx.lineTo(summitX,summitY+9);
    ctx.lineTo(summitX-9,summitY);
    ctx.closePath();
    ctx.stroke();
    if (waypoint.type === 'enemy') {
      ctx.beginPath();
      ctx.arc(px(waypoint.x),pz(waypoint.z),7,0,Math.PI*2);
      ctx.strokeStyle = '#ffc98a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(game.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0,-11);
    ctx.lineTo(7,8);
    ctx.lineTo(0,5);
    ctx.lineTo(-7,8);
    ctx.closePath();
    ctx.fillStyle = '#fcf3ce';
    ctx.shadowBlur = 5;
    ctx.shadowColor = '#172730';
    ctx.fill();
    ctx.restore();
  };
}

function activeThreat(enemies, front, target, previous) {
  const frontLine = enemies.filter(enemy => enemy.progress >= front-.1 && enemy.progress <= front+.23);
  const candidates = frontLine.length ? frontLine : enemies;
  let threat, best = Infinity;
  for (const candidate of candidates) {
    const cost = distance(target.x,target.z,candidate.x,candidate.z) +
      Math.abs(candidate.progress - front) * 130 - (candidate === previous ? 8 : 0);
    if (cost < best) {
      best = cost;
      threat = candidate;
    }
  }
  return threat;
}

function turnCue(player, waypoint, touch) {
  const angle = course(player.x,player.z,waypoint.x,waypoint.z) - player.yaw;
  const relative = Math.round(degrees(Math.atan2(Math.sin(angle),Math.cos(angle))));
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
  const navCue = byId('navigation-cue'), routeInput = byId('route-input'), waypointLabel = byId('waypoint');
  const carrierDirection = byId('carrier-direction'), speed = byId('speed'), heading = byId('heading');
  const airWarning = byId('air-warning'), airTime = byId('air-time'), airProgress = byId('air-progress');
  const airTitle = airWarning.querySelector('b');
  const battlePower = byId('battle-power'), alliedPower = byId('allied-power'), enemyPower = byId('enemy-power');
  const blueShare = byId('blue-share'), redShare = byId('red-share'), frontTrend = byId('front-trend');
  const order = byId('order'), sub = byId('order-sub'), altitude = byId('altitude');
  const mapToggle = byId('map-toggle'), mapDetail = byId('map-detail');
  const watch = byId('watch-pct'), watchBar = byId('watch-progress'), watchRetreat = byId('watch-retreat');
  const progressLabel = byId('progress-label'), progress = byId('progress');
  const retreatWarning = byId('retreat-warning');
  const aimText = byId('aim-text');
  const aimTitle = aimText.querySelector('b'), aimDetail = aimText.querySelector('span');
  const battleView = byId('battle-view'), battleViewHit = byId('battle-view-hit'), battleViewFront = byId('battle-view-front');
  const touchControl = matchMedia('(pointer: coarse)');
  const audioButtons = ['audio','intro-audio','pause-audio'].map(byId);
  const gauges = ['ammo','fuel','life'].map(name => [byId(name),byId(`${name}-bar`)]);
  const drawMap = tacticalMap();
  let lastMode, lastPaused = false, nextMap = 0, toastAt = 0, hurt = 0, airDuration = 1.5, lastThreat;
  let retreatAnnounced = false;
  mapToggle.addEventListener('click',() => {
    mapDetail.hidden = !mapDetail.hidden;
    mapToggle.setAttribute('aria-expanded',String(!mapDetail.hidden));
    nextMap = 0;
  });
  function buttons(handlers) {
    for (const [id,handler] of Object.entries(handlers)) byId(id).addEventListener('click',handler);
  }

  function updateMode(game, paused, reason) {
    document.body.classList.toggle('title',game.mode === 'title');
    document.body.classList.toggle('observer',game.mode === 'observe');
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
        result.dataset.outcome=data.victory?'win':'loss';
        txt(byId('outcome'),data.victory?'夺旗成功   /   VICTORY':'支援失利   /   DEFEAT');
        txt(byId('result-title'),data.victory?'山顶已夺取':'友军已撤离');
        txt(byId('debrief-tip'),data.victory
          ? '本局投放 '+game.shotsFired+' 枚航空弹，蓝军剩余 '+game.allies.filter(unit=>unit.alive).length+' 个单位。'
          : !game.shotsFired?'下次出击，先跟随方向提示，让金圈套住红军再投放。'
          : game.player.fuel===0?'留意燃油表。跟随返航提示，降低高度飞入航母光圈。'
          : game.player.dead?'保持离地高度。看到锁定虚线时，改变航向或高度避开来袭炮弹。'
          : '优先压制蓝军前方的红军。战线停滞 45 秒，友军将撤离。');
        const points=[...game.frontHistory,game.front];
        const path=points.map((v,i)=>(i?'L':'M')+(400*i/(points.length-1)).toFixed(1)+' '+(47-clamp(v,0,1)*46).toFixed(1)).join(' ');
        byId('history-line').setAttribute('d',path);
        byId('history-shade').setAttribute('d',path+' L400 48 H0 Z');
        txt(byId('final-front'),'最终 '+Math.round(clamp(game.front,0,1)*100)+'%');
        txt(byId('result-copy'),data.victory
          ? data.alive ? '蓝旗已升起。歼-8E 保持飞行，友军控制了山头。' : '歼-8E 已坠毁。地面部队继续推进，最终夺下山头。'
          : game.retreatRemaining === 0 ? '战线长时间未能推进，友军撤离了阵地。'
            : data.alive ? '歼-8E 保持飞行，友军未能压过防线。' : '歼-8E 已坠毁，友军撤离了阵地。');
        txt(byId('stat-sorties'),number(data.sorties));
        txt(byId('stat-removed'),number(data.removed));
        const seconds=Math.round(data.time);
        txt(byId('stat-time'),`${number(Math.floor(seconds/60))}:${number(seconds % 60)}`);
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
    txt(toast,message);
    toast.className = good ? 'toast on good' : 'toast on';
    toast.dataset.event = type;
    toastAt = time + duration;
  }

  function updateAirWarning(game, enemies) {
    let remaining = Infinity, duration = airDuration, incoming = false;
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
        if (enemy.airCharge > 0) remaining = Math.min(remaining,enemy.airCharge);
      }
    }
    airWarning.hidden = !Number.isFinite(remaining);
    if (airWarning.hidden) return;
    txt(airTitle,incoming ? '敌弹来袭 · 改变航向或高度' : '对空火力锁定 · 改变航向或高度');
    txt(airTime,`${(Math.ceil(remaining*10)/10).toFixed(1)} 秒`);
    percent(airProgress,remaining / duration * 100);
  }

  return {
    buttons,
    reset() {
      nextMap = 0;
      toastAt = 0;
      hurt = 0;
      airDuration = 1.5;
      retreatAnnounced = false;
      lastThreat = undefined;
      txt(toast,'');
      toast.className = 'toast';
    },
    audioState(enabled) {
      for (const button of audioButtons) {
        txt(button, enabled ? '音效开' : '音效关');
        button.setAttribute('aria-pressed',String(enabled));
      }
    },
    watchSpeed(speed) { txt(byId('watch-speed'),`观战 ${speed} 倍速`); },
    events(events, game) {
      for (const event of events) {
        if (event.type === 'impact') {
          notice(event.removed
            ? `命中 · 清除 ${event.removed} 处火力`
            : event.y > .5 ? '落地 · 未压制火力' : '落点入海',
          game.time,Boolean(event.removed),3,'impact');
        }
        if (event.type === 'resupply') notice('补给完成 · 弹药、燃油和机体已恢复',game.time,true,4.4);
        if (event.type === 'airWarning') airDuration = event.seconds;
        if (event.type === 'airImpact') {
          notice(event.hit ? '敌弹命中 · 机体受损' : '已躲开 · 敌弹落空',game.time,!event.hit,2.2);
        }
        if (event.type === 'death') txt(byId('death-title'),event.cause);
        if (event.type === 'hurt') hurt = 1;
      }
    },
    update(game, paused, dt, aimInfo, reason, inset) {
      updateMode(game,paused,reason);
      hurt = Math.max(0,hurt - dt * 2.3);
      damage.style.opacity = hurt*.66;
      if (battlePower.hidden) return;
      const enemies = game.enemies.filter(enemy => enemy.alive);
      const allies = game.allies.filter(ally => ally.alive).length;
      const ratio = allies + enemies.length ? allies / (allies + enemies.length) * 100 : 50;
      txt(alliedPower,allies);
      txt(enemyPower,enemies.length);
      percent(blueShare,ratio);
      percent(redShare,100-ratio);
      frontTrend.dataset.trend = game.lastFront > .002 ? 'advance' : game.lastFront < -.002 ? 'retreat' : 'hold';
      const trends = { advance: '蓝军推进', retreat: '蓝军后撤', hold: '战线胶着' };
      txt(frontTrend,trends[frontTrend.dataset.trend]);
      const retreat = game.retreatRemaining;
      const retreatText = retreat == null ? '' : `距撤退 ${Math.ceil(retreat)} 秒`;
      const advance = Math.round(clamp(game.front*100,0,game.result?.victory ? 100 : 99));
      if (game.mode === 'observe') {
        txt(watch,`${advance}%`);
        percent(watchBar,advance);
        watchRetreat.hidden = !retreatText;
        txt(watchRetreat,retreatText);
        return;
      }
      retreatWarning.hidden = !retreatText;
      txt(retreatWarning,retreatText);
      if (retreatText && !retreatAnnounced) notice('战线停滞 · 掩护蓝军推进',game.time,false);
      retreatAnnounced = Boolean(retreatText);
      updateAirWarning(game,enemies);
      battleView.hidden = !inset;
      if (inset) {
        battleView.style.left = `${inset.x}px`;
        battleView.style.top = `${inset.y}px`;
        battleView.style.width = `${inset.width}px`;
        battleView.style.height = `${inset.height}px`;
        txt(battleViewHit,`已压制 ${inset.count} 处火力`);
        battleViewFront.hidden = !inset.advancing;
      }
      if (game.time > toastAt) toast.className = 'toast';
      toast.classList.toggle('with-inset',Boolean(inset) && toast.dataset.event === 'impact' && toast.classList.contains('good'));
      const player = game.player;
      const fuel = player.fuel / SORTIE_FUEL * 100;
      const gaugeValues = [[player.ammo,player.ammo/CAPACITY*100], [fuel,fuel], [player.life,player.life]];
      for (const [index,[value,level]] of gaugeValues.entries()) {
        const [label, bar] = gauges[index];
        txt(label,Math.ceil(value));
        percent(bar,level);
        label.parentElement.dataset.level = level <= 18 ? 'critical' : level <= 42 ? 'warning' : 'normal';
      }
      txt(progressLabel,`${advance}%`);
      percent(progress,advance);

      const height = Math.max(0,player.y - ground(player.x,player.z));
      const launching = player.launch < LAUNCH_TIME;
      const low = !launching && height < 21;
      const returning = player.departed && (player.ammo <= 3 || player.fuel <= 24 || player.life <= 40);
      const target = bombTarget(player);
      const covered = enemies.filter(enemy => distance(enemy.x,enemy.z,target.x,target.z) <= target.radius).length;
      lastThreat = activeThreat(enemies,game.front,target,lastThreat);
      let waypoint = { ...SUMMIT, label: '山顶旗位', type: 'summit' };
      if (returning) waypoint = { ...HOME, label: '航母', type: 'home' };
      else if (lastThreat) waypoint = { x: lastThreat.x, z: lastThreat.z, label: '前线敌军', type: 'enemy' };
      const touch = touchControl.matches;
      const climbHint = touch ? '按「升」抬高飞机' : '按 ↑ 爬升';
      const diveHint = touch ? '按「降」下降' : '按 ↓ 下降';
      const fireHint = touch ? '点「投放」' : '按空格投放';
      let status = '压制前线敌军';
      let extra = `圈住红色敌军时，${fireHint}`;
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
      txt(order,status);
      txt(sub,extra);
      order.parentElement.dataset.tone = low || player.edgeLimited || returning ? 'warning' : 'normal';
      txt(speed,Math.round(player.speed));
      txt(heading,`${number((Math.round(degrees(player.yaw)) + 360) % 360,3)}°`);
      txt(altitude,number(height));
      altitude.parentElement.dataset.low = String(low);

      navCue.dataset.target = waypoint.type;
      navCue.hidden = launching || player.edgeLimited;
      if (!navCue.hidden) {
        const inRange = waypoint.type === 'enemy' && covered > 0;
        const range = distance(player.x,player.z,waypoint.x,waypoint.z);
        txt(routeInput,inRange ? '已对准' : turnCue(player,waypoint,touch));
        txt(waypointLabel,inRange ? '前线敌军' : `${waypoint.label} ${Math.round(range)} 米`);
        carrierDirection.hidden = returning || !player.departed;
        if (!carrierDirection.hidden) {
          const canResupply = needsResupply(player);
          const direction = turnCue(player,HOME,true);
          txt(carrierDirection,`${canResupply ? '可补给' : '航母'} ${direction}`);
        }
      }
      if (!mapDetail.hidden && game.time >= nextMap) {
        drawMap(game,waypoint);
        nextMap = game.time + .105;
      }
      aimText.hidden = !aimInfo || aimInfo.y < 117 || aimInfo.y > innerHeight-88;
      if (!aimText.hidden) {
        const radiusX = aimInfo.radiusPixels ?? target.radius * 3.1;
        const radiusY = radiusX * .55;
        const offset = radiusX*.67;
        const labelWidth = covered ? 152 : aimInfo.water ? 108 : 142;
        let align = 'right', labelX = aimInfo.x + offset, labelY = aimInfo.y + radiusY*.78 + 4;
        if (labelX + labelWidth > innerWidth - 13) {
          align = 'left';
          labelX = aimInfo.x - offset;
          if (labelX - labelWidth < 13) {
            align = 'center';
            labelX = clamp(aimInfo.x,89,innerWidth-89);
            labelY = aimInfo.y + radiusY + 4;
          }
        }
        aimText.style.left = `${labelX}px`;
        aimText.style.top = `${labelY}px`;
        aimText.dataset.align = align;
        aimText.dataset.state = covered ? 'enemy' : aimInfo.water ? 'water' : 'clear';
        txt(aimTitle,`半径 ${Math.round(target.radius)} 米`);
        let detail = aimInfo.water ? '水面' : '圈内无敌军';
        if (covered) detail = `圈内敌军 ${covered} 处`;
        if (player.ammo <= 0) detail = '弹药耗尽';
        txt(aimDetail,detail);
      }
    },
  };
}

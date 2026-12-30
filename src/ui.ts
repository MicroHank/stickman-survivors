import { BOSS_MAP } from './data/enemies';
import { STAGES } from './data/stages';
import { STARTER_WEAPON_IDS, WEAPON_MAP } from './data/weapons';
import type { SurvivorEngine } from './engine';
import { META_UPGRADES } from './meta';
import type { HudSnapshot, StageId, WeaponId } from './types';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class GameUI {
  private root: HTMLElement;
  private engine: SurvivorEngine;
  private selectedStage: StageId = 'notebook';
  private selectedStarter: WeaponId = 'pencil';
  private lastPhase: HudSnapshot['phase'] | null = null;
  private shopNotice = '';
  private confirmMode: 'none' | 'refund' | 'reset' = 'none';

  private hudLayer!: HTMLElement;
  private xpFill!: HTMLElement;
  private levelBadge!: HTMLElement;
  private timerEl!: HTMLElement;
  private killsEl!: HTMLElement;
  private coinsEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private hpFill!: HTMLElement;
  private hpText!: HTMLElement;
  private passiveRow!: HTMLElement;
  private bossBanner!: HTMLElement;
  private bossWarn!: HTMLElement;
  private bossName!: HTMLElement;
  private bossHpFill!: HTMLElement;
  private bossHpText!: HTMLElement;
  private weaponDock!: HTMLElement;
  private dashBtn!: HTMLButtonElement;
  private dashOverlay!: HTMLElement;
  private dashLabel!: HTMLElement;
  private modalLayer!: HTMLElement;
  private weaponSlotKey = '';
  private passiveKey = '';

  constructor(root: HTMLElement, engine: SurvivorEngine) {
    this.root = root;
    this.engine = engine;
    this.buildDom();
  }

  private buildDom(): void {
    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'hud-layer';
    this.hudLayer.hidden = true;

    this.hudLayer.innerHTML = `
      <div class="hud-top-xp"><div class="hud-xp-fill"></div></div>
      <div class="hud-topbar">
        <div class="hud-left-cluster">
          <span class="hud-pill hud-level">LV.1</span>
          <div class="hud-hp-wrap">
            <div class="hud-hp-fill"></div>
            <span class="hud-hp-text">HP 120 / 120</span>
          </div>
        </div>
        <div class="hud-center-cluster">
          <span class="hud-pill hud-timer">00:00 / 05:00</span>
          <span class="hud-pill hud-kills">💀 0</span>
          <span class="hud-pill hud-coins">🪙 0</span>
        </div>
        <div class="hud-right-cluster">
          <button type="button" class="hud-btn hud-mute">🔊</button>
          <button type="button" class="hud-btn hud-pause">⏸</button>
        </div>
      </div>
      <div class="hud-passive-row"></div>
      <div class="hud-boss-warn" hidden></div>
      <div class="hud-boss-bar" hidden>
        <div class="hud-boss-name"></div>
        <div class="hud-boss-track"><div class="hud-boss-fill"></div></div>
        <div class="hud-boss-hp-text"></div>
      </div>
      <div class="hud-weapon-dock"></div>
      <button type="button" class="hud-dash-btn ready" aria-label="滑行技能">
        <div class="dash-cd-overlay"></div>
        <span class="dash-icon">💨</span>
        <span class="dash-label">滑行</span>
        <span class="dash-key">SPACE</span>
      </button>
    `;

    this.xpFill = this.hudLayer.querySelector('.hud-xp-fill')!;
    this.levelBadge = this.hudLayer.querySelector('.hud-level')!;
    this.timerEl = this.hudLayer.querySelector('.hud-timer')!;
    this.killsEl = this.hudLayer.querySelector('.hud-kills')!;
    this.coinsEl = this.hudLayer.querySelector('.hud-coins')!;
    this.muteBtn = this.hudLayer.querySelector('.hud-mute')!;
    this.hpFill = this.hudLayer.querySelector('.hud-hp-fill')!;
    this.hpText = this.hudLayer.querySelector('.hud-hp-text')!;
    this.passiveRow = this.hudLayer.querySelector('.hud-passive-row')!;
    this.bossWarn = this.hudLayer.querySelector('.hud-boss-warn')!;
    this.bossBanner = this.hudLayer.querySelector('.hud-boss-bar')!;
    this.bossName = this.hudLayer.querySelector('.hud-boss-name')!;
    this.bossHpFill = this.hudLayer.querySelector('.hud-boss-fill')!;
    this.bossHpText = this.hudLayer.querySelector('.hud-boss-hp-text')!;
    this.weaponDock = this.hudLayer.querySelector('.hud-weapon-dock')!;
    this.dashBtn = this.hudLayer.querySelector('.hud-dash-btn')!;
    this.dashOverlay = this.hudLayer.querySelector('.dash-cd-overlay')!;
    this.dashLabel = this.hudLayer.querySelector('.dash-label')!;

    this.dashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.triggerDash();
    });

    this.muteBtn.addEventListener('click', () => this.engine.toggleMute());
    this.hudLayer.querySelector('.hud-pause')!.addEventListener('click', () => {
      this.engine.togglePause();
    });

    this.modalLayer = document.createElement('div');
    this.modalLayer.className = 'modal-layer';
    this.root.append(this.hudLayer, this.modalLayer);
  }

  public update(snap: HudSnapshot): void {
    const inGame = snap.phase !== 'menu' && snap.phase !== 'shop';
    this.hudLayer.hidden = !inGame;
    this.muteBtn.textContent = snap.muted ? '🔇' : '🔊';

    if (inGame) {
      const xpPct = Math.min(100, (snap.player.xp / Math.max(1, snap.player.xpToNext)) * 100);
      this.xpFill.style.width = `${xpPct.toFixed(1)}%`;
      this.levelBadge.textContent = `LV.${snap.player.level}`;
      this.timerEl.textContent = snap.finalBossSpawned
        ? `👑 魔王戰 ${formatTime(snap.elapsed)}`
        : `⏱ ${formatTime(snap.elapsed)} / ${formatTime(snap.stage.durationSec)}`;
      this.killsEl.textContent = `💀 ${snap.player.kills}`;
      this.coinsEl.textContent = `🪙 ${snap.player.runCoins}`;

      const hpPct = Math.min(100, Math.max(0, (snap.player.hp / Math.max(1, snap.player.maxHp)) * 100));
      this.hpFill.style.width = `${hpPct.toFixed(1)}%`;
      this.hpFill.className = `hud-hp-fill ${hpPct < 28 ? 'low' : hpPct < 55 ? 'mid' : ''}`;
      this.hpText.textContent = `HP ${snap.player.hp} / ${snap.player.maxHp}`;

      if (snap.bossWarning.active) {
        this.bossWarn.hidden = false;
        this.bossWarn.textContent = snap.bossWarning.isStageBoss
          ? `👑 關卡最終魔王降臨：${snap.bossWarning.name}（${snap.bossWarning.timeLeft.toFixed(1)}s）`
          : `🚨 菁英 Boss 來襲：${snap.bossWarning.name}（${snap.bossWarning.timeLeft.toFixed(1)}s）`;
      } else {
        this.bossWarn.hidden = true;
      }

      if (snap.activeBoss) {
        this.bossBanner.hidden = false;
        this.bossName.textContent = `${snap.activeBoss.isStageBoss ? '👑 ' : '⚠️ '}${snap.activeBoss.name} · ${snap.activeBoss.title}`;
        this.bossHpFill.style.width = `${Math.max(0, (snap.activeBoss.hp / snap.activeBoss.maxHp) * 100).toFixed(1)}%`;
        this.bossHpFill.style.background = snap.activeBoss.color;
        this.bossHpText.textContent = `${snap.activeBoss.hp} / ${snap.activeBoss.maxHp}`;
      } else {
        this.bossBanner.hidden = true;
      }

      const pKey = snap.passives.map((p) => `${p.id}:${p.level}`).join(',');
      if (pKey !== this.passiveKey) {
        this.passiveKey = pKey;
        this.passiveRow.innerHTML = snap.passives
          .map((p) => `<span class="hud-passive-chip" title="${p.name}">${p.icon} Lv.${p.level}</span>`)
          .join('');
      }

      const wKey = snap.weapons.map((w) => `${w.id}:${w.level}`).join(',');
      if (wKey !== this.weaponSlotKey) {
        this.weaponSlotKey = wKey;
        this.weaponDock.innerHTML = snap.weapons
          .map(
            (w) => `
            <div class="w-slot" data-wid="${w.id}">
              <div class="w-cd-overlay"></div>
              <div class="w-icon">${w.icon}</div>
              <div class="w-lv">L${w.level}</div>
              <div class="w-cd-text"></div>
            </div>`
          )
          .join('');
      }

      for (const w of snap.weapons) {
        const slotEl = this.weaponDock.querySelector(`.w-slot[data-wid="${w.id}"]`) as HTMLElement | null;
        if (!slotEl) continue;
        const overlay = slotEl.querySelector('.w-cd-overlay') as HTMLElement;
        const cdText = slotEl.querySelector('.w-cd-text') as HTMLElement;
        const isActiveOrbit = w.id === 'eraser' && w.activeTimer > 0;
        slotEl.classList.toggle('active-orbit', isActiveOrbit);
        slotEl.classList.toggle('flash', w.flashTimer > 0);
        if (isActiveOrbit) {
          overlay.style.height = '0%';
          cdText.textContent = `${w.activeTimer.toFixed(1)}s`;
          cdText.className = 'w-cd-text on';
        } else {
          const ratio = Math.min(1, Math.max(0, w.cooldownTimer / Math.max(0.01, w.maxCooldown)));
          overlay.style.height = `${(ratio * 100).toFixed(0)}%`;
          cdText.textContent = w.cooldownTimer > 0.05 ? `${w.cooldownTimer.toFixed(1)}s` : '就緒';
          cdText.className = 'w-cd-text';
        }
      }

      // Sync Dash button cooldown
      const d = snap.dash;
      this.dashBtn.classList.toggle('dashing', d.active);
      this.dashBtn.classList.toggle('ready', !d.active && d.cooldown <= 0.05);
      this.dashBtn.classList.toggle('cooling', !d.active && d.cooldown > 0.05);
      if (d.active) {
        this.dashOverlay.style.height = '0%';
        this.dashLabel.textContent = '滑行中';
      } else if (d.cooldown > 0.05) {
        const pct = Math.min(100, (d.cooldown / Math.max(0.1, d.maxCooldown)) * 100);
        this.dashOverlay.style.height = `${pct.toFixed(0)}%`;
        this.dashLabel.textContent = `${d.cooldown.toFixed(1)}s`;
      } else {
        this.dashOverlay.style.height = '0%';
        this.dashLabel.textContent = '滑行';
      }
    }

    if (snap.phase !== this.lastPhase) {
      this.lastPhase = snap.phase;
      if (snap.phase !== 'shop') {
        this.confirmMode = 'none';
        this.shopNotice = '';
      }
      this.renderModal(snap);
    } else if (snap.phase === 'shop') {
      this.renderModal(snap);
    }
  }

  private renderModal(snap: HudSnapshot): void {
    this.modalLayer.innerHTML = '';
    if (snap.phase === 'playing') {
      this.modalLayer.hidden = true;
      return;
    }
    this.modalLayer.hidden = false;

    if (snap.phase === 'menu') {
      this.renderMenuModal(snap);
    } else if (snap.phase === 'shop') {
      this.renderShopModal(snap);
    } else if (snap.phase === 'levelup') {
      this.renderLevelUpModal(snap);
    } else if (snap.phase === 'paused') {
      this.renderPauseModal(snap);
    } else if (snap.phase === 'victory' || snap.phase === 'gameover') {
      this.renderSettlementModal(snap);
    }
  }

  private renderMenuModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card wide menu-scroll';

    const stagesHtml = STAGES.map((st) => {
      const cleared = snap.meta.clearedStages.includes(st.id);
      const stars = '★'.repeat(st.difficulty) + '☆'.repeat(4 - st.difficulty);
      const bossName = BOSS_MAP[st.finalBoss].name;
      return `
        <button type="button" class="stage-card ${this.selectedStage === st.id ? 'selected' : ''} ${cleared ? 'cleared' : ''}" data-stage="${st.id}">
          <div class="stage-top">
            <span class="stage-title">${st.icon} ${st.name}</span>
            <span class="stage-time">${Math.round(st.durationSec / 60)} 分鐘</span>
          </div>
          <div class="stage-meta">
            <span class="stage-stars">${stars}</span>
            <span class="stage-reward">+${st.clearCoinBonus} 🪙</span>
          </div>
          <div class="stage-boss">👑 魔王：${bossName}</div>
          ${cleared ? '<div class="stage-clear-badge">✓ 已通關</div>' : ''}
        </button>`;
    }).join('');

    const starterHtml = STARTER_WEAPON_IDS.map((id) => {
      const w = WEAPON_MAP[id];
      return `
        <button type="button" class="starter-btn ${this.selectedStarter === id ? 'selected' : ''}" data-id="${id}">
          <span class="starter-icon">${w.icon}</span>
          <span class="starter-name">${w.name}</span>
          <span class="starter-cd">${w.role} · ${w.levels[0].cooldown}s</span>
        </button>`;
    }).join('');

    card.innerHTML = `
      <div class="menu-header-bar">
        <span class="wallet-pill">🪙 文具幣：${snap.meta.coins}</span>
        <div class="menu-header-actions">
          <button type="button" class="secondary-sm-btn bgm-toggle-btn">${snap.bgmMuted ? '🎵 音樂：關' : '🎵 音樂：開'}</button>
          <button type="button" class="shop-open-btn">🛒 局外強化商店</button>
        </div>
      </div>
      <h1>✏️ 火柴人倖存者</h1>
      <p class="menu-sub">10 種平衡文具武器 × 4 大主題關卡（5～10 分鐘）× 永久角色成長！</p>
      <div class="section-label">選擇關卡（每個關卡皆有專屬魔王）</div>
      <div class="stage-grid">${stagesHtml}</div>
      <div class="section-label">選擇初始武器（局內可裝備最多 6 把）</div>
      <div class="starter-grid-4">${starterHtml}</div>
      <button type="button" class="primary-btn start-btn">🚀 開始挑戰</button>
      <div class="controls-tip">⌨️ WASD / 方向鍵移動 · Space 滑行 · 📱 左下搖桿 / 右下滑行 · ⏸ Esc 暫停</div>
    `;

    card.querySelector('.bgm-toggle-btn')!.addEventListener('click', (e) => {
      this.engine.toggleBgm();
      const btn = e.currentTarget as HTMLButtonElement;
      btn.textContent = this.engine.audio.isBgmMuted() ? '🎵 音樂：關' : '🎵 音樂：開';
    });
    card.querySelector('.shop-open-btn')!.addEventListener('click', () => this.engine.openShop());

    card.querySelectorAll('.stage-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-stage') as StageId;
        this.selectedStage = sid;
        this.engine.previewStage(sid);
        card.querySelectorAll('.stage-card').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });

    card.querySelectorAll('.starter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedStarter = btn.getAttribute('data-id') as WeaponId;
        card.querySelectorAll('.starter-btn').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });

    card.querySelector('.start-btn')!.addEventListener('click', () => {
      this.engine.startNewGame(this.selectedStage, this.selectedStarter);
    });

    this.modalLayer.appendChild(card);
  }

  private renderShopModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card wide menu-scroll';
    const spent = this.engine.meta.getTotalSpent();

    const itemsHtml = META_UPGRADES.map((m) => {
      const lv = snap.meta.upgrades[m.id];
      const maxed = lv >= m.maxLevel;
      const cost = maxed ? 0 : this.engine.meta.getUpgradeCost(m.id);
      const canBuy = !maxed && snap.meta.coins >= cost;
      const pct = (lv / m.maxLevel) * 100;
      return `
        <div class="meta-item">
          <div class="meta-item-head">
            <span class="meta-icon">${m.icon}</span>
            <div class="meta-info">
              <div class="meta-name">${m.name} <span class="meta-lv">Lv.${lv}/${m.maxLevel}</span></div>
              <div class="meta-desc">${m.perLevelDesc}（目前：${m.formatTotal(lv)}）</div>
            </div>
          </div>
          <div class="meta-bar"><div class="meta-bar-fill" style="width:${pct}%;background:${m.color}"></div></div>
          <button type="button" class="meta-buy-btn ${maxed ? 'max' : ''}" data-buy="${m.id}" ${canBuy ? '' : 'disabled'}>
            ${maxed ? '已滿級' : `升級 ${cost} 🪙`}
          </button>
        </div>`;
    }).join('');

    let confirmHtml = '';
    if (this.confirmMode === 'refund') {
      confirmHtml = `
        <div class="confirm-bar warn">
          <span>確定退回全部已升級項目？將返還 <strong>${spent} 🪙</strong></span>
          <div>
            <button type="button" class="danger-sm-btn confirm-yes">確定退回</button>
            <button type="button" class="secondary-sm-btn confirm-no">取消</button>
          </div>
        </div>`;
    } else if (this.confirmMode === 'reset') {
      confirmHtml = `
        <div class="confirm-bar danger">
          <span>確定清空全部存檔（金幣、強化、通關紀錄與統計）？此操作無法復原！</span>
          <div>
            <button type="button" class="danger-sm-btn confirm-yes">確定全部重置</button>
            <button type="button" class="secondary-sm-btn confirm-no">取消</button>
          </div>
        </div>`;
    }

    card.innerHTML = `
      <div class="menu-header-bar">
        <span class="wallet-pill">🪙 現有文具幣：${snap.meta.coins}</span>
        <button type="button" class="secondary-sm-btn back-home-btn">← 返回選單</button>
      </div>
      <h2>🛒 局外強化商店</h2>
      <div class="meta-stats-strip">
        <span>累計擊殺：<strong>${snap.meta.totalKills}</strong></span>
        <span>擊破魔王：<strong>${snap.meta.totalBosses}</strong></span>
        <span>通關關卡：<strong>${snap.meta.clearedStages.length} / ${STAGES.length}</strong></span>
      </div>
      ${this.shopNotice ? `<div class="shop-notice">${this.shopNotice}</div>` : ''}
      <div class="meta-grid">${itemsHtml}</div>
      ${confirmHtml}
      <div class="reset-row">
        <button type="button" class="secondary-sm-btn refund-btn" ${spent > 0 ? '' : 'disabled'}>♻️ 重配點數（退回 ${spent} 🪙）</button>
        <button type="button" class="danger-sm-btn hard-reset-btn">🗑️ 全部重置存檔</button>
      </div>
    `;

    card.querySelector('.back-home-btn')!.addEventListener('click', () => this.engine.returnToMenu());

    card.querySelectorAll('.meta-buy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-buy') as (typeof META_UPGRADES)[number]['id'];
        if (this.engine.buyMetaUpgrade(id)) {
          this.shopNotice = '✅ 強化完成！下一場戰局立即生效。';
          this.confirmMode = 'none';
        }
      });
    });

    card.querySelector('.refund-btn')?.addEventListener('click', () => {
      this.confirmMode = 'refund';
      this.renderModal(snap);
    });
    card.querySelector('.hard-reset-btn')?.addEventListener('click', () => {
      this.confirmMode = 'reset';
      this.renderModal(snap);
    });
    card.querySelector('.confirm-no')?.addEventListener('click', () => {
      this.confirmMode = 'none';
      this.renderModal(snap);
    });
    card.querySelector('.confirm-yes')?.addEventListener('click', () => {
      if (this.confirmMode === 'refund') {
        const r = this.engine.refundMetaUpgrades();
        this.shopNotice = `♻️ 已全數退回 ${r} 🪙，請自由重新配點！`;
      } else if (this.confirmMode === 'reset') {
        this.engine.hardResetMeta();
        this.shopNotice = '🗑️ 已全部重置存檔，現在是全新的開始！';
      }
      this.confirmMode = 'none';
    });

    this.modalLayer.appendChild(card);
  }

  private renderLevelUpModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card wide';
    card.innerHTML = `
      <div class="menu-badge levelup">🎉 LEVEL UP! LV.${snap.player.level}</div>
      <h2>選擇一項強化（可按 1 / 2 / 3）</h2>
      <div class="upgrade-grid">
        ${snap.levelUpChoices
          .map(
            (c, idx) => `
            <button type="button" class="upgrade-card" data-idx="${idx}" style="--accent:${c.accent}">
              <div class="up-top">
                <span class="up-key">${idx + 1}</span>
                <span class="up-tag ${c.isNew ? 'new' : ''}">${c.isNew ? 'NEW' : `LV.${c.currentLevel} → ${c.nextLevel}`}</span>
              </div>
              <div class="up-icon">${c.icon}</div>
              <div class="up-name">${c.name}</div>
              <div class="up-cat">${c.category === 'weapon' ? '文具武器' : '被動數值'}</div>
              <div class="up-desc">${c.desc}</div>
            </button>`
          )
          .join('')}
      </div>
    `;
    card.querySelectorAll('.upgrade-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.selectUpgrade(Number(btn.getAttribute('data-idx')));
      });
    });
    this.modalLayer.appendChild(card);
  }

  private renderPauseModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card';
    card.innerHTML = `
      <h2>⏸ 遊戲暫停 · ${snap.stage.icon} ${snap.stage.name}</h2>
      <div class="stat-summary">
        <div><span>進度時間</span><strong>${formatTime(snap.elapsed)} / ${formatTime(snap.stage.durationSec)}</strong></div>
        <div><span>目前等級</span><strong>LV.${snap.player.level}</strong></div>
        <div><span>傷害倍率</span><strong>${Math.round(snap.stats.damageMult * 100)}%</strong></div>
        <div><span>冷卻倍率</span><strong>${Math.round(snap.stats.cooldownMult * 100)}%</strong></div>
        <div><span>移動速度</span><strong>${Math.round(snap.stats.moveSpeed)}</strong></div>
        <div><span>減傷 / 回血</span><strong>-${snap.stats.armorFlat.toFixed(1)} / +${snap.stats.regenPerSec.toFixed(1)}/s</strong></div>
      </div>
      <div class="btn-row">
        <button type="button" class="primary-btn resume-btn">▶ 繼續戰鬥</button>
        <button type="button" class="secondary-btn bgm-pause-btn">${snap.bgmMuted ? '🎵 音樂：關' : '🎵 音樂：開'}</button>
        <button type="button" class="secondary-btn restart-btn">🔁 重玩本關</button>
        <button type="button" class="secondary-btn home-btn">🏠 回首頁</button>
      </div>
    `;
    card.querySelector('.resume-btn')!.addEventListener('click', () => this.engine.togglePause());
    card.querySelector('.bgm-pause-btn')!.addEventListener('click', (e) => {
      this.engine.toggleBgm();
      const btn = e.currentTarget as HTMLButtonElement;
      btn.textContent = this.engine.audio.isBgmMuted() ? '🎵 音樂：關' : '🎵 音樂：開';
    });
    card.querySelector('.restart-btn')!.addEventListener('click', () =>
      this.engine.startNewGame(snap.stage.id, this.selectedStarter)
    );
    card.querySelector('.home-btn')!.addEventListener('click', () => this.engine.returnToMenu());
    this.modalLayer.appendChild(card);
  }

  private renderSettlementModal(snap: HudSnapshot): void {
    const s = snap.settlement;
    const victory = snap.phase === 'victory';
    const card = document.createElement('div');
    card.className = 'menu-card wide menu-scroll';

    const buildHtml = [
      ...snap.weapons.map((w) => `<span class="build-chip">${w.icon} ${w.name} L${w.level}</span>`),
      ...snap.passives.map((p) => `<span class="build-chip passive">${p.icon} ${p.name} L${p.level}</span>`),
    ].join('');

    card.innerHTML = `
      <div class="menu-badge ${victory ? 'victory' : 'danger'}">
        ${victory ? `🏆 關卡制霸！${s?.isFirstClear ? '首次通關' : ''}` : '💀 紙張破洞了…'}
      </div>
      <h2>${victory ? `🎉 征服「${snap.stage.name}」` : `挑戰結束：${snap.stage.name}`}</h2>
      <div class="stat-summary">
        <div><span>存活時間</span><strong>${formatTime(snap.elapsed)}</strong></div>
        <div><span>最高等級</span><strong>LV.${snap.player.level}</strong></div>
        <div><span>擊殺怪物</span><strong>${snap.player.kills}</strong></div>
        <div><span>擊破魔王</span><strong>${snap.player.bossesKilled}</strong></div>
      </div>
      ${
        s
          ? `<div class="settlement-box">
              <div class="settle-title">🪙 本場文具幣結算</div>
              <div class="settle-grid">
                <span>場內拾取</span><strong>+${s.coinsCollected}</strong>
                <span>擊殺獎勵</span><strong>+${s.killBonus}</strong>
                <span>存活獎勵</span><strong>+${s.timeBonus}</strong>
                <span>魔王獎勵</span><strong>+${s.bossBonus}</strong>
                ${s.clearBonus > 0 ? `<span>通關大賞</span><strong>+${s.clearBonus}</strong>` : ''}
              </div>
              <div class="settle-total">合計獲得：<strong>+${s.totalEarned} 🪙</strong>（持有總額：${snap.meta.coins} 🪙）</div>
            </div>`
          : ''
      }
      <div class="build-row">${buildHtml}</div>
      <div class="btn-row">
        <button type="button" class="primary-btn shop-btn">🛒 前往局外強化</button>
        <button type="button" class="secondary-btn replay-btn">🔁 再挑戰本關</button>
        <button type="button" class="secondary-btn home-btn">🏠 回首頁選關</button>
      </div>
    `;
    card.querySelector('.shop-btn')!.addEventListener('click', () => this.engine.openShop());
    card.querySelector('.replay-btn')!.addEventListener('click', () =>
      this.engine.startNewGame(snap.stage.id, this.selectedStarter)
    );
    card.querySelector('.home-btn')!.addEventListener('click', () => this.engine.returnToMenu());
    this.modalLayer.appendChild(card);
  }
}

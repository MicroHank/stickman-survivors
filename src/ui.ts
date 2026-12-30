import { ACHIEVEMENTS, ACHIEVEMENT_MAP } from './data/achievements';
import { CHARACTERS, CHARACTER_MAP, HATS } from './data/characters';
import {
  ARROW_KEY_BINDINGS,
  CONTROL_ACTIONS,
  DEFAULT_KEY_BINDINGS,
  formatKeyCode,
  isForbiddenBindingCode,
} from './data/controls';
import { BOSS_MAP } from './data/enemies';
import {
  CHALLENGE_MODIFIERS,
  CHARACTER_ULTIMATES,
  getChallengeCoinBonusPct,
  PETS,
  SYNERGIES,
  SYNERGY_MAP,
} from './data/expansions';
import { getNextStage, getPrevStage, isStageUnlocked, STAGES } from './data/stages';
import { STARTER_WEAPON_IDS, WEAPON_MAP } from './data/weapons';
import type { SurvivorEngine } from './engine';
import { META_UPGRADES } from './meta';
import type {
  ChallengeModId,
  CharacterId,
  ControlAction,
  HatId,
  HudSnapshot,
  PetId,
  StageId,
  WeaponId,
} from './types';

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
  private selectedStarter: WeaponId = 'woodensword';
  private lastPhase: HudSnapshot['phase'] | null = null;
  private shopTab: 'upgrades' | 'characters' | 'achievements' = 'upgrades';
  private shopNotice = '';
  private confirmMode: 'none' | 'refund' | 'reset' = 'none';
  private chestSpinTimer: number | null = null;
  private listeningAction: ControlAction | null = null;
  private settingsNotice = '';
  private keyCaptureHandler: ((e: KeyboardEvent) => void) | null = null;
  private selectedMods: ChallengeModId[] = [];

  private hudLayer!: HTMLElement;
  private xpFill!: HTMLElement;
  private feverFill!: HTMLElement;
  private feverPill!: HTMLElement;
  private levelBadge!: HTMLElement;
  private timerEl!: HTMLElement;
  private killsEl!: HTMLElement;
  private coinsEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private hpFill!: HTMLElement;
  private hpText!: HTMLElement;
  private passiveRow!: HTMLElement;
  private eventBanner!: HTMLElement;
  private bossBanner!: HTMLElement;
  private bossWarn!: HTMLElement;
  private bossName!: HTMLElement;
  private bossHpFill!: HTMLElement;
  private bossHpText!: HTMLElement;
  private bossIntroEl!: HTMLElement;
  private achToast!: HTMLElement;
  private weaponDock!: HTMLElement;
  private dashBtn!: HTMLButtonElement;
  private dashOverlay!: HTMLElement;
  private dashLabel!: HTMLElement;
  private dashKeyEl!: HTMLElement;
  private jumpBtn!: HTMLButtonElement;
  private jumpOverlay!: HTMLElement;
  private jumpLabel!: HTMLElement;
  private jumpKeyEl!: HTMLElement;
  private ultBtn!: HTMLButtonElement;
  private ultOverlay!: HTMLElement;
  private ultIconEl!: HTMLElement;
  private ultLabel!: HTMLElement;
  private ultKeyEl!: HTMLElement;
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
      <div class="hud-top-fever"><div class="hud-fever-fill"></div></div>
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
          <span class="hud-pill hud-fever-pill" hidden>🔥 0</span>
        </div>
        <div class="hud-right-cluster">
          <button type="button" class="hud-btn hud-mute">🔊</button>
          <button type="button" class="hud-btn hud-pause">⏸</button>
        </div>
      </div>
      <div class="hud-passive-row"></div>
      <div class="hud-center-banners">
        <div class="hud-event-banner" hidden></div>
        <div class="hud-boss-warn" hidden></div>
        <div class="hud-boss-bar" hidden>
          <div class="hud-boss-name"></div>
          <div class="hud-boss-track"><div class="hud-boss-fill"></div></div>
          <div class="hud-boss-hp-text"></div>
        </div>
      </div>
      <div class="hud-boss-intro" hidden></div>
      <div class="hud-ach-toast" hidden></div>
      <div class="hud-weapon-dock"></div>
      <button type="button" class="hud-ult-btn ready" aria-label="角色大招">
        <div class="ult-cd-overlay"></div>
        <span class="dash-icon ult-icon">🌪️</span>
        <span class="dash-label ult-label">大招</span>
        <span class="dash-key ult-key">Q</span>
      </button>
      <button type="button" class="hud-jump-btn ready" aria-label="跳躍技能">
        <div class="jump-cd-overlay"></div>
        <span class="dash-icon">🦘</span>
        <span class="dash-label">跳躍</span>
        <span class="dash-key">SHIFT</span>
      </button>
      <button type="button" class="hud-dash-btn ready" aria-label="滑行技能">
        <div class="dash-cd-overlay"></div>
        <span class="dash-icon">💨</span>
        <span class="dash-label">滑行</span>
        <span class="dash-key">SPACE</span>
      </button>
    `;

    this.xpFill = this.hudLayer.querySelector('.hud-xp-fill')!;
    this.feverFill = this.hudLayer.querySelector('.hud-fever-fill')!;
    this.feverPill = this.hudLayer.querySelector('.hud-fever-pill')!;
    this.levelBadge = this.hudLayer.querySelector('.hud-level')!;
    this.timerEl = this.hudLayer.querySelector('.hud-timer')!;
    this.killsEl = this.hudLayer.querySelector('.hud-kills')!;
    this.coinsEl = this.hudLayer.querySelector('.hud-coins')!;
    this.muteBtn = this.hudLayer.querySelector('.hud-mute')!;
    this.hpFill = this.hudLayer.querySelector('.hud-hp-fill')!;
    this.hpText = this.hudLayer.querySelector('.hud-hp-text')!;
    this.passiveRow = this.hudLayer.querySelector('.hud-passive-row')!;
    this.eventBanner = this.hudLayer.querySelector('.hud-event-banner')!;
    this.bossWarn = this.hudLayer.querySelector('.hud-boss-warn')!;
    this.bossBanner = this.hudLayer.querySelector('.hud-boss-bar')!;
    this.bossName = this.hudLayer.querySelector('.hud-boss-name')!;
    this.bossHpFill = this.hudLayer.querySelector('.hud-boss-fill')!;
    this.bossHpText = this.hudLayer.querySelector('.hud-boss-hp-text')!;
    this.bossIntroEl = this.hudLayer.querySelector('.hud-boss-intro')!;
    this.achToast = this.hudLayer.querySelector('.hud-ach-toast')!;
    this.weaponDock = this.hudLayer.querySelector('.hud-weapon-dock')!;
    this.dashBtn = this.hudLayer.querySelector('.hud-dash-btn')!;
    this.dashOverlay = this.hudLayer.querySelector('.dash-cd-overlay')!;
    this.dashLabel = this.hudLayer.querySelector('.dash-label')!;
    this.dashKeyEl = this.dashBtn.querySelector('.dash-key')!;
    this.jumpBtn = this.hudLayer.querySelector('.hud-jump-btn')!;
    this.jumpOverlay = this.hudLayer.querySelector('.jump-cd-overlay')!;
    this.jumpLabel = this.jumpBtn.querySelector('.dash-label')!;
    this.jumpKeyEl = this.jumpBtn.querySelector('.dash-key')!;
    this.ultBtn = this.hudLayer.querySelector('.hud-ult-btn')!;
    this.ultOverlay = this.hudLayer.querySelector('.ult-cd-overlay')!;
    this.ultIconEl = this.hudLayer.querySelector('.ult-icon')!;
    this.ultLabel = this.hudLayer.querySelector('.ult-label')!;
    this.ultKeyEl = this.hudLayer.querySelector('.ult-key')!;

    this.ultBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.triggerUltimate();
    });

    this.jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.triggerJump();
    });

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

  private clearChestSpin(): void {
    if (this.chestSpinTimer !== null) {
      window.clearInterval(this.chestSpinTimer);
      this.chestSpinTimer = null;
    }
  }

  private stopKeyCapture(): void {
    if (this.keyCaptureHandler) {
      window.removeEventListener('keydown', this.keyCaptureHandler, true);
      this.keyCaptureHandler = null;
    }
    this.listeningAction = null;
  }

  public update(snap: HudSnapshot): void {
    const inGame =
      snap.phase !== 'menu' &&
      snap.phase !== 'shop' &&
      !(snap.phase === 'settings' && snap.settingsReturnPhase === 'menu');
    this.hudLayer.hidden = !inGame;
    this.muteBtn.textContent = snap.muted ? '🔇' : '🔊';
    this.dashKeyEl.textContent = formatKeyCode(snap.meta.keyBindings.dash);
    this.jumpKeyEl.textContent = formatKeyCode(snap.meta.keyBindings.jump);
    this.ultKeyEl.textContent = formatKeyCode(snap.meta.keyBindings.ultimate);

    if (inGame) {
      const xpPct = Math.min(100, (snap.player.xp / Math.max(1, snap.player.xpToNext)) * 100);
      this.xpFill.style.width = `${xpPct.toFixed(1)}%`;

      const fv = snap.fever;
      const fvPct = fv.active ? (fv.timeLeft / Math.max(0.1, fv.maxTime)) * 100 : fv.charge;
      this.feverFill.style.width = `${Math.min(100, Math.max(0, fvPct)).toFixed(1)}%`;
      this.feverFill.className = `hud-fever-fill ${fv.active ? 'active' : ''}`;
      if (fv.active) {
        this.feverPill.hidden = false;
        this.feverPill.className = 'hud-pill hud-fever-pill active';
        this.feverPill.textContent = `🔥 FEVER ${fv.timeLeft.toFixed(1)}s`;
      } else if (fv.combo >= 3) {
        this.feverPill.hidden = false;
        this.feverPill.className = 'hud-pill hud-fever-pill';
        this.feverPill.textContent = `⚡ ${fv.combo} 連擊`;
      } else {
        this.feverPill.hidden = true;
      }

      this.levelBadge.textContent = `LV.${snap.player.level}`;
      this.timerEl.textContent = snap.stage.isEndless
        ? `♾️ ${formatTime(snap.elapsed)}`
        : snap.finalBossSpawned
          ? `👑 魔王戰 ${formatTime(snap.elapsed)}`
          : `⏱ ${formatTime(snap.elapsed)} / ${formatTime(snap.stage.durationSec)}`;
      this.killsEl.textContent = `💀 ${snap.player.kills}`;
      this.coinsEl.textContent = `🪙 ${snap.player.runCoins}`;

      const hpPct = Math.min(100, Math.max(0, (snap.player.hp / Math.max(1, snap.player.maxHp)) * 100));
      this.hpFill.style.width = `${hpPct.toFixed(1)}%`;
      this.hpFill.className = `hud-hp-fill ${hpPct < 28 ? 'low' : hpPct < 55 ? 'mid' : ''}`;
      this.hpText.textContent = `HP ${snap.player.hp} / ${snap.player.maxHp}`;

      if (snap.campusEvent) {
        this.eventBanner.hidden = false;
        this.eventBanner.innerHTML = `<strong>${snap.campusEvent.title}</strong><span>${snap.campusEvent.subtitle}（${Math.ceil(snap.campusEvent.timeLeft)}s）</span>`;
      } else {
        this.eventBanner.hidden = true;
        this.eventBanner.innerHTML = '';
      }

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

      if (snap.bossIntro) {
        const bi = snap.bossIntro;
        this.bossIntroEl.hidden = false;
        this.bossIntroEl.style.setProperty('--boss-accent', bi.color);
        this.bossIntroEl.innerHTML = `
          <div class="bi-icon">${bi.icon}</div>
          <div class="bi-body">
            <div class="bi-tag">${bi.isStageBoss ? '👑 關卡最終魔王降臨' : '⚠️ 校園菁英來襲'}</div>
            <div class="bi-name">${bi.name} <span class="bi-weapon">⚔️ ${bi.weaponName}</span></div>
            <div class="bi-quote">${bi.introLine}</div>
          </div>`;
      } else {
        this.bossIntroEl.hidden = true;
        this.bossIntroEl.innerHTML = '';
      }

      if (snap.achievementToast) {
        this.achToast.hidden = false;
        this.achToast.innerHTML = `<span class="ach-toast-icon">${snap.achievementToast.icon}</span><div><div class="ach-toast-title">🏆 成就達成：${snap.achievementToast.name}</div><div class="ach-toast-sub">${snap.achievementToast.rewardText}</div></div>`;
      } else {
        this.achToast.hidden = true;
        this.achToast.innerHTML = '';
      }

      const pKey =
        snap.passives.map((p) => `${p.id}:${p.level}`).join(',') +
        '|' +
        snap.activeSynergies.join(',') +
        '|' +
        (snap.perfectDodgeCrit ? '1' : '0') +
        '|' +
        (snap.blackMarket ? 'bm' : '0');
      if (pKey !== this.passiveKey) {
        this.passiveKey = pKey;
        const pHtml = snap.passives
          .map((p) => `<span class="hud-passive-chip" title="${p.name}">${p.icon} Lv.${p.level}</span>`)
          .join('');
        const sHtml = snap.activeSynergies
          .map((sid) => {
            const sm = SYNERGY_MAP[sid];
            return `<span class="hud-passive-chip synergy-chip" title="${sm.desc}">${sm.icon} ${sm.name}</span>`;
          })
          .join('');
        const dodgeHtml = snap.perfectDodgeCrit
          ? '<span class="hud-passive-chip dodge-crit-chip">⚡ 必爆擊</span>'
          : '';
        const bmHtml = snap.blackMarket
          ? '<span class="hud-passive-chip bm-chip">🕶️ 黑市營業中</span>'
          : '';
        this.passiveRow.innerHTML = pHtml + sHtml + dodgeHtml + bmHtml;
      }

      const wKey = snap.weapons.map((w) => `${w.id}:${w.level}:${w.evolved ? 1 : 0}`).join(',');
      if (wKey !== this.weaponSlotKey) {
        this.weaponSlotKey = wKey;
        this.weaponDock.innerHTML = snap.weapons
          .map(
            (w) => `
            <div class="w-slot ${w.evolved ? 'evolved' : ''}" data-wid="${w.id}" title="${w.displayName}">
              <div class="w-cd-overlay"></div>
              <div class="w-icon">${w.displayIcon}</div>
              <div class="w-lv">${w.evolved ? '★MAX' : `L${w.level}`}</div>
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
        if (w.id === 'eraser' && w.evolved) {
          overlay.style.height = '0%';
          cdText.textContent = '常駐';
          cdText.className = 'w-cd-text on';
        } else if (isActiveOrbit) {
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

      const j = snap.jump;
      this.jumpBtn.classList.toggle('dashing', j.airborne);
      this.jumpBtn.classList.toggle('ready', !j.airborne && j.cooldown <= 0.05);
      this.jumpBtn.classList.toggle('cooling', !j.airborne && j.cooldown > 0.05);
      if (j.airborne) {
        this.jumpOverlay.style.height = '0%';
        this.jumpLabel.textContent = '跳躍中';
      } else if (j.cooldown > 0.05) {
        const pct = Math.min(100, (j.cooldown / Math.max(0.1, j.maxCooldown)) * 100);
        this.jumpOverlay.style.height = `${pct.toFixed(0)}%`;
        this.jumpLabel.textContent = `${j.cooldown.toFixed(1)}s`;
      } else {
        this.jumpOverlay.style.height = '0%';
        this.jumpLabel.textContent = '跳躍';
      }

      const u = snap.ultimate;
      this.ultIconEl.textContent = u.icon;
      this.ultBtn.classList.toggle('dashing', u.activeTimer > 0);
      this.ultBtn.classList.toggle('ready', u.activeTimer <= 0 && u.cooldown <= 0.05);
      this.ultBtn.classList.toggle('cooling', u.activeTimer <= 0 && u.cooldown > 0.05);
      if (u.activeTimer > 0) {
        this.ultOverlay.style.height = '0%';
        this.ultLabel.textContent = '施放中';
      } else if (u.cooldown > 0.05) {
        const pct = Math.min(100, (u.cooldown / Math.max(0.1, u.maxCooldown)) * 100);
        this.ultOverlay.style.height = `${pct.toFixed(0)}%`;
        this.ultLabel.textContent = `${Math.ceil(u.cooldown)}s`;
      } else {
        this.ultOverlay.style.height = '0%';
        this.ultLabel.textContent = '大招';
      }
    }

    if (snap.phase !== this.lastPhase) {
      this.clearChestSpin();
      this.stopKeyCapture();
      this.lastPhase = snap.phase;
      if (snap.phase !== 'shop') {
        this.confirmMode = 'none';
        this.shopNotice = '';
      }
      if (snap.phase !== 'settings') {
        this.settingsNotice = '';
      }
      this.renderModal(snap);
    } else if (snap.phase === 'shop') {
      this.renderModal(snap);
    }
  }

  private renderModal(snap: HudSnapshot): void {
    this.clearChestSpin();
    this.stopKeyCapture();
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
    } else if (snap.phase === 'settings') {
      this.renderSettingsModal(snap);
    } else if (snap.phase === 'levelup') {
      this.renderLevelUpModal(snap);
    } else if (snap.phase === 'chest') {
      this.renderChestModal(snap);
    } else if (snap.phase === 'paused') {
      this.renderPauseModal(snap);
    } else if (snap.phase === 'victory' || snap.phase === 'gameover') {
      this.renderSettlementModal(snap);
    }
  }

  private renderMenuModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card wide menu-scroll';
    const selChar = CHARACTER_MAP[snap.meta.selectedCharacter];

    const charsHtml = CHARACTERS.map((ch) => {
      const unlocked = snap.meta.unlockedCharacters.includes(ch.id);
      const selected = snap.meta.selectedCharacter === ch.id;
      return `
        <button type="button" class="char-mini-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-char="${ch.id}">
          <span class="char-mini-icon">${ch.icon}</span>
          <span class="char-mini-name">${ch.name}</span>
          <span class="char-mini-tag">${unlocked ? (selected ? '使用中' : '選擇') : `🔒 ${ch.cost}🪙`}</span>
        </button>`;
    }).join('');

    if (!isStageUnlocked(this.selectedStage, snap.meta.clearedStages)) {
      this.selectedStage = 'notebook';
      if (snap.stage.id !== 'notebook') {
        this.engine.previewStage('notebook');
      }
    }

    const clearedNormalCount = snap.meta.clearedStages.filter((id) => id !== 'endless').length;

    const stagesHtml = STAGES.map((st) => {
      const unlocked = isStageUnlocked(st.id, snap.meta.clearedStages);
      const prev = getPrevStage(st.id);
      const cleared = snap.meta.clearedStages.includes(st.id);
      const stars = '★'.repeat(st.difficulty) + '☆'.repeat(4 - st.difficulty);
      const bossName = BOSS_MAP[st.finalBoss].name;
      const rightLabel = st.isEndless
        ? '無限挑戰'
        : `${Math.round(st.durationSec / 60)} 分鐘`;
      const rewardLabel = !unlocked
        ? '🔒 未解鎖'
        : st.isEndless
          ? `最佳 ${formatTime(snap.meta.bestEndlessTime)}`
          : `+${st.clearCoinBonus} 🪙`;
      const bottomLine = !unlocked && prev
        ? `<div class="stage-lock-req">🔒 通關「${prev.icon} ${prev.name}」後解鎖</div>`
        : `<div class="stage-boss">${st.isEndless ? `最高擊殺 ${snap.meta.bestEndlessKills} · 全師長輪番登場` : `👑 魔王：${bossName}`}</div>`;
      return `
        <button type="button" class="stage-card ${unlocked && this.selectedStage === st.id ? 'selected' : ''} ${cleared ? 'cleared' : ''} ${unlocked ? '' : 'locked'} ${st.isEndless ? 'endless' : ''}" data-stage="${st.id}" ${unlocked ? '' : 'disabled'}>
          <div class="stage-top">
            <span class="stage-title">${st.icon} ${st.name}</span>
            <span class="stage-time">${rightLabel}</span>
          </div>
          <div class="stage-meta">
            <span class="stage-stars">${stars}</span>
            <span class="stage-reward">${rewardLabel}</span>
          </div>
          ${bottomLine}
          ${cleared ? '<div class="stage-clear-badge">✓ 已通關</div>' : ''}
        </button>`;
    }).join('');

    const starterSection =
      selChar.id === 'default'
        ? `<div class="section-label">選擇初始武器（局內可裝備最多 6 把）</div>
           <div class="starter-grid-4">${STARTER_WEAPON_IDS.map((id) => {
             const w = WEAPON_MAP[id];
             return `
               <button type="button" class="starter-btn ${this.selectedStarter === id ? 'selected' : ''}" data-id="${id}">
                 <span class="starter-icon">${w.icon}</span>
                 <span class="starter-name">${w.name}</span>
                 <span class="starter-cd">${w.role} · ${w.levels[0].cooldown}s</span>
               </button>`;
           }).join('')}</div>`
        : `<div class="char-perk-banner"><strong>${selChar.icon} ${selChar.name}</strong>：${selChar.perkDesc}</div>`;

    const kb = snap.meta.keyBindings;
    const moveKeysTip = `${formatKeyCode(kb.up)}/${formatKeyCode(kb.down)}/${formatKeyCode(kb.left)}/${formatKeyCode(kb.right)}`;
    const modsUnlocked = clearedNormalCount >= 1;
    if (!modsUnlocked) this.selectedMods = [];
    const totalBonusPct = getChallengeCoinBonusPct(this.selectedMods);
    const modsHtml = modsUnlocked
      ? `<div class="section-label">🔥 重修班挑戰詞條（可複選換取額外文具幣${totalBonusPct > 0 ? ` · 合計 +${totalBonusPct}% 🪙` : ''}）</div>
         <div class="challenge-strip">${CHALLENGE_MODIFIERS.map((m) => {
           const active = this.selectedMods.includes(m.id);
           return `<button type="button" class="challenge-chip ${active ? 'active' : ''}" data-mod="${m.id}" title="${m.desc}">${m.icon} ${m.name} <span>+${m.coinBonusPct}%</span></button>`;
         }).join('')}</div>`
      : `<div class="challenge-lock-tip">🔒 通關任意 1 關後解鎖「🔥 重修班高難度挑戰詞條」</div>`;

    card.innerHTML = `
      <div class="menu-header-bar">
        <span class="wallet-pill">🪙 文具幣：${snap.meta.coins}</span>
        <div class="menu-header-actions">
          <button type="button" class="secondary-sm-btn settings-open-btn desktop-only">⚙️ 按鍵設定</button>
          <button type="button" class="secondary-sm-btn bgm-toggle-btn">${snap.bgmMuted ? '🎵 音樂：關' : '🎵 音樂：開'}</button>
          <button type="button" class="shop-open-btn">🛒 商店 / 成就</button>
        </div>
      </div>
      <h1>✏️ 火柴人倖存者</h1>
      <p class="menu-sub">11 把文具武器 × 套裝羈絆 × 角色大招 × 校園跟班 × 魔王二階段狂暴！</p>
      <div class="section-label">選擇校園角色（點鎖定角色可直接解鎖）</div>
      <div class="char-mini-grid">${charsHtml}</div>
      ${starterSection}
      <div class="section-label">選擇關卡（通關後依序解鎖下一關 · 已通關 ${clearedNormalCount}/6 關）</div>
      <div class="stage-grid">${stagesHtml}</div>
      ${modsHtml}
      <button type="button" class="primary-btn start-btn">🚀 開始挑戰</button>
      <div class="controls-tip">⌨️ ${moveKeysTip} 移動 · ${formatKeyCode(kb.dash)} 滑行 · ${formatKeyCode(kb.jump)} 跳躍 · ${formatKeyCode(kb.ultimate)} 大招 · 📱 左下搖桿 / 右下三鈕 · ⏸ Esc 暫停</div>
    `;

    card.querySelectorAll('.challenge-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mid = btn.getAttribute('data-mod') as ChallengeModId;
        if (this.selectedMods.includes(mid)) {
          this.selectedMods = this.selectedMods.filter((x) => x !== mid);
        } else {
          this.selectedMods.push(mid);
        }
        this.renderModal({ ...snap, meta: this.engine.meta.getData() });
      });
    });

    card.querySelector('.settings-open-btn')?.addEventListener('click', () => {
      this.settingsNotice = '';
      this.engine.openSettings();
    });

    card.querySelector('.bgm-toggle-btn')!.addEventListener('click', (e) => {
      this.engine.toggleBgm();
      const btn = e.currentTarget as HTMLButtonElement;
      btn.textContent = this.engine.audio.isBgmMuted() ? '🎵 音樂：關' : '🎵 音樂：開';
    });
    card.querySelector('.shop-open-btn')!.addEventListener('click', () => {
      this.shopTab = 'upgrades';
      this.engine.openShop();
    });

    card.querySelectorAll('.char-mini-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-char') as CharacterId;
        if (snap.meta.unlockedCharacters.includes(cid)) {
          this.engine.selectCharacter(cid);
        } else if (this.engine.unlockCharacter(cid)) {
          // unlocked and selected!
        } else {
          this.shopTab = 'characters';
          this.shopNotice = `文具幣不足！解鎖「${CHARACTER_MAP[cid].name}」需要 ${CHARACTER_MAP[cid].cost} 🪙。`;
          this.engine.openShop();
          return;
        }
        this.renderModal({ ...snap, meta: this.engine.meta.getData() });
      });
    });

    card.querySelectorAll('.stage-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-stage') as StageId;
        if (!isStageUnlocked(sid, this.engine.meta.getData().clearedStages)) return;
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
      if (!isStageUnlocked(this.selectedStage, this.engine.meta.getData().clearedStages)) return;
      const starter =
        snap.meta.selectedCharacter === 'default'
          ? this.selectedStarter
          : CHARACTER_MAP[snap.meta.selectedCharacter].starterWeapon;
      this.engine.startNewGame(this.selectedStage, starter, this.selectedMods);
    });

    this.modalLayer.appendChild(card);
  }

  private renderShopModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card wide menu-scroll';
    const spent = this.engine.meta.getTotalSpent();

    const tabsHtml = `
      <div class="shop-tabs">
        <button type="button" class="shop-tab ${this.shopTab === 'upgrades' ? 'active' : ''}" data-tab="upgrades">🛒 屬性強化</button>
        <button type="button" class="shop-tab ${this.shopTab === 'characters' ? 'active' : ''}" data-tab="characters">🎒 角色與跟班</button>
        <button type="button" class="shop-tab ${this.shopTab === 'achievements' ? 'active' : ''}" data-tab="achievements">🏆 成就與頭飾 (${snap.meta.unlockedAchievements.length}/${ACHIEVEMENTS.length})</button>
      </div>`;

    let bodyHtml = '';
    if (this.shopTab === 'upgrades') {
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
            <span>確定清空全部存檔（金幣、強化、角色、成就、通關紀錄）？此操作無法復原！</span>
            <div>
              <button type="button" class="danger-sm-btn confirm-yes">確定全部重置</button>
              <button type="button" class="secondary-sm-btn confirm-no">取消</button>
            </div>
          </div>`;
      }

      bodyHtml = `
        <div class="meta-grid">${itemsHtml}</div>
        ${confirmHtml}
        <div class="reset-row">
          <button type="button" class="secondary-sm-btn refund-btn" ${spent > 0 ? '' : 'disabled'}>♻️ 重配點數（退回 ${spent} 🪙）</button>
          <button type="button" class="danger-sm-btn hard-reset-btn">🗑️ 全部重置存檔</button>
        </div>`;
    } else if (this.shopTab === 'characters') {
      const petsHtml = PETS.map((pet) => {
        const owned = snap.meta.unlockedPets.includes(pet.id);
        const selected = snap.meta.selectedPet === pet.id;
        const canBuy = !owned && snap.meta.coins >= pet.cost;
        return `
          <div class="meta-item char-shop-card ${selected ? 'selected' : ''}">
            <div class="meta-item-head">
              <span class="meta-icon">${pet.icon}</span>
              <div class="meta-info">
                <div class="meta-name">${pet.name}</div>
                <div class="meta-desc">${pet.desc}</div>
              </div>
            </div>
            <button type="button" class="meta-buy-btn ${owned ? 'max' : ''}" data-pet-action="${pet.id}" ${owned || canBuy ? '' : 'disabled'}>
              ${selected ? '✓ 攜帶中' : owned ? '點擊攜帶' : `解鎖 ${pet.cost} 🪙`}
            </button>
          </div>`;
      }).join('');

      bodyHtml = `
        <div class="section-label">🎒 校園角色（含主動大招）</div>
        <div class="meta-grid">${CHARACTERS.map((ch) => {
          const owned = snap.meta.unlockedCharacters.includes(ch.id);
          const selected = snap.meta.selectedCharacter === ch.id;
          const canBuy = !owned && snap.meta.coins >= ch.cost;
          const ult = CHARACTER_ULTIMATES[ch.id];
          return `
            <div class="meta-item char-shop-card ${selected ? 'selected' : ''}">
              <div class="meta-item-head">
                <span class="meta-icon">${ch.icon}</span>
                <div class="meta-info">
                  <div class="meta-name">${ch.name}</div>
                  <div class="meta-desc">${ch.tagline}</div>
                </div>
              </div>
              <div class="char-perk-text">${ch.perkDesc}</div>
              <div class="char-ult-text">🔥 大招「${ult.icon} ${ult.name}」：${ult.desc}</div>
              <button type="button" class="meta-buy-btn ${owned ? 'max' : ''}" data-char-action="${ch.id}" ${owned || canBuy ? '' : 'disabled'}>
                ${selected ? '✓ 使用中' : owned ? '切換使用' : `解鎖 ${ch.cost} 🪙`}
              </button>
            </div>`;
        }).join('')}</div>
        <div class="section-label">🐾 校園跟班（場上自動協助戰鬥／拾取／清彈）</div>
        <div class="pet-grid">${petsHtml}</div>`;
    } else {
      const hatsHtml = HATS.map((h) => {
        const unlocked = snap.meta.unlockedHats.includes(h.id);
        const equipped = snap.meta.selectedHat === h.id;
        return `
          <button type="button" class="hat-chip ${equipped ? 'selected' : ''}" data-hat="${h.id}" ${unlocked ? '' : 'disabled'}>
            <span>${h.icon}</span>
            <strong>${h.name}</strong>
            <small>${unlocked ? (equipped ? '配戴中' : '點擊配戴') : '未解鎖'}</small>
          </button>`;
      }).join('');

      const achHtml = ACHIEVEMENTS.map((a) => {
        const done = snap.meta.unlockedAchievements.includes(a.id);
        return `
          <div class="ach-card ${done ? 'done' : ''}">
            <span class="ach-icon">${done ? a.icon : '🔒'}</span>
            <div class="ach-info">
              <div class="ach-name">${a.name} <span class="ach-reward">+${a.coinReward} 🪙${a.hatReward ? ' +頭飾' : ''}</span></div>
              <div class="ach-desc">${a.desc}</div>
            </div>
            <span class="ach-status">${done ? '✓' : ''}</span>
          </div>`;
      }).join('');

      bodyHtml = `
        <div class="section-label">🧢 角色頭飾（成就解鎖）</div>
        <div class="hat-grid">${hatsHtml}</div>
        <div class="section-label">🏆 校園成就清單</div>
        <div class="ach-grid">${achHtml}</div>`;
    }

    card.innerHTML = `
      <div class="menu-header-bar">
        <span class="wallet-pill">🪙 現有文具幣：${snap.meta.coins}</span>
        <button type="button" class="secondary-sm-btn back-home-btn">← 返回選單</button>
      </div>
      <h2>🛒 局外強化・角色・成就</h2>
      <div class="meta-stats-strip">
        <span>累計擊殺：<strong>${snap.meta.totalKills}</strong></span>
        <span>擊破魔王：<strong>${snap.meta.totalBosses}</strong></span>
        <span>通關關卡：<strong>${snap.meta.clearedStages.length} / 6</strong></span>
      </div>
      ${tabsHtml}
      ${this.shopNotice ? `<div class="shop-notice">${this.shopNotice}</div>` : ''}
      ${bodyHtml}
    `;

    card.querySelector('.back-home-btn')!.addEventListener('click', () => this.engine.returnToMenu());
    card.querySelectorAll('.shop-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.shopTab = btn.getAttribute('data-tab') as typeof this.shopTab;
        this.confirmMode = 'none';
        this.shopNotice = '';
        this.renderModal(snap);
      });
    });

    card.querySelectorAll('.meta-buy-btn[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-buy') as (typeof META_UPGRADES)[number]['id'];
        if (this.engine.buyMetaUpgrade(id)) {
          this.shopNotice = '✅ 強化完成！下一場戰局立即生效。';
          this.confirmMode = 'none';
        }
      });
    });

    card.querySelectorAll('[data-char-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-char-action') as CharacterId;
        if (snap.meta.unlockedCharacters.includes(cid)) {
          this.engine.selectCharacter(cid);
          this.shopNotice = `✅ 已切換為「${CHARACTER_MAP[cid].name}」！`;
        } else if (this.engine.unlockCharacter(cid)) {
          this.shopNotice = `🎉 成功解鎖並切換「${CHARACTER_MAP[cid].name}」！`;
        }
      });
    });

    card.querySelectorAll('[data-pet-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-pet-action') as PetId;
        if (snap.meta.unlockedPets.includes(pid)) {
          this.engine.selectPet(pid);
          this.shopNotice = pid === 'none' ? '已取消攜帶跟班。' : `🐾 已攜帶校園跟班！`;
        } else if (this.engine.unlockPet(pid)) {
          this.shopNotice = '🎉 成功解鎖並攜帶新跟班！';
        }
      });
    });

    card.querySelectorAll('[data-hat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.getAttribute('data-hat') as HatId;
        this.engine.selectHat(hid);
        this.shopNotice = '🧢 已更新頭飾造型！';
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
    card.className = 'menu-card wide menu-scroll';
    const isFour = snap.levelUpChoices.length >= 4;
    card.innerHTML = `
      <div class="menu-badge levelup">🎉 LEVEL UP! LV.${snap.player.level}</div>
      <h2>選擇一項強化（可按 ${isFour ? '1 / 2 / 3 / 4' : '1 / 2 / 3'}）</h2>
      <div class="upgrade-grid ${isFour ? 'cols-4' : ''}">
        ${snap.levelUpChoices
          .map((c, idx) => {
            let synHint = '';
            if (c.category === 'weapon' && c.isNew) {
              const ownedIds = new Set(snap.weapons.map((w) => w.id));
              for (const syn of SYNERGIES) {
                if (syn.weapons.includes(c.id as WeaponId) && syn.weapons.some((w) => ownedIds.has(w))) {
                  synHint = `🤝 湊齊可觸發「${syn.icon} ${syn.name}」`;
                  break;
                }
              }
            }
            const combinedHint = [c.evoHint, synHint].filter(Boolean).join('<br/>');
            return `
            <button type="button" class="upgrade-card" data-idx="${idx}" style="--accent:${c.accent}">
              <div class="up-top">
                <span class="up-key">${idx + 1}</span>
                <span class="up-tag ${c.isNew ? 'new' : ''}">${c.isNew ? 'NEW' : `LV.${c.currentLevel} → ${c.nextLevel}`}</span>
              </div>
              <div class="up-icon">${c.icon}</div>
              <div class="up-name">${c.name}</div>
              <div class="up-cat">${c.category === 'weapon' ? '文具武器' : '被動數值'}</div>
              <div class="up-desc">${c.desc}</div>
              ${combinedHint ? `<div class="up-evo-hint">${combinedHint}</div>` : ''}
            </button>`;
          })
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

  private renderChestModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card wide';
    const hasEvolve = snap.chestRewards.some((r) => r.kind === 'evolve');
    card.innerHTML = `
      <div class="menu-badge ${hasEvolve ? 'victory' : 'levelup'}">🎁 鐵製鉛筆盒寶箱</div>
      <h2 class="chest-title">${hasEvolve ? '🔥 偵測到超進化配方！抽獎中…' : '🎰 開箱抽獎中…'}</h2>
      <div class="chest-reel">
        <div class="chest-reel-icon">🎁</div>
      </div>
      <div class="chest-rewards-grid" hidden>
        ${snap.chestRewards
          .map(
            (r) => `
            <div class="chest-reward-card ${r.kind === 'evolve' ? 'evolve' : ''}" style="--accent:${r.accent}">
              <span class="chest-badge">${r.badge}</span>
              <div class="chest-r-icon">${r.icon}</div>
              <div class="chest-r-name">${r.name}</div>
              <div class="chest-r-desc">${r.desc}</div>
            </div>`
          )
          .join('')}
      </div>
      <button type="button" class="primary-btn chest-claim-btn" hidden>✨ 領取獎勵繼續戰鬥</button>
    `;

    const reelEl = card.querySelector('.chest-reel') as HTMLElement;
    const reelIcon = card.querySelector('.chest-reel-icon') as HTMLElement;
    const titleEl = card.querySelector('.chest-title') as HTMLElement;
    const gridEl = card.querySelector('.chest-rewards-grid') as HTMLElement;
    const claimBtn = card.querySelector('.chest-claim-btn') as HTMLButtonElement;

    const icons = ['✏️', '🌀', '🖍️', '🪃', '💥', '📎', '✂️', '🧭', '🩹', '📐', '🪙', '🔥'];
    let ticks = 0;
    this.chestSpinTimer = window.setInterval(() => {
      reelIcon.textContent = icons[Math.floor(Math.random() * icons.length)];
      ticks++;
      if (ticks >= 12) {
        this.clearChestSpin();
        reelEl.hidden = true;
        gridEl.hidden = false;
        claimBtn.hidden = false;
        titleEl.textContent = hasEvolve ? '🎉 超級武器進化成功！' : '🎉 恭喜獲得寶箱獎勵！';
        this.engine.audio.play('chestReveal');
      }
    }, 85);

    claimBtn.addEventListener('click', () => this.engine.claimChestRewards());
    this.modalLayer.appendChild(card);
  }

  private renderSettingsModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card wide menu-scroll';
    const kb = snap.meta.keyBindings;

    const rowsHtml = CONTROL_ACTIONS.map((item) => {
      const listening = this.listeningAction === item.id;
      return `
        <div class="keybind-row">
          <div class="keybind-label">
            <span class="keybind-icon">${item.icon}</span>
            <span class="keybind-name">${item.label}</span>
          </div>
          <button type="button" class="keybind-btn ${listening ? 'listening' : ''}" data-action="${item.id}">
            ${listening ? '請按任意鍵…' : formatKeyCode(kb[item.id])}
          </button>
        </div>`;
    }).join('');

    card.innerHTML = `
      <div class="menu-badge">💻 電腦版專屬設定</div>
      <h2>⚙️ 鍵盤按鍵設定</h2>
      <p class="menu-sub">點擊右側按鍵後，按下想指派的鍵盤按鍵（按 Esc 取消，設定自動儲存）</p>
      ${this.settingsNotice ? `<div class="settings-notice">${this.settingsNotice}</div>` : ''}
      <div class="keybind-grid">${rowsHtml}</div>
      <div class="settings-presets">
        <button type="button" class="secondary-sm-btn preset-wasd-btn">套用 WASD 預設</button>
        <button type="button" class="secondary-sm-btn preset-arrow-btn">套用方向鍵預設</button>
      </div>
      <div class="btn-row">
        <button type="button" class="primary-btn settings-back-btn">✔ ${snap.settingsReturnPhase === 'paused' ? '返回暫停選單' : '完成返回首頁'}</button>
      </div>
    `;

    const rerenderWith = (actionToListen: ControlAction | null): void => {
      this.renderModal({ ...snap, meta: this.engine.meta.getData() });
      if (actionToListen) {
        this.startKeyCapture(actionToListen, snap);
      }
    };

    card.querySelectorAll('.keybind-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action') as ControlAction;
        if (this.listeningAction === action) {
          this.stopKeyCapture();
          this.settingsNotice = '已取消按鍵設定。';
          rerenderWith(null);
          return;
        }
        this.settingsNotice = '';
        this.listeningAction = action;
        rerenderWith(action);
      });
    });

    card.querySelector('.preset-wasd-btn')!.addEventListener('click', () => {
      this.engine.applyKeyBindingsPreset(DEFAULT_KEY_BINDINGS);
      this.settingsNotice = '✅ 已套用 WASD 預設按鍵（同時保留方向鍵移動）。';
      rerenderWith(null);
    });

    card.querySelector('.preset-arrow-btn')!.addEventListener('click', () => {
      this.engine.applyKeyBindingsPreset(ARROW_KEY_BINDINGS);
      this.settingsNotice = '✅ 已套用方向鍵預設按鍵。';
      rerenderWith(null);
    });

    card.querySelector('.settings-back-btn')!.addEventListener('click', () => {
      this.stopKeyCapture();
      this.settingsNotice = '';
      this.engine.closeSettings();
    });

    this.modalLayer.appendChild(card);
  }

  private startKeyCapture(action: ControlAction, snap: HudSnapshot): void {
    this.stopKeyCapture();
    this.listeningAction = action;
    const handler = (e: KeyboardEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      const code = e.code;
      this.stopKeyCapture();
      if (code === 'Escape') {
        this.settingsNotice = '已取消按鍵設定。';
        this.renderModal({ ...snap, meta: this.engine.meta.getData() });
        return;
      }
      if (isForbiddenBindingCode(code)) {
        this.settingsNotice = '⚠️ 此系統按鍵不可設定，請改按其他鍵。';
        this.renderModal({ ...snap, meta: this.engine.meta.getData() });
        return;
      }
      const actionLabel = CONTROL_ACTIONS.find((a) => a.id === action)?.label ?? action;
      const res = this.engine.setKeyBinding(action, code);
      if (res.swappedWith) {
        const swappedLabel = CONTROL_ACTIONS.find((a) => a.id === res.swappedWith)?.label ?? res.swappedWith;
        this.settingsNotice = `✅ 「${actionLabel}」已設為 ${formatKeyCode(code)}，並與「${swappedLabel}」對調按鍵。`;
      } else if (res.changed) {
        this.settingsNotice = `✅ 「${actionLabel}」已設為 ${formatKeyCode(code)}。`;
      } else {
        this.settingsNotice = `「${actionLabel}」目前已是 ${formatKeyCode(code)}。`;
      }
      this.renderModal({ ...snap, meta: this.engine.meta.getData() });
    };
    this.keyCaptureHandler = handler;
    window.addEventListener('keydown', handler, true);
  }

  private renderPauseModal(snap: HudSnapshot): void {
    const card = document.createElement('div');
    card.className = 'menu-card';
    card.innerHTML = `
      <h2>⏸ 遊戲暫停 · ${snap.stage.icon} ${snap.stage.name}</h2>
      <div class="stat-summary">
        <div><span>進度時間</span><strong>${snap.stage.isEndless ? formatTime(snap.elapsed) : `${formatTime(snap.elapsed)} / ${formatTime(snap.stage.durationSec)}`}</strong></div>
        <div><span>目前等級</span><strong>LV.${snap.player.level}</strong></div>
        <div><span>傷害倍率</span><strong>${Math.round(snap.stats.damageMult * 100)}%</strong></div>
        <div><span>冷卻倍率</span><strong>${Math.round(snap.stats.cooldownMult * 100)}%</strong></div>
        <div><span>移動速度</span><strong>${Math.round(snap.stats.moveSpeed)}</strong></div>
        <div><span>減傷 / 回血</span><strong>-${snap.stats.armorFlat.toFixed(1)} / +${snap.stats.regenPerSec.toFixed(1)}/s</strong></div>
      </div>
      <div class="btn-row">
        <button type="button" class="primary-btn resume-btn">▶ 繼續戰鬥</button>
        <button type="button" class="secondary-btn settings-pause-btn desktop-only">⚙️ 按鍵設定</button>
        <button type="button" class="secondary-btn bgm-pause-btn">${snap.bgmMuted ? '🎵 音樂：關' : '🎵 音樂：開'}</button>
        <button type="button" class="secondary-btn restart-btn">🔁 重玩本關</button>
        <button type="button" class="secondary-btn home-btn">🏠 回首頁</button>
      </div>
    `;
    card.querySelector('.resume-btn')!.addEventListener('click', () => this.engine.togglePause());
    card.querySelector('.settings-pause-btn')?.addEventListener('click', () => {
      this.settingsNotice = '';
      this.engine.openSettings();
    });
    card.querySelector('.bgm-pause-btn')!.addEventListener('click', (e) => {
      this.engine.toggleBgm();
      const btn = e.currentTarget as HTMLButtonElement;
      btn.textContent = this.engine.audio.isBgmMuted() ? '🎵 音樂：關' : '🎵 音樂：開';
    });
    card.querySelector('.restart-btn')!.addEventListener('click', () => {
      const starter =
        snap.characterId === 'default'
          ? this.selectedStarter
          : CHARACTER_MAP[snap.characterId].starterWeapon;
      this.engine.startNewGame(snap.stage.id, starter, snap.activeChallengeMods);
    });
    card.querySelector('.home-btn')!.addEventListener('click', () => this.engine.returnToMenu());
    this.modalLayer.appendChild(card);
  }

  private renderSettlementModal(snap: HudSnapshot): void {
    const s = snap.settlement;
    const victory = snap.phase === 'victory';
    const nextStage = victory ? getNextStage(snap.stage.id) : null;
    if (victory && nextStage && s?.isFirstClear) {
      this.selectedStage = nextStage.id;
    }
    const nextUnlockHtml = nextStage
      ? s?.isFirstClear
        ? `<div class="next-unlock-banner">🔓 已解鎖新關卡：<strong>${nextStage.icon} ${nextStage.name}</strong>！</div>`
        : `<div class="next-unlock-banner subtle">➡ 下一關已開放：<strong>${nextStage.icon} ${nextStage.name}</strong></div>`
      : '';
    const card = document.createElement('div');
    card.className = 'menu-card wide menu-scroll';

    const maxDmg = Math.max(1, ...(s?.weaponStats.map((w) => w.damage) ?? [1]));
    const dpsHtml = s?.weaponStats.length
      ? `<div class="dps-box">
          <div class="settle-title">📊 本場武器傷害統計（DPS）</div>
          ${s.weaponStats
            .map(
              (w) => `
              <div class="dps-row">
                <div class="dps-label">${w.icon} <strong>${w.name}</strong> ${w.evolved ? '<span class="evo-mini">超進化</span>' : `<small>L${w.level}</small>`}</div>
                <div class="dps-bar-track"><div class="dps-bar-fill" style="width:${Math.max(4, (w.damage / maxDmg) * 100).toFixed(1)}%;background:${w.color}"></div></div>
                <div class="dps-num">${w.damage.toLocaleString()} <small>(${w.dps}/s · ${w.pct}%)</small></div>
              </div>`
            )
            .join('')}
        </div>`
      : '';

    const achHtml =
      s && s.newAchievements.length > 0
        ? `<div class="new-ach-strip">${s.newAchievements
            .map((id) => {
              const a = ACHIEVEMENT_MAP[id];
              return `<span class="new-ach-chip">${a.icon} ${a.name} (+${a.coinReward}🪙)</span>`;
            })
            .join('')}</div>`
        : '';

    const buildHtml = snap.passives
      .map((p) => `<span class="build-chip passive">${p.icon} ${p.name} L${p.level}</span>`)
      .join('');

    card.innerHTML = `
      <div class="menu-badge ${victory ? 'victory' : s?.isEndless && s.isNewEndlessRecord ? 'levelup' : 'danger'}">
        ${
          victory
            ? `🏆 關卡制霸！${s?.isFirstClear ? '首次通關' : ''}`
            : s?.isEndless
              ? s.isNewEndlessRecord
                ? '♾️ 無盡新紀錄誕生！'
                : '♾️ 無盡模式結束'
              : '💀 紙張破洞了…'
        }
      </div>
      <h2>${victory ? `🎉 征服「${snap.stage.name}」` : `挑戰結束：${snap.stage.name}`}</h2>
      ${nextUnlockHtml}
      <div class="stat-summary">
        <div><span>存活時間</span><strong>${formatTime(snap.elapsed)}</strong></div>
        <div><span>最高等級</span><strong>LV.${snap.player.level}</strong></div>
        <div><span>擊殺怪物</span><strong>${snap.player.kills}</strong></div>
        <div><span>擊破魔王</span><strong>${snap.player.bossesKilled}</strong></div>
      </div>
      ${achHtml}
      ${dpsHtml}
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
      ${buildHtml ? `<div class="build-row">${buildHtml}</div>` : ''}
      <div class="btn-row">
        ${nextStage ? `<button type="button" class="primary-btn next-stage-btn">➡ 挑戰下一關：${nextStage.icon} ${nextStage.name}</button>` : ''}
        <button type="button" class="${nextStage ? 'secondary-btn' : 'primary-btn'} shop-btn">🛒 強化 / 角色 / 成就</button>
        <button type="button" class="secondary-btn replay-btn">🔁 再挑戰本關</button>
        <button type="button" class="secondary-btn home-btn">🏠 回首頁選關</button>
      </div>
    `;
    if (nextStage) {
      card.querySelector('.next-stage-btn')!.addEventListener('click', () => {
        this.selectedStage = nextStage.id;
        const starter =
          snap.characterId === 'default'
            ? this.selectedStarter
            : CHARACTER_MAP[snap.characterId].starterWeapon;
        this.engine.startNewGame(nextStage.id, starter, snap.activeChallengeMods);
      });
    }
    card.querySelector('.shop-btn')!.addEventListener('click', () => {
      this.shopTab = 'upgrades';
      this.engine.openShop();
    });
    card.querySelector('.replay-btn')!.addEventListener('click', () => {
      const starter =
        snap.characterId === 'default'
          ? this.selectedStarter
          : CHARACTER_MAP[snap.characterId].starterWeapon;
      this.engine.startNewGame(snap.stage.id, starter, snap.activeChallengeMods);
    });
    card.querySelector('.home-btn')!.addEventListener('click', () => {
      this.engine.returnToMenu();
      if (
        this.selectedStage !== snap.stage.id &&
        isStageUnlocked(this.selectedStage, snap.meta.clearedStages)
      ) {
        this.engine.previewStage(this.selectedStage);
      }
    });
    this.modalLayer.appendChild(card);
  }
}

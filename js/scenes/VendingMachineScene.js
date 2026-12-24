/* Vending machine: random food-catalog items selected by a separate ID list. */
const MeguVending = {
  catalogKey: 'vending-drink-description',
  catalogPath: 'assets/vending_machine/items_description.json',
  price: 10000,

  normalizeId(value) {
    const id = String(value ?? '').trim();
    if (!/^\d+$/.test(id)) return null;
    const n = Number(id);
    return Number.isSafeInteger(n) && n >= 0 ? String(n) : null;
  },

available(scene) {
    const raw = scene.cache.json.get(this.catalogKey);
    const root = raw?.application ?? raw;
    const rows = Array.isArray(root)
      ? root
      : (root?.goods || root?.drinks || root?.items || root?.food);
    if (!Array.isArray(rows)) return [];
    const main = scene.main;
    const foodById = new Map((main.foodDefs || []).map(food => [this.normalizeId(food.id), food]));
    const seen = new Set();
    const items = [];
    for (const row of rows) {
      const id = this.normalizeId(row && typeof row === 'object' ? row.id : row);
      if (id === null || seen.has(id)) continue;
      seen.add(id);
      const food = foodById.get(id);
      const hasDesc = !!(
        main.foodDescriptionById?.has(id) ||
        main.foodDescriptionById?.has(Number(id))
      );
      if (!food || !hasDesc) continue;
      items.push(food);
    }
    return items;
  },

  draw(items, random = Math.random) {
    return items.length ? items[Math.min(items.length - 1, Math.floor(random() * items.length))] : null;
  }
};

Object.assign(Main.prototype, {
  openVendingMachine() {
    if (this.vendingMachineActive || this.visitingHouse || this.friendHouseTransition ||
        this.levelUpRewardState || !this.prepareForExternalInteraction()) return;
    this.closeFooterMenu();
    this.endPetting();
    this.vendingMachineActive = true;
    this.vendingPreviousInput = this.input.enabled;
    this.input.enabled = false;
    MeguRyokanFade.out(this, overlay => {
      this.vendingFadeOverlay = overlay;
      this.scene.pause('default');
      this.scene.launch('VendingMachineScene');
      this.scene.bringToTop('VendingMachineScene');
    });
  }
});
class VendingMachineScene extends Phaser.Scene {
  constructor() { super('VendingMachineScene'); }
  init() {
    this.main = this.scene.get('default');
    this.renderer = null;
    this.notice = null;
    this.closing = false;
    this.transitioning = true;
    this.purchasing = false;
    this.levelUpRewardState = null;
    this.medicineConfirmationObjects = null;
    this.sfxVolume = this.main.sfxVolume;
    this.transientAtlasLoadPromises = new Map();
    this.transientAtlasLoadingKeys = new Set();
  }
  preload() {
    if (!this.cache.json.exists(MeguVending.catalogKey)) {
      this.load.json(MeguVending.catalogKey, MeguVending.catalogPath);
    }
    if (!this.textures.exists('vending-machine-background')) this.load.image('vending-machine-background', 'assets/vending_machine/jihanki@2x.png');
    if (!this.textures.exists('vending-machine-close')) this.load.image('vending-machine-close', 'assets/menus/buttons/btn_close@2x.png');
    if (!this.cache.audio.exists('vending-machine-sfx')) this.load.audio('vending-machine-sfx', 'assets/sound/sfx/SE_jihanki.wav');      
  }
  create() {
    this.cameras.main.setViewport(0, 0, 640, 950).setBounds(0, 0, 640, 950).setBackgroundColor('rgba(0,0,0,0)');
    this.add.image(0, 0, 'vending-machine-background').setOrigin(0).setDisplaySize(640, 640).setDepth(0);
    const source = this.main.meguRenderer;
    if (source && this.textures.exists(source.atlasKey)) {
      this.renderer = new MeguRenderer(this, { atlasKey: source.atlasKey, framePrefix: source.framePrefix, x: 450, y: 575, depth: 3 });
      this.renderer.playAnimation('standing');
    }
    this.add.zone(224, 410, 190, 296).setDepth(5).setInteractive({useHandCursor:true})
      .on('pointerdown', (p,x,y,event) => { event?.stopPropagation(); this.openShop(); });
    this.add.image(600, 39, 'vending-machine-close').setDisplaySize(64, 53).setDepth(20).setInteractive({useHandCursor:true})
      .on('pointerdown', (p,x,y,event) => { event?.stopPropagation(); this.exit(); });
    this.main.vendingFadeOverlay?.destroy();
    this.main.vendingFadeOverlay = null;
    this.input.enabled = false;
    MeguRyokanFade.in(this, () => { this.transitioning = false; this.input.enabled = true; });
    this.events.once('shutdown', () => {
      this.closeMedicineConfirmation();
      this.levelUpRewardState?.container?.destroy(true);
      this.levelUpRewardState = null;
      this.notice?.destroy(true);
      this.notice = null;
      this.renderer?.destroy();
      this.renderer = null;
      this.main.releaseUnusedFoodAtlases?.();
      this.transientAtlasLoadPromises.clear();
      this.transientAtlasLoadingKeys.clear();
    });
  }
  balance() {
    return Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.gold) || 0));
  }
  busy() {
    return this.closing || this.transitioning || this.purchasing || this.transientAtlasLoadingKeys.size > 0 ||
      !!this.medicineConfirmationObjects || !!this.levelUpRewardState;
  }
  showNotice(message) {
    if (this.notice?.active) this.notice.destroy(true);
    const card = this.main.createMeguMessageCard.call(this, message, true).setDepth(100);
    this.notice = card;
    this.time.delayedCall(1500, () => {
      if (card.active) card.destroy(true);
      if (this.notice === card) this.notice = null;
    });
  }
  closeMedicineConfirmation() {
    Main.prototype.closeMedicineConfirmation.call(this);
  }
  showLevelUpRewardAtIndex(index) {
    Main.prototype.showLevelUpRewardAtIndex.call(this, index);
  }
  // The standard food reward popup needs the usual transient-atlas interface.
  // Use the active vending loader, but delegate eviction to Home so placed
  // food and other home sprites sharing the atlas are not destroyed.
  findTransientAtlasConfig(key) {
    return this.main.findTransientAtlasConfig(key);
  }
  loadTransientAtlas(atlas) {
    return Main.prototype.loadTransientAtlas.call(this, atlas).then(loaded => {
      if (!this.levelUpRewardState?.container?.active) this.releaseUnusedFoodAtlases();
      return loaded;
    });
  }
  releaseUnusedFoodAtlases() {
    this.main.releaseUnusedFoodAtlases();
    for (const key of this.transientAtlasLoadPromises.keys()) {
      if (!this.transientAtlasLoadingKeys.has(key) && !this.textures.exists(key)) this.transientAtlasLoadPromises.delete(key);
    }
  }
  openShop() {
    if (this.busy()) return;
    if (!MeguVending.available(this).length) {
      this.showNotice('No goods available.');
      return;
    }
    if (this.balance() < MeguVending.price) {
      this.showNotice('Not enough gold. An item costs 10,000 G.');
      return;
    }
    if (this.notice?.active) this.notice.destroy(true);
    this.notice = null;
    Main.prototype.openMedicineConfirmation.call(this, null, {
      message: 'Buy a random item for 10,000 G?',
      description: `Holds: ${this.balance().toLocaleString('en-US')} G`,
      onConfirm: () => this.purchase()
    });
  }
purchase() {
    if (this.busy()) return;
    if (this.balance() < MeguVending.price) {
      this.showNotice('Not enough gold.');
      return;
    }
    const goods = MeguVending.draw(MeguVending.available(this));
    if (!goods) {
      this.showNotice('No item available.');
      return;
    }
    this.purchasing = true;
    try {
      // The same stacked-inventory helper as food/furniture persists both the
      // inventory and the already deducted gold in one save.
      GAME_ATTRIBUTES.gold = this.balance() - MeguVending.price;
      const held = this.main.addFoodToInventory(goods.id, 1, 'store');
      this.main.updateGoldHud?.();
      if (this.cache.audio.exists('vending-machine-sfx')) {
        try { this.sound.play('vending-machine-sfx', { volume: Number(this.sfxVolume ?? 0.7) }); } catch (e) {}
      }
      const name = goods.name || `Food ${goods.id}`;
      // Wait 3 seconds after the vending machine sound, then show the reward
      // box and play the existing reward/gold sounds.
      this.time.delayedCall(1500, () => {
        this.purchasing = false;
        if (this.cache.audio.exists('gold-sfx')) {
          try { this.sound.play('gold-sfx', { volume: Number(this.sfxVolume ?? 0.7) }); } catch (e) {}
        }
        if (!this.scene || !this.scene.isActive()) return;
        // Use exactly the same food reward renderer and food atlas as other
        // purchases. Special effects remain data-only for now.
        Main.prototype.showLevelUpRewardSequence.call(this, [{
          type: 'food', item: goods,
          message: `Received ${name}!\nHold: ${held}`,
          confirmOk: true, appearSfx: 'house-changed-sfx'
        }]);
      });
    } catch (e) {
      this.purchasing = false;
      throw e;
    }
  }
  fitTextToBounds(...args) { return this.main.fitTextToBounds(...args); }
  exit() {
    if (this.busy()) return;
    this.closing = true;
    this.input.enabled = false;
    MeguRyokanFade.out(this, () => {
      const main = this.main;
      main.reconcileBackgroundTime?.();
      main.input.enabled = false;
      this.scene.resume('default');
      MeguRyokanFade.in(main, () => {
        main.vendingMachineActive = false;
        main.input.enabled = main.vendingPreviousInput ?? true;
      });
      this.scene.stop();
    });
  }
}

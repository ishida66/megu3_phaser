/* Farm lives in Main, using the shared room lifecycle and home pet renderer. */
const MeguFarm = {
  day(date = new Date()) { return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000); },
  stage(crop) {
    if (!crop) return null;
    if (crop.ready || Number(crop.elapsed) >= 4 || Number(crop.progress) >= 12) return 'fourth';
    return ['zero', 'first', 'second', 'third'][Math.min(3, Math.floor(Math.max(0, Number(crop.progress) || 0) / 3))];
  },
  advance(crop, day) {
    if (!crop || crop.ready || day <= crop.day) return false;
    while (crop.day < day && !crop.ready) {
      const cared = crop.water && crop.pests;
      crop.elapsed++;
      crop.progress += cared ? 3 : 1;
      if (cared) crop.cared++;
      crop.day++;
      crop.water = crop.pests = false;
      if (crop.progress >= 15 || crop.elapsed >= 15) {
        crop.ready = true;
        crop.quality = crop.elapsed === 5 && crop.cared === 5 ? 'perfect' : 'regular';
      }
    }
    return true;
  }
};
Object.assign(Main.prototype, {
  farmBounds() { return { left: 370, top: 350, right: 610, bottom: 520 }; },
  farmDay() { return MeguFarm.day() + (this.farmTestOffset || 0); },
  farmCrop() { return GAME_ATTRIBUTES.farmCrop || null; },
  farmFruit(quality) {
    const config = this.cache.json.get('farm-rewards') || {};
    const ids = Array.isArray(config[quality]) ? config[quality].map(String) : [];
    const fruits = (this.foodDefs || []).filter(f =>
      String(f.classification).trim().toLowerCase() === 'fruits' ||
      (this.foodDescriptionRows || []).some(r =>
        Number(r.id) === Number(f.id) &&
        String(r.class || r.classification).trim().toLowerCase() === 'fruits'
      )
    );
    const eligible = fruits.filter(f => ids.includes(String(f.id)));
    return eligible.length ? eligible[Phaser.Math.Between(0, eligible.length - 1)] : null;
  },
  syncFarmDay() {
    const crop = this.farmCrop();
    if (!MeguFarm.advance(crop, this.farmDay())) return false;
    if (crop.ready && !crop.fruitId) crop.fruitId = this.farmFruit(crop.quality)?.id || null;
    persistGameAttributes();
    return true;
  },
  farmAction(action) {
    if (!this.farmRoomReady || this.farmRoomClosing || this.levelUpRewardState) return;
    this.syncFarmDay();
    let crop = this.farmCrop();
    if (action === 'sow' && !crop) {
      GAME_ATTRIBUTES.farmCrop = {
        day: this.farmDay(),
        elapsed: 0,
        progress: 0,
        cared: 0,
        water: false,
        pests: false,
        fertilized: false,
        ready: false
      };
    } else if (action === 'water' && crop && !crop.ready) {
      crop.water = true;
    } else if (action === 'pests' && crop && !crop.ready) {
      crop.pests = true;
    } else if (action === 'fertilizer' && crop && !crop.ready) {
      if (Number(crop.elapsed) !== 0 || crop.fertilized) return;
      const cost = 1000;
      const gold = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.gold) || 0));
      if (gold < cost) {
        if (typeof this.showMeguMessage === 'function') {
          this.showMeguMessage('Not enough Gold (need 1,000).', true, 2500, true);
        }
        return;
      }
      GAME_ATTRIBUTES.gold = gold - cost;
      crop.fertilized = true;
      this.updateGameAttributeDisplay?.();
      if (typeof this.showMeguMessage === 'function') {
        this.showMeguMessage('Fertilizer added!', true, 2000, true);
      }
    } else if (action === 'harvest' && crop?.ready) {
      const item = (this.foodDefs || []).find(f => String(f.id) === String(crop.fruitId)) || this.farmFruit(crop.quality);
      if (!item) { console.error('No configured fruit found. Check farm_rewards.json.'); return; }
      const baseChance = Number(this.cache.json.get('farm-rewards')?.perfectBonusChance ?? 0.05);
      const isFertilized = crop.fertilized === true;
      const chance = Math.min(1, baseChance + (isFertilized ? 0.10 : 0));
      const baseQuantity = isFertilized ? 5 : 3;
      const criticalQuantity = baseQuantity * 2;
      const quantity = crop.quality === 'perfect'
        ? (Math.random() < chance ? criticalQuantity : baseQuantity)
        : 1;
      GAME_ATTRIBUTES.farmCrop = null;
      this.addFoodToInventory(item.id, quantity, 'game');
      this.queueItemRewards([{ type: 'food', id: item.id, quantity, verb: 'harvested', farmHarvest: true }]);
      this.farmTestOffset = 0;
    } else if (action === 'day' && crop && !crop.ready && typeof meguHasRole === 'function' && meguHasRole('tester')) {
      this.farmTestOffset = Math.max(this.farmTestOffset || 0, crop.day - MeguFarm.day()) + 1;
      this.syncFarmDay();
    } else return;
    persistGameAttributes();
    this.refreshFarmRoom();
  },
  openFarmRoom() {
    if (this.farmRoomActive || this.gymActive || this.studyRoomActive || this.daycareRoomActive || this.chargingRoomActive || !this.prepareForExternalInteraction()) return;
    this.closeFooterMenu();
    this.endPetting();
    this.farmRoomActive = true;
    this.farmRoomReady = false;
    this.farmRoomClosing = false;
    this.farmRoomObjects = [];
    this.farmTestOffset = (typeof meguHasRole === 'function' && meguHasRole('tester'))
      ? Math.max(0, (this.farmCrop()?.day || 0) - MeguFarm.day())
      : 0;
    this.farmHomePosition = { x: this.pet.x, y: this.pet.y };
    this.wander = this.clickMoveActive = false;
    if (this.room?.input) this.room.input.enabled = false;
    MeguRoomCommon.navigation(this, false, true);
    MeguRoomCommon.silence(this);
    const build = () => {
      if (!this.farmRoomActive || this.farmRoomClosing) return;
      const add = MeguRoomCommon.track(this.farmRoomObjects);
      const bg = add(MeguRoomCommon.background(this, 'farm-background', 0xa9d68b));
      bg.on('pointerdown', p => {
        if (!this.farmRoomReady || this.levelUpRewardState || this.farmRoomClosing) return;
        const bounds = this.farmBounds();
        if (p.x < bounds.left || p.x > bounds.right || p.y < bounds.top || p.y > bounds.bottom) return;
        this.target.x = p.x;
        this.target.y = p.y;
        this.wander = false;
        this.clickMoveActive = true;
      });
      this.pet.x = this.target.x = 505;
      this.pet.y = this.target.y = 450;
      this.meguRenderer.lockedPosition = null;
      MeguRoomCommon.idle(this.meguRenderer, 505, 450, false, 50001, 50000.5);
      this.meguRenderer.setShadowVisible(true);

      // Dry/wet ground overlay at (0, 0), full 640x640 play area.
      this.farmGroundSprite = add(
        this.add.image(0, 0, 'farm-ground-dry')
          .setOrigin(0, 0)
          .setDisplaySize(640, 640)
          .setDepth(50000.4)
          .setScrollFactor(0)
      );
      this.farmWeedSprite = add(this.add.image(190, 431, '__MISSING').setOrigin(0.5, 1).setDepth(50000.7).setScrollFactor(0).setVisible(false));
      this.farmStageSprite = add(this.add.image(190, 431, '__MISSING').setOrigin(0.5, 1).setDepth(50000.6).setScrollFactor(0).setVisible(false));

      const button = (x, y, w, h, label, fn) => {
        const rect = add(this.add.image(x, y, 'daycare-enrollment-button').setDisplaySize(w, h).setDepth(50040).setScrollFactor(0).setInteractive({ useHandCursor: true }));
        const text = add(this.add.text(x, y, label, { fontFamily: 'Arial', fontSize: '22px', color: '#000000', align: 'center' }).setOrigin(0.5).setDepth(50041).setScrollFactor(0));
        rect.on('pointerdown', (p, lx, ly, e) => { e?.stopPropagation(); fn(); });
        return { rect, text };
      };
      this.farmButtons = {
        harvest: button(320, 40, 208, 80, 'Harvest', () => this.farmAction('harvest'))
      };
      if (typeof meguHasRole === 'function' && meguHasRole('tester')) {
        this.farmButtons.day = button(90, 105, 160, 60, 'Pass a day', () => this.farmAction('day'));
      }

      // Checkboxes inside the top-right "TODAY'S TASK" panel.
      const taskRows = [
        ['sow', 68],
        ['fertilizer', 95],
        ['water', 121],
        ['pests', 147]
      ];
      this.farmTaskChecks = {};
      for (const [key, y] of taskRows) {
        const box = add(
          this.add.rectangle(576, y, 18, 18, 0xffffff)
            .setStrokeStyle(2, 0x6ea64b)
            .setDepth(50039)
            .setScrollFactor(0)
        );
        const mark = add(
          this.add.text(576, y, '', {
            fontFamily: 'Arial, sans-serif',
            fontSize: '16px',
            color: '#2d6a1e',
            fontStyle: 'bold'
          }).setOrigin(0.5).setDepth(50040).setScrollFactor(0)
        );
        this.farmTaskChecks[key] = { box, mark };
      }

      // Invisible hitboxes matched to the tool artwork along the bottom of the 640x640 image.
      const addToolZone = (x, y, w, h, action) => {
        const zone = add(
          this.add.zone(x + w / 2, y + h / 2, w, h)
            .setDepth(50040)
            .setScrollFactor(0)
            .setInteractive({ useHandCursor: true })
        );
        zone.on('pointerdown', (p, lx, ly, e) => { e?.stopPropagation(); this.farmAction(action); });
        return zone;
      };
      this.farmToolZones = {
        fertilizer: addToolZone(13, 494, 138, 112, 'fertilizer'),
        pests: addToolZone(175, 559, 111, 45, 'pests'),
        water: addToolZone(304, 524, 122, 81, 'water'),
        sow: addToolZone(455, 524, 55, 82, 'sow')
      };

      add(this.add.image(600, 39, 'elixir-confirm-close').setDisplaySize(64, 53).setDepth(50040).setScrollFactor(0).setInteractive({ useHandCursor: true }))
        .on('pointerdown', (p, lx, ly, e) => { e?.stopPropagation(); this.closeFarmRoom(); });

      this.farmRoomReady = true;
      this.syncFarmDay();
      this.refreshFarmRoom();
      this.cameras.main.fadeIn(250, 0, 0, 0);
    };
    const enter = () => MeguRoomCommon.fadeOut(this.cameras.main, 250, build);
    let pending = false;
    for (const [key, path] of [
      ['daycare-enrollment-button', 'assets/menus/buttons/btn_yes@2x.png'],
      ['elixir-confirm-close', 'assets/menus/buttons/btn_close@2x.png'],
      ['farm-background', 'assets/farm/farm@2x.png'],
      ['farm-ground-dry', 'assets/farm/farm_ground_dry@2x.png'],
      ['farm-ground-wet', 'assets/farm/farm_ground_wet@2x.png'],
      ['farm-weed', 'assets/farm/farm_weed@2x.png']
    ]) {
      if (!this.textures.exists(key)) { this.load.image(key, path); pending = true; }
    }
    for (const stage of ['zero', 'first', 'second', 'third', 'fourth']) {
      const key = `farm-stage-${stage}`;
      if (!this.textures.exists(key)) { this.load.image(key, `assets/farm/farm_${stage}@2x.png`); pending = true; }
    }
    if (!this.cache.json.exists('farm-rewards')) { this.load.json('farm-rewards', 'assets/json/farm_rewards.json'); pending = true; }
    if (pending) {
      this.load.once('complete', enter);
      if (!this.load.isLoading()) this.load.start();
    } else enter();
  },
  refreshFarmRoom() {
    if (!this.farmRoomReady) return;
    const crop = this.farmCrop();
    const token = this.farmPreviewToken = (this.farmPreviewToken || 0) + 1;
    (this.farmFruitSprites || []).forEach(s => s.destroy());
    this.farmFruitSprites = [];
    this.farmFruitAtlasKey = null;

    if (this.farmGroundSprite?.active) {
      const groundKey = crop?.water ? 'farm-ground-wet' : 'farm-ground-dry';
      if (this.textures.exists(groundKey)) {
        this.farmGroundSprite.setTexture(groundKey).setOrigin(0, 0).setDisplaySize(640, 640).setVisible(true);
      } else {
        this.farmGroundSprite.setVisible(false);
      }
    }

    const stage = MeguFarm.stage(crop);
    const key = `farm-stage-${stage}`;
    if (stage && this.textures.exists(key)) this.farmStageSprite.setTexture(key).setVisible(true);
    else this.farmStageSprite.setVisible(false);
    if (crop && !crop.ready && !crop.pests && this.textures.exists('farm-weed')) this.farmWeedSprite.setTexture('farm-weed').setVisible(true);
    else this.farmWeedSprite.setVisible(false);

    if (crop?.ready) {
      const item = (this.foodDefs || []).find(f => String(f.id) === String(crop.fruitId)) || this.farmFruit(crop.quality);
      if (item && !crop.fruitId) { crop.fruitId = item.id; persistGameAttributes(); }
      const atlas = item && this.findTransientAtlasConfig(item.key);
      if (atlas) {
        this.farmFruitAtlasKey = item.key;
        this.loadTransientAtlas(atlas).then(ok => {
          if (!ok || !this.farmRoomReady || this.farmRoomClosing || token !== this.farmPreviewToken || !this.textures.exists(item.key) || !this.textures.get(item.key).has(item.frame)) return;
          // Final-stage artwork: 236 x 122, canopy centers at approximately (40,52), (118,52), (196,52).
          const tree = this.farmStageSprite;
          for (const u of [40 / 236, 118 / 236, 196 / 236]) {
            this.farmFruitSprites.push(
              this.add.image(
                tree.x + (u - 0.5) * tree.displayWidth,
                tree.y - (1 - 52 / 122) * tree.displayHeight,
                item.key,
                item.frame
              ).setDisplaySize(60, 60).setDepth(50000.8).setScrollFactor(0)
            );
          }
        });
      }
    }

    const growing = !!crop && !crop.ready;
    const enabled = {
      sow: !crop,
      harvest: !!crop?.ready,
      day: growing,
      water: growing && !crop.water,
      pests: growing && !crop.pests,
      fertilizer: growing && Number(crop.elapsed) === 0 && !crop.fertilized
    };
    for (const [k, b] of Object.entries(this.farmButtons)) {
      const on = enabled[k];
      b.rect.input.enabled = on;
      b.rect.setVisible(on).setAlpha(on ? 1 : 0.55);
      b.text.setVisible(on).setAlpha(on ? 1 : 0.55);
    }
    if (this.farmToolZones) {
      for (const [k, zone] of Object.entries(this.farmToolZones)) {
        if (zone?.input) zone.input.enabled = !!enabled[k];
      }
    }
    if (this.farmTaskChecks) {
      const done = {
        sow: !!crop,
        fertilizer: !!crop && (crop.fertilized === true || Number(crop.elapsed) >= 1 || !!crop.ready),
        water: !!crop && (crop.water === true || !!crop.ready),
        pests: !!crop && (crop.pests === true || !!crop.ready)
      };
      for (const [k, check] of Object.entries(this.farmTaskChecks)) {
        if (check?.mark?.active) check.mark.setText(done[k] ? '✓' : '');
      }
    }
  },
  updateFarmRoom(time, delta) {
    if (!this.farmRoomReady || this.farmRoomClosing) return;
    if (this.syncFarmDay()) this.refreshFarmRoom();
    if (this.levelUpRewardState) return;
    this.updateHomePetMovement(time);
    this.updateHomePetFacing(time);
    this.renderHomeCharacter(time, delta);
  },
  closeFarmRoom() {
    if (!this.farmRoomReady || this.farmRoomClosing || this.levelUpRewardState) return;
    this.farmRoomClosing = true;
    MeguRoomCommon.fadeOut(this.cameras.main, 250, () => {
      this.farmPreviewToken = (this.farmPreviewToken || 0) + 1;
      (this.farmFruitSprites || []).forEach(s => s.destroy());
      this.farmFruitSprites = [];
      this.farmFruitAtlasKey = null;
      this.farmGroundSprite = null;
      this.farmStageSprite = this.farmWeedSprite = null;
      this.farmToolZones = null;
      this.farmTaskChecks = null;
      MeguRoomCommon.destroy(this.farmRoomObjects);
      this.farmRoomObjects = [];
      Object.assign(this.pet, this.farmHomePosition);
      Object.assign(this.target, this.farmHomePosition);
      this.wander = this.clickMoveActive = false;
      this.farmRoomReady = this.farmRoomActive = this.farmRoomClosing = false;
      if (this.room?.input) this.room.input.enabled = true;
      MeguRoomCommon.navigation(this, true, true);
      MeguRoomCommon.idle(this.meguRenderer, this.pet.x, this.pet.y, this.look > 0, 4.15, 4.14);
      this.syncMeguMenuVisibility();
      this.updateAccessoryHomeOverlay();
      this.releaseUnusedFoodAtlases();
      this.nextMeguVoiceAt = this.time.now + 5000;
      this.cameras.main.fadeIn(250, 0, 0, 0);
    });
  }
});
/* Tester-only Sumo and race debug controls. */
Object.assign(Main.prototype, {
    openSumoDebugMenu() {
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      if (this.sumoDebugMenuObjects && this.sumoDebugMenuObjects.length) return;
      const selected = this.characterDefs && (this.characterDefs[getCharacterIndex(this.characterDefs)] || this.characterDefs[0]);
      const characterId = String(selected && selected.id || 'ID1');
      const record = getSumoCharacterStatRecord(characterId, GAME_ATTRIBUTES.shiny === true);
      const objects = [];
      this.sumoDebugMenuObjects = objects;
      const add = object => { objects.push(object); return object; };
      add(this.add.rectangle(320, 370, 500, 490, 0x21152c, 0.99).setStrokeStyle(3, 0xffe7ac).setDepth(90));
      add(this.add.text(320, 225, 'SUMO DEBUG TOOLS', { ...textStyle(20), fontStyle:'bold', color:'#fff2d6' }).setOrigin(0.5).setDepth(91));
      add(this.add.text(320, 270, `Applies to ${characterId}${GAME_ATTRIBUTES.shiny ? ' (Shiny)' : ''}`, { ...textStyle(12), color:'#ffffff' }).setOrigin(0.5).setDepth(91));
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        objects.forEach(object => { if (object && object.destroy) object.destroy(); });
        this.sumoDebugMenuObjects = null;
      };
      const makeButton = (x, y, label, color, action) => {
        const plate = add(this.add.rectangle(x, y, 205, 48, color, 1).setStrokeStyle(2, 0xffffff).setDepth(92).setInteractive({ useHandCursor:true }));
        add(this.add.text(x, y, label, { ...textStyle(13), color:'#ffffff', fontStyle:'bold', align:'center', wordWrap:{width:185} }).setOrigin(0.5).setDepth(93));
        plate.on('pointerdown', () => { if (closed) return; action(); close(); });
      };
      makeButton(205, 345, 'RESET: ALL STATS 5\nRANK: BOTTOM', 0x8a4f42, () => {
        const career = GAME_ATTRIBUTES.sumoCareer || (GAME_ATTRIBUTES.sumoCareer = {});
        career.rankIndex = 0;
        career.rankPoints = 0;
        career.promotion = null;
        career.wins = 0;
        career.losses = 0;
        career.ozekiDefeats = 0;
        record.training = { power:0, agility:0, technique:0, endurance:0 };
        delete record.debugMaxed;
        record.stats = { power:5, agility:5, technique:5, endurance:5 };
        
        save();
      });
      makeButton(435, 345, `MAX ALL STATS\nP/E ${getCharacterStatCap('power', characterId, GAME_ATTRIBUTES.shiny === true)} · A/T ${getCharacterStatCap('agility', characterId, GAME_ATTRIBUTES.shiny === true)}`, 0x477e55, () => {
        record.stats = { power:getCharacterStatCap('power', characterId, GAME_ATTRIBUTES.shiny === true), endurance:getCharacterStatCap('endurance', characterId, GAME_ATTRIBUTES.shiny === true), agility:getCharacterStatCap('agility', characterId, GAME_ATTRIBUTES.shiny === true), technique:getCharacterStatCap('technique', characterId, GAME_ATTRIBUTES.shiny === true) };
        save();
      });
      makeButton(205, 410, 'DEMOTE TO OZEKI', 0x8a4f42, () => {
        const career = GAME_ATTRIBUTES.sumoCareer || (GAME_ATTRIBUTES.sumoCareer = {});
        const ozekiIndex = SUMO_RANKS.findIndex(rank => rank.title === 'Ozeki' && rank.side === 'East');
        if (ozekiIndex < 0) return;
        career.rankIndex = ozekiIndex;
        career.rankPoints = 0;
        career.promotion = null;
        career.ozekiDefeats = 0;
        save();
      });
      makeButton(435, 410, 'REFRESH DAI YOKOZUNA DAILY LIMIT', 0x8a6b32, () => {
        const career = GAME_ATTRIBUTES.sumoCareer || (GAME_ATTRIBUTES.sumoCareer = {});
        career.daiYokozunaChallengeDay = '';
        save();
      });
      makeButton(320, 475, 'REFRESH BOSS RACE DAILY LIMIT', 0x8a6b32, () => {
        GAME_ATTRIBUTES.lastBossRaceDay = '';
        save();
      });
      makeButton(320, 535, 'REFRESH STROLL COOLDOWN', 0x8a6b32, () => {
        if (!meguHasRole('tester')) return;
        GAME_ATTRIBUTES.walkCooldownUntil = 0;
        save();
      });
      const cancel = add(this.add.rectangle(320, 595, 130, 34, 0x65566b, 1).setStrokeStyle(1, 0xffffff).setDepth(92).setInteractive({ useHandCursor:true }));
      add(this.add.text(320, 595, 'CLOSE', { ...textStyle(11), color:'#ffffff', fontStyle:'bold' }).setOrigin(0.5).setDepth(93));
      cancel.on('pointerdown', close);
    },
});

Object.assign(Main.prototype, {
initializeDebugControls() {
    this.gameAttributesPanel = null;
    this.gameAttributesText = null;
    this.setSatietyZeroButton = this.add.text(278, 12, 'Satiety = 0', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#8A3D35', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.setSatietyZeroButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      GAME_ATTRIBUTES.satiety = 0;
      save();
      this.updateGameAttributeDisplay();
    });

    this.setHealthZeroButton = this.add.text(365, 12, 'Health = 0', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#8A3D35', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.setHealthZeroButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      GAME_ATTRIBUTES.health = 0;
      save();
      this.updateGameAttributeDisplay();
    });
    this.resetLevelFriendshipButton = this.add.text(278, 42, 'Level = 0', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#8A3D35', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.resetLevelFriendshipButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      GAME_ATTRIBUTES.level = 0;
      GAME_ATTRIBUTES.friendship = 0;
      GAME_ATTRIBUTES.max_friendship = this.getFriendshipRequirement(0);
      save();
      this.updateGameAttributeDisplay();
    });
    this.giveAllInventoryDebugButton = this.add.text(365, 42, 'Give 99 of all', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#356B4A', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.giveAllInventoryDebugButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      (this.foodDefs || []).forEach(item => this.addFoodToInventory(item.id, 99, 'game'));
      (this.furnitureDefs || []).forEach(item => this.addFurnitureToInventory(item.id, 99, 'game'));
      (MEGU_CONSUMABLE_ITEM_KEYS || []).forEach(key => {
        GAME_ATTRIBUTES[key] = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES[key]) || 0)) + 99;
      });
      const houseIds = (BG || []).map(item => String(item.id));
      GAME_ATTRIBUTES.unlocked_backgrounds = [...new Set([
        ...(GAME_ATTRIBUTES.unlocked_backgrounds || []).map(String), ...houseIds
      ])];
      save();
      this.updateMedicineHud?.();
      if (this.foodOpen) this.updateFoodMenu();
      if (this.fOpen) this.updateFurnitureMenu();
    });
    this.clearInventoryAndHousesDebugButton = this.add.text(278, 72, 'Clear inventory + houses', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#8A3D35', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.clearInventoryAndHousesDebugButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      GAME_ATTRIBUTES.food_store = [];
      GAME_ATTRIBUTES.furniture_store = [];
      (MEGU_CONSUMABLE_ITEM_KEYS || []).forEach(key => { GAME_ATTRIBUTES[key] = 0; });
      GAME_ATTRIBUTES.furn = [];
      // Remove saved house-memory cards as well as owned house unlocks.
      try { localStorage.removeItem(HOUSE_LAYOUTS_KEY); } catch (error) {
        console.warn('[MEGU] Could not clear saved house layouts:', error);
      }
      const firstHouseId = BG && BG.length ? String(BG[0].id) : '1';
      GAME_ATTRIBUTES.unlocked_backgrounds = [firstHouseId];
      GAME_ATTRIBUTES.bg = 0;
      if (this.roomBg && this.roomBg.active && BG && BG[0] && this.textures.exists(BG[0].key)) {
        this.roomBg.setTexture(BG[0].key).setOrigin(0, 0).setDisplaySize(640, 640).setVisible(true);
        this.activeBackgroundKey = BG[0].key;
      }
      (this.furnitureSprites || []).forEach(sprite => { if (sprite && sprite.active) sprite.destroy(); });
      (this.furniturePositionLabels || []).forEach(label => { if (label && label.active) label.destroy(); });
      (this.furnitureAnimationFrameLabels || []).forEach(label => { if (label && label.active) label.destroy(); });
      this.furnitureSprites = [];
      this.furniturePositionLabels = [];
      this.furnitureAnimationFrameLabels = [];
      save();
      this.updateMedicineHud?.();
      this.updateGameAttributeDisplay();
      if (this.foodOpen) this.updateFoodMenu();
      if (this.fOpen) this.updateFurnitureMenu();
      if (this.bOpen) this.updateBackgroundMenu();
    });
    this.addFiftyLevelsFriendshipDebugButton = this.add.text(278, 102, '+50 Levels Friendship', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#356B4A', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.addFiftyLevelsFriendshipDebugButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      if (this.levelUpRewardState) return;
      const currentLevel = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.level) || 0));
      const currentProgress = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.friendship) || 0));
      let friendshipForFiftyLevels = 0;
      for (let levelOffset = 0; levelOffset < 50; levelOffset += 1) {
        friendshipForFiftyLevels += this.getFriendshipRequirement(currentLevel + levelOffset);
      }
      // Account for current partial progress so this advances exactly 50 levels.
      const friendshipToAdd = Math.max(0, friendshipForFiftyLevels - currentProgress);
      this.addFriendship(friendshipToAdd, 'debug-level-boost');
    });
    // Tester-only evolution controls, independent of medicine and daily charge.
    this.debugEvolveButton = this.add.text(278, 132, 'EVOLVE', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#356B4A', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.debugEvolveButton.on('pointerdown', (pointer, x, y, event) => {
      event?.stopPropagation?.();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      if (this.evolutionTransition?.active || this.evolutionPickerObjects?.length) return;
      const current = this.characterDefs[getCharacterIndex(this.characterDefs)];
      const candidates = this.getEvolutionCandidates(String(current?.id || GAME_ATTRIBUTES.petId || ''));
      if (candidates.length > 1) this.openEvolutionPicker(candidates);
      else if (candidates.length === 1) this.switchMeguById(candidates[0], 'evolve'); else if (!candidates.length) this.showTopMessage('No evolution available');
    });
    this.debugDevolveButton = this.add.text(365, 132, 'DEVOLVE', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#8A3D35', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.debugDevolveButton.on('pointerdown', (pointer, x, y, event) => {
      event?.stopPropagation?.();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      if (this.evolutionTransition?.active || this.evolutionPickerObjects?.length) return;
      const current = this.characterDefs[getCharacterIndex(this.characterDefs)];
      const key = this.normalizeMeguId(String(current?.id || GAME_ATTRIBUTES.petId || ''));
      const row = (this.meguDescriptionRows || []).find(item =>
        this.normalizeMeguId(item?.id) === key);
      const previous = String(row?.degeneration ?? '').trim();
      if (!previous || !this.switchMeguById(previous, 'devolve')) this.showTopMessage('No previous evolution available');
    });
    // Tester-only charging controls. Use the same path as a normal charge so
    // the power-charge animation and evolution threshold remain consistent.
    this.debugGiveChargeButton = this.add.text(278, 162, '+1 Charge', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#356B4A', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.debugGiveChargeButton.on('pointerdown', (pointer, x, y, event) => {
      event?.stopPropagation?.();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      if (this.evolutionTransition?.active || this.pendingFullChargeEvolution || this.evolutionPickerObjects?.length) return;
      if (GAME_ATTRIBUTES.allowEvolution === false && Number(GAME_ATTRIBUTES.charge) >= 3) return;
      this.addEvolutionCharge(1);
      persistGameAttributes();
      this.updateGameAttributeDisplay();
    });
    this.debugRedoDailyLoginButton = this.add.text(365, 162, 'Redo Daily Login', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#356B4A', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.debugRedoDailyLoginButton.on('pointerdown', (pointer, x, y, event) => {
      event?.stopPropagation?.();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      if (typeof meguCloudReady !== 'undefined' && !meguCloudReady) return;
      if (this.evolutionTransition?.active || this.pendingFullChargeEvolution || this.evolutionPickerObjects?.length) return;
      GAME_ATTRIBUTES.lastDailyChargeDay = '';
      // Persist the reset even when Allow Charging is disabled or the meter
      // is full, so the pending daily claim is available later.
      persistGameAttributes();
      this.checkDailyCharge?.();
      this.updateGameAttributeDisplay();
    });
    this.debugReduceThirstButton = this.add.text(278, 192, '-25 Thirst', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#8A3D35', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.debugReduceThirstButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;
      const currentThirst = Number.isFinite(Number(GAME_ATTRIBUTES.thirst)) ? Number(GAME_ATTRIBUTES.thirst) : 100;
      GAME_ATTRIBUTES.thirst = Phaser.Math.Clamp(currentThirst - 25, 0, 100);
      save();
      this.updateGameAttributeDisplay();
    });
this.debugPassDayButton = this.add.text(365, 192, 'Pass a Day', {
      fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
      backgroundColor: '#3B6E4C', padding: { x: 7, y: 5 }
    }).setOrigin(0, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
    this.debugPassDayButton.on('pointerdown', (pointer, localX, localY, event) => {
      if (event && event.stopPropagation) event.stopPropagation();
      if (typeof meguHasRole !== 'function' || !meguHasRole('tester')) return;

      // Reset daily charge & natural evolution once-per-day locks.
      GAME_ATTRIBUTES.lastDailyChargeDay = '';
      GAME_ATTRIBUTES.lastNaturalEvolutionDay = '';

      // Reset Gym daily free training allowance.
      GAME_ATTRIBUTES.sumoTrainingLastFreeDay = '';
      GAME_ATTRIBUTES.sumoTrainingFreeCount = 0;

      // Advance active Farm crop by 1 day (if growing).
      if (GAME_ATTRIBUTES.farmCrop && !GAME_ATTRIBUTES.farmCrop.ready) {
        GAME_ATTRIBUTES.farmCrop.day = (Number(GAME_ATTRIBUTES.farmCrop.day) || 0) - 1;
      }

      if (!this.dailyChargeAnimationRun) this.pendingFullChargeEvolution = false;
      // Reset 30-day login bonus claim day and re-trigger its check.
      if (GAME_ATTRIBUTES.loginBonus && typeof GAME_ATTRIBUTES.loginBonus === 'object') {
        GAME_ATTRIBUTES.loginBonus.lastClaimDay = '';
        // Uncomment if you want Pass a Day to restart the 30-day cycle after day 30:
        // if (GAME_ATTRIBUTES.loginBonus.claimed >= 30) GAME_ATTRIBUTES.loginBonus.claimed = 0;
      }
      this.resetLoginBonusCheck?.();
      save();
      this.checkDailyCharge?.();
      this.updateGameAttributeDisplay();
      this.showMeguMessage?.('Passed 1 day (debug).', true, 2000, true);
    });
    const debugControls = [this.setSatietyZeroButton, this.setHealthZeroButton,
      this.resetLevelFriendshipButton, this.giveAllInventoryDebugButton,
      this.clearInventoryAndHousesDebugButton, this.addFiftyLevelsFriendshipDebugButton,
      this.debugEvolveButton, this.debugDevolveButton,
      this.debugGiveChargeButton, this.debugRedoDailyLoginButton,
      this.debugReduceThirstButton, this.debugPassDayButton];
    const showDebug = typeof meguHasRole === 'function' && meguHasRole('tester');
    this.debugControls = debugControls;
    debugControls.forEach(control => {
      if (!control) return;
      control.setVisible(showDebug);
      if (control.input) control.input.enabled = showDebug;
    });
    const debugAllowed = typeof meguHasRole === 'function' && meguHasRole('tester');
    debugControls.forEach(control => {
      control.setVisible(debugAllowed);
      if (control.input) control.input.enabled = debugAllowed;
    });
    if (typeof meguHasRole === 'function' && meguHasRole('tester')) {
      this.meguHitboxToggleButton = this.add.text(430, 592, 'HITBOXES: OFF', {
        fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
        backgroundColor: '#49334f', padding: { x: 7, y: 5 }
      }).setOrigin(0, 0).setDepth(50030).setScrollFactor(0).setInteractive({ useHandCursor: true });
      this.meguHitboxToggleButton.on('pointerdown', (pointer, localX, localY, event) => {
        if (event?.stopPropagation) event.stopPropagation();
        const active = window.meguHitboxDebug?.toggle() || false;
        this.meguHitboxToggleButton.setText(`HITBOXES: ${active ? 'ON' : 'OFF'}`);
      });
    }
    if (typeof meguHasRole === 'function' && meguHasRole('admin')) {
      this.meguAdminButton = this.add.text(430, 620, 'ADMIN', {
        fontFamily: 'Arial, sans-serif', fontSize: '11px', color: '#FFFFFF',
        backgroundColor: '#49334f', padding: { x: 7, y: 5 }
      }).setOrigin(1, 0).setDepth(30.2).setInteractive({ useHandCursor: true });
      this.meguAdminButton.on('pointerdown', (pointer, localX, localY, event) => {
        if (event?.stopPropagation) event.stopPropagation();
        openMeguAdminManager();
      });
    }
  }
});

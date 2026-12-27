/* MeguCareCharging: Main-scene methods extracted from game.js. */
Object.assign(Main.prototype, {
    
    openChargingRoom() {
      if (this.chargingRoomActive || this.chargingRoomClosing) return;
      this.closeFooterMenu();
      this.chargingRoomActive = true;
      this.chargingRoomClosing = false;
      this.endPetting();
      // Prevent the home navigation hitboxes from receiving input while the
      // Charging Room is active. Options is intentionally left available.
      MeguRoomCommon.navigation(this, false);
      this.chargingRoomObjects = [];
      this.chargingRoomBlinkUntil = 0;
      this.chargingRoomNextBlinkAt = (this.time ? this.time.now : 0) + Phaser.Math.Between(2200, 4800);
      MeguRoomCommon.silence(this);
      if (this.dailyChargeAnimationRun) this.dailyChargeAnimationRun.cleanup();
      this.pendingFullChargeEvolution = false;
  
      const camera = this.cameras && this.cameras.main;
      const buildRoom = () => {
        if (!this.chargingRoomActive) return;
        const add = MeguRoomCommon.track(this.chargingRoomObjects);
        // The Charging Room background replaces only the 640x640 play area.
        // Keep the stats panel and bottom menu UI below the game screen visible.
        add(MeguRoomCommon.background(this, 'charging-room-background', 0x000000));
        const atlasKey = meguTextureKey(GAME_ATTRIBUTES.petId || 'ID1', GAME_ATTRIBUTES.shiny === true);
        const texture = this.textures.exists(atlasKey) ? this.textures.get(atlasKey) : null;
        const renderer = this.meguRenderer;
        if (this.characterSprite && this.characterSprite.active && texture && renderer && !renderer.destroyed) {
          // Let MeguRenderer own atlas frames, eye layers, blink timing and the
          // ground shadow. The Charging Room changes only renderer state,
          // position and outer display depth.
          renderer.setAtlas(atlasKey);
          MeguRoomCommon.idle(renderer, 150, 442, false, 50001, 50000.5);
        }
  
        const addButton = (id, x, y, width, height, callback) => {
          const zone = MeguMenuLayouts.zone(this, 'charging_room', id, { x, y, width, height })
            .setScrollFactor(0).setDepth(50020).setInteractive({ useHandCursor: true });
          zone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.medicineConfirmationObjects || this.menuOpen || this.evolutionTransition?.active || this.chargingRoomClosing) return;
            callback();
          });
          add(zone);
          return zone;
        };
  
        addButton('random_evolution', 363, 67, 85, 85, () => this.confirmChargingAction('randomly evolve', 'betaVoltamin', 'Beta-Voltamin', () => this.evolveRandom()));
        addButton('devolution', 505, 67, 85, 85, () => this.confirmChargingAction('devolve', 'devoMedicine', 'Devolution Medicine', () => this.devolution()));
        addButton('super_evolution', 363, 229, 85, 85, () => this.openSuperEvolutionMenu());
        addButton('super_devolution', 505, 229, 85, 85, () => this.openSuperDevolutionPicker());
        addButton('shiny', 363, 395, 85, 85, () => this.confirmChargingAction('change shiny form', 'rainbowZ', 'Rainbow Z', () => this.toggleShinyForm()));
  
        const getPowerKey = () => (GAME_ATTRIBUTES.allowEvolution ? 'evolution-enable-icon' : 'evolution-block-icon');
        const getPowerTextKey = () => (GAME_ATTRIBUTES.allowEvolution ? 'evolution-allow-text' : 'evolution-block-text');
        const powerKey = getPowerKey();
        const powerHitbox = MeguMenuLayouts.button(this, 'charging_room', 'evolution_toggle', { x: 505, y: 395, width: 85, height: 85 });
        if (this.textures.exists(powerKey)) {
          const power = add(this.add.image(0, 0, powerKey)
            .setPosition(
              powerHitbox.x + powerHitbox.width / 2,
              powerHitbox.y + powerHitbox.height / 2
            )
            .setDisplaySize(powerHitbox.width, powerHitbox.height)
            .setDepth(50019)
            .setScrollFactor(0));
          this.chargingRoomPowerImage = power;
        }
        const powerTextKey = getPowerTextKey();
        if (this.textures.exists(powerTextKey)) {
          const powerLabel = add(this.add.image(
            powerHitbox.x + powerHitbox.width / 2,
            powerHitbox.y + powerHitbox.height + 15,
            powerTextKey
          ).setOrigin(0.5, 0).setDepth(50019).setScrollFactor(0));
          this.chargingRoomPowerLabel = powerLabel;
        }

        addButton('evolution_toggle', powerHitbox.x, powerHitbox.y, powerHitbox.width, powerHitbox.height, () => {
          this.confirmChargingAction(GAME_ATTRIBUTES.allowEvolution ? 'disable evolution' : 'enable evolution', null, null, () => {
            GAME_ATTRIBUTES.allowEvolution = !GAME_ATTRIBUTES.allowEvolution;
            if (!GAME_ATTRIBUTES.allowEvolution) this.pendingFullChargeEvolution = false;
            const key = getPowerKey();
            if (this.chargingRoomPowerImage && this.chargingRoomPowerImage.active && this.textures.exists(key)) {
              this.chargingRoomPowerImage.setTexture(key).setDisplaySize(powerHitbox.width, powerHitbox.height);
            }
            const textKey = getPowerTextKey();
            if (this.chargingRoomPowerLabel && this.chargingRoomPowerLabel.active && this.textures.exists(textKey)) {
              this.chargingRoomPowerLabel.setTexture(textKey);
            }
            persistGameAttributes();
            // A daily reward blocked at 3 charges remains pending until
            // evolution is enabled; lower charges are awarded normally.
            if (GAME_ATTRIBUTES.allowEvolution) {
              this.checkDailyCharge?.();
              // Also handle a fourth charge already stored before the toggle.
              if (Number(GAME_ATTRIBUTES.charge) >= 4) this.addEvolutionCharge?.(0);
            }
          });
        });
        addButton('close', 571, 574, 63, 52, () => this.closeChargingRoom());
  
      };
  
      if (camera) {
        camera.once('camerafadeoutcomplete', () => {
          buildRoom();
          camera.fadeIn(300, 0, 0, 0);
        });
        camera.fadeOut(300, 0, 0, 0);
      } else buildRoom();
    },
    confirmChargingAction(action, itemKey, itemName, onConfirm) {
      if (this.medicineConfirmationObjects || !this.chargingRoomActive || this.chargingRoomClosing) return;
      const quantity = itemKey ? Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES[itemKey]) || 0)) : 0;
      this.openMedicineConfirmation(itemKey, {
        swapButtons: true,
        message: `Do you want to ${action}?\nCosts ${itemKey ? `1 ${itemName} (have ${quantity})` : 'nothing (free)'}.`,
        description: '',
        onConfirm: () => {
          if (!this.chargingRoomActive || this.chargingRoomClosing || this.evolutionTransition?.active) return;
          if (itemKey && !(Number(GAME_ATTRIBUTES[itemKey]) >= 1)) {
            this.showMedicineNotice(`You need ${itemName}`);
            return;
          }
          onConfirm();
        }
      });
    },
    closeChargingRoom(afterClose = null) {
      if (!this.chargingRoomActive || this.chargingRoomClosing) return;
      this.chargingRoomClosing = true;
      const camera = this.cameras && this.cameras.main;
      const finish = () => {
        MeguRoomCommon.destroy(this.chargingRoomObjects);
        this.chargingRoomObjects = [];
        this.meguRenderer?.setDepth(4.15);
        this.chargingRoomPowerImage = null;
        this.chargingRoomPowerLabel = null;        
        this.chargingRoomActive = false;
        this.chargingRoomClosing = false;
        // Restore the four home navigation hitboxes only after leaving the room.
        MeguRoomCommon.navigation(this, true);
        this.meguRenderer?.setDepth(4.15);
        this.syncMeguMenuVisibility();
        this.nextMeguVoiceAt = this.time ? this.time.now + Phaser.Math.Between(5000, 10000) : null;
        if (afterClose) afterClose();
        if (camera) camera.fadeIn(300, 0, 0, 0);
      };
      if (camera) {
        camera.once('camerafadeoutcomplete', finish);
        camera.fadeOut(250, 0, 0, 0);
      } else finish();
    },
    setChargingRoomCharacterPosition() {
      const renderer = this.meguRenderer;
      if (!this.chargingRoomActive || !renderer || renderer.destroyed || !renderer.sprite?.active) return;
      // Fixed Charging Room anchor; do not inherit the normal Home pet coordinates.
      // Position and facing are routed through MeguRenderer so its eyes and
      // ground shadow stay synchronized without scene-level child manipulation.
      renderer.setPosition(150, 442);
      renderer.setFlipX(false);
      renderer.setRotation(0);
      renderer.update(this.time ? this.time.now : 0, 0);
    },
    updateChargingRoom(time, delta = 16) {
      if (!this.chargingRoomActive || !this.characterSprite || !this.characterSprite.active) return;
      const renderer = this.meguRenderer;
      if (!renderer || renderer.destroyed) return;
      // The Charging Room background is at depth 50000; the renderer container
      // (not its child sprites) must be above it. The renderer owns idle frames,
      // blink timing, eye alignment and its scaled ground shadow.
      renderer.setDepth(50001, 50000.5);
      renderer.setRotation(0);
      renderer.setFlipX(false);
      renderer.setVisible(true);
      if (!renderer.animation || renderer.animation !== 'standing') {
        renderer.playAnimation('standing', { frameDuration: 500 });
      }
      renderer.update(time, delta);
      // Atlas swaps after evolution can reset the sprite to Home coordinates.
      this.setChargingRoomCharacterPosition();
    },
    handleCareMenuAction(action) {
      if (!this.footerMenuOpen) return;
      // Remove the modal and all hitboxes before another menu or edit mode opens.
      this.closeFooterMenu();
      switch (action) {
        case 'food':
          this.toggleFood(true);
          break;
        case 'furniture':
          this.toggleFurn(true);
          break;
        case 'accessory':
          this.openAccessoryPicker();
          break;
        case 'clearFurniture':
          this.clearAllFurnitureFromCareMenu();
          break;
        case 'editFurniture':
          this.closeOtherPickersForFooterMenu();
          this.editIdx = -1;
          this.setEdit(true);
          break;
        case 'background':
          this.toggleBg(true);
          break;
        case 'bath':
          this.startBathMode();
          break;
        case 'clean':
          this.startCleanMode();
          break;
        case 'evolve':
          // The Care-menu Evolution button opens the full Super Evolution
          // character picker, allowing direct selection of any available ID.
          // Automatic charge-based evolution continues to use its own candidate flow.
          this.toggleMenu(true);
          break;
        case 'devolve':
          this.devolution();
          break;
        case 'evolveRandom':
          this.evolveRandom();
          break;
        case 'jukebox':
          this.startJukeboxPlacement();
          break;
        case 'messageBoard':
          if ((GAME_ATTRIBUTES.furn || []).some(object => object && this.getFurnitureDefinitionForObject(object)?.boardFlag === true)) {
            this.showMeguMessage('message board already placed', false, 0, true);
            break;
          }
          const chalkboard = (this.furnitureDefs || []).find(def => def.boardFlag === true);
          if (!chalkboard) {
            console.warn('[MEGU] Message board furniture not found: set board_flag to 1 in furniture_description.json and include its thumbnail atlas.');
            this.showMeguMessage('message board unavailable', false, 0, true);
            break;
          }
          this.startEdit(chalkboard, false);
          break;
        case 'layoutSave':
          this.openLayoutMemoryUi('save');
          break;
        case 'layoutLoad':
          this.openLayoutMemoryUi('load');
          break;
        case 'nameChange':
          this.openNameChangeUi();
          break;
        case 'close':
          // The Care window is already closed; the room returns to its default view.
          break;
      }
    },
    clearAllFurnitureFromCareMenu() {
      // This command intentionally removes every placed prop, including food used as furniture.
      this.closeFooterMenu();
      this.closeOtherPickersForFooterMenu();
      (this.furnitureSprites || []).forEach(sprite => { if (sprite && sprite.active) sprite.destroy(); });
      (this.furniturePositionLabels || []).forEach(label => { if (label && label.active) label.destroy(); });
      (this.furnitureAnimationFrameLabels || []).forEach(label => { if (label && label.active) label.destroy(); });
      this.furnitureSprites = [];
      this.furniturePositionLabels = [];
      this.furnitureAnimationFrameLabels = [];
      GAME_ATTRIBUTES.furn = [];
      this.furnitureDepthOrder = [];
      this.furnitureDepthOrderInitialized = true;
      this.editIdx = -1;
      this.drag = null;
      this.lastFurnitureClick = null;

      for (const item of placed) {
        if (!item) continue;
        if (item.kind !== 'food' && item.furnitureId != null && String(item.furnitureId) !== '99998') {
          this.addFurnitureToInventory?.(item.furnitureId, 1, item.source || 'game');
        }
      }

      this.syncFurnitureDepthOrderRanks();
      this.releaseUnusedFurnitureImages();
      this.releaseUnusedFoodAtlases();
      save();
    }
});
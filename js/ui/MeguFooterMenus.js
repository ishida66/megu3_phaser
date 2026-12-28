/* MeguFooterMenus: Main-scene methods extracted from game.js. */
Object.assign(Main.prototype, {
openFooterMenu(kind, options = {}) {
      // Bottom-bar menus are unavailable in Friend Visit; RETURN HOME is the
      // only room control besides petting the player's MEGU.
      if (this.visitingHouse || this.friendHouseTransition) return;
      if (MeguRyokan.enrolled() && !['store','options','settings_credits'].includes(kind)) return;
      if (GAME_ATTRIBUTES.inDaycare === true && !['care','store','options','settings_credits'].includes(kind)) return;
      if (!options.skipPrepare && !this.prepareForExternalInteraction(true)) return;
      const menuConfig = {
        care: { key: 'menu-care', label: 'Care menu' },
        care_furniture: { key: 'menu-care-furniture', label: 'House design menu' },
        options: { key: 'menu-options', label: 'Settings menu' },
        settings_credits: { key: 'menu-settings-credits', label: 'Credits menu' },
        outing: { key: 'menu-outing', label: '' },
        megu: { key: 'menu-megu', label: '' },
        megu_potions: { key: 'menu-megu-potions', label: 'Potions menu' },
        store: { key: 'menu-store', label: 'Store menu' }
      }[kind];
      if (!menuConfig) return;
      const objects = this.beginFooterMenu({ closePickers: true });
      this.activeFooterMenu = kind;
      const isCareMenu = kind === 'care';
      const isCareFurnitureMenu = kind === 'care_furniture';
      const isOutingMenu = kind === 'outing';
      const isOptionsMenu = kind === 'options';
      const isSettingsCreditsMenu = kind === 'settings_credits';
      const isMeguMenu = kind === 'megu';
      const isMeguPotionsMenu = kind === 'megu_potions';
      const isStoreMenu = kind === 'store';
      const isArtworkMenu = isCareMenu || isCareFurnitureMenu || isOutingMenu || isMeguMenu || isMeguPotionsMenu || isStoreMenu || isOptionsMenu || isSettingsCreditsMenu;
      const menuCanvasHeight = isArtworkMenu ? CANVAS_H : H;
      const menuCenterY = menuCanvasHeight / 2;
      const launchMegu = () => { const def=this.characterDefs && (this.characterDefs[getCharacterIndex(this.characterDefs)] || this.characterDefs[0]); if(!def)return def; const paths=meguAssetPaths(def.id,GAME_ATTRIBUTES.shiny===true); return {...def,logicalId:def.id,id:paths.key,image:paths.image,json:paths.json,textureKey:paths.key}; };
      const canAccessPreview = () => typeof meguHasRole === 'function' && meguHasRole('tester');
      const showComingSoon = () => {
        if (typeof this.showMeguMessage === 'function') {
          this.showMeguMessage('Coming soon!', true, 2500, true);
        }
      };
      // Care button coordinates are authored in the Care artwork's own logical
      // 640x950 coordinate space. Convert them through the actual displayed
      // artwork bounds so hitboxes remain aligned if the artwork is scaled.
      let careMenuTransform = { left: 0, top: 0, scaleX: 1, scaleY: 1 };
      let outingMenuTransform = { left: 0, top: 0, scaleX: 1, scaleY: 1 };
      let storeMenuTransform = { left: 0, top: 0, scaleX: 1, scaleY: 1 };
      const shade = this.add.rectangle(W / 2, menuCenterY, W, menuCanvasHeight, 0x080d19, 0.72)
        .setScrollFactor(0).setDepth(30).setInteractive({ useHandCursor: false });
      shade.on('pointerdown', () => { /* Modal shade absorbs clicks without closing. */ });
      objects.push(shade);
  
      if (this.textures.exists(menuConfig.key)) {
        const menuImage = this.add.image(isArtworkMenu ? 0 : W / 2, isArtworkMenu ? 0 : menuCenterY, menuConfig.key)
          .setOrigin(isArtworkMenu ? 0 : 0.5).setScrollFactor(0).setDepth(31);
        const src = this.textures.get(menuConfig.key).getSourceImage();
        const srcW = Math.max(1, src && src.width || menuImage.width);
        const srcH = Math.max(1, src && src.height || menuImage.height);
        // Keep the popup artwork inside the canvas. Hotspots are mapped from
        // the artwork's local logical coordinates to its displayed bounds.
        const scale = isArtworkMenu
          ? Math.min(W / srcW, menuCanvasHeight / srcH)
          : Math.min(1.0, (W - 16) / srcW, (menuCanvasHeight - 16) / srcH);
        menuImage.setScale(scale);
        if (isOptionsMenu) menuImage.setDisplaySize(640, 840);
        if (isArtworkMenu) {
          // Artwork menus are anchored to the screen's top-left corner.
          const artworkTransform = {
            left: menuImage.x,
            top: menuImage.y,
            scaleX: menuImage.displayWidth / W,
            scaleY: menuImage.displayHeight / CANVAS_H
          };
          if (isCareMenu || isCareFurnitureMenu) careMenuTransform = artworkTransform;
          else if (isOutingMenu) outingMenuTransform = artworkTransform;
          else if (isStoreMenu) {
            // Store artwork is anchored at canvas (0,0) and sized to the
            // 640x840 logical menu canvas, matching the JSON hitbox coordinates.
            storeMenuTransform = { left: 0, top: 0, scaleX: 1, scaleY: 1 };
            console.info('[STORE] Artwork origin=(0,0) canvas; native=', srcW, 'x', srcH,
              'display=', menuImage.displayWidth, 'x', menuImage.displayHeight,
              'scale=', scale);
          }
        }
        // Edit retains click-to-close. Care, Outing, MEGU, Store and Settings stay
        // open unless one of their explicitly defined controls is clicked.
        if (!isCareMenu && !isCareFurnitureMenu && !isOptionsMenu && !isSettingsCreditsMenu && kind !== 'outing' && !isMeguMenu && !isMeguPotionsMenu && !isStoreMenu) {
          menuImage.setInteractive({ useHandCursor: true });
          menuImage.on('pointerdown', () => this.closeFooterMenu());
        }
        objects.push(menuImage);
      } else {
        // Fallback artwork is non-interactive for artwork menus: those menus
        // close only through their explicit controls, even if the PNG is missing.
        const panel = this.add.rectangle(W / 2, menuCenterY, 320, 220, 0x24304f, 1)
          .setStrokeStyle(3, 0xffd34f).setDepth(31);
      if (!isCareMenu && !isCareFurnitureMenu && !isOptionsMenu && !isSettingsCreditsMenu && !isMeguMenu && !isMeguPotionsMenu && !isStoreMenu) {
          panel.setInteractive({ useHandCursor: true });
          panel.on('pointerdown', () => this.closeFooterMenu());
        }
        const fallbackHint = isCareMenu || isCareFurnitureMenu || isOptionsMenu || isSettingsCreditsMenu || isMeguMenu || isMeguPotionsMenu || isStoreMenu ? '' : '\nClick to return';
        const fallbackText = kind === 'outing' ? fallbackHint.trim() : `${menuConfig.label}${fallbackHint}`;
        const title = this.add.text(W / 2, menuCenterY, fallbackText, {
          fontFamily: 'sans-serif', fontSize: '22px', color: '#ffffff', align: 'center',
          lineSpacing: 12
        }).setOrigin(0.5).setDepth(32);
        objects.push(panel, title);
      }
  
      if (kind === 'outing') {
        // Outing artwork and controls use the same top-left anchored local
        // coordinate system as the Care menu (640x840).
        const outingItems = [
          { id: 'sumo', x: 110, y: 153, width: 85, height: 114, enabled: true, action: async () => { this.closeFooterMenu(); const guestCandidates = await fetchMeguPublicCompetitionGuests(); this.scene.pause('default'); this.scene.launch('SumoMinigame', { playerMeguDef: launchMegu(), guestCandidates }); this.scene.bringToTop('SumoMinigame'); } },
          { id: 'jockey', x: 278, y: 153, width: 85, height: 114, enabled: true, action: async () => { this.closeFooterMenu(); const guestCandidates = await fetchMeguPublicCompetitionGuests(); this.scene.pause('default'); this.scene.launch('JockeyMinigame', { playerMeguDef: launchMegu(), pet_name: GAME_ATTRIBUTES.petName || '', guestCandidates }); this.scene.bringToTop('JockeyMinigame'); } },
          { id: 'ball_toss', x: 446, y: 153, width: 85, height: 140, enabled: true, action: () => {
            // Always restart Play Ball from a clean scene state. A previous run
            // can leave the Phaser scene active/paused, in which case launch()
            // alone will not create a fresh minigame session.
            this.closeFooterMenu();
            try { this.scene.stop('BallTossMinigame'); } catch (e) {}
            this.scene.pause('default');
            this.scene.launch('BallTossMinigame', { playerMeguDef: launchMegu() });
            this.scene.bringToTop('BallTossMinigame');
          } },
          { id: 'jump_rope', x: 110, y: 298, width: 85, height: 140, enabled: true, action: () => { this.closeFooterMenu(); this.scene.pause('default'); this.scene.launch('JumpRopeMinigame', { playerMeguDef: launchMegu() }); this.scene.bringToTop('JumpRopeMinigame'); } },
          { id: 'adventure', x: 278, y: 298, width: 85, height: 114, enabled: true, action: () => this.openAdventureModeMenu() },
          { id: 'walk', x: 446, y: 298, width: 85, height: 114, enabled: true, action: () => {
            const playerMeguDef = launchMegu();
            if (!playerMeguDef || this.walkLaunchPending) return;
            this.closeFooterMenu();
            const remaining = Math.max(0, (Number(GAME_ATTRIBUTES.walkCooldownUntil) || 0) - Date.now());
            const launch = () => {
              if (this.walkLaunchPending || GAME_ATTRIBUTES.inDaycare === true) return;
              this.walkLaunchPending = true;
              GAME_ATTRIBUTES.walkCooldownUntil = Date.now() + 8 * 60 * 60 * 1000;
              save();
              this.cameras.main.fadeOut(250, 0, 0, 0);
              this.time.delayedCall(260, () => {
                this.walkLaunchPending = false;
                this.scene.pause('default');
                this.scene.launch('WalkMinigame', { playerMeguDef });
                this.scene.bringToTop('WalkMinigame');
              });
            };
            if (!remaining) { launch(); return; }
            const minutes = Math.ceil(remaining / 60000);
            this.openMedicineConfirmation('elixir', {
              icon: 'elixir-confirm-icon',
              message: `Refresh stroll cooldown? Cost: 3 Elixirs. Holds: ${Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.elixir) || 0))}`,
              description: `Available in ${Math.floor(minutes / 60)}h ${minutes % 60}m. Use 3 Elixirs to stroll now.`,
              onConfirm: () => {
                if (this.walkLaunchPending || GAME_ATTRIBUTES.inDaycare === true) return;
                if ((Number(GAME_ATTRIBUTES.walkCooldownUntil) || 0) > Date.now()) {
                  const held = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.elixir) || 0));
                  if (held < 3) { this.showMeguMessage('Not enough Elixirs.', true, 3000, true); return; }
                  GAME_ATTRIBUTES.elixir = held - 3;
                  if (this.cache.audio.exists('stroll-continuation-sfx')) {
                    try { this.sound.play('stroll-continuation-sfx', { volume: Number(this.sfxVolume ?? 0.7) }); } catch (e) { console.warn('[Walk] Continuation sound failed', e); }
                  }
                }
                launch();
                this.updateGameAttributeDisplay();
              }
            });
          } }, // Walk pick-a-door minigame.
          // Disabled on the new Outing artwork; moved to MEGU menu (function calls preserved).
          { id: 'photo', x: 348, y: 275, width: 85, height: 85, enabled: false, action: () => { this.closeFooterMenu(); this.scene.resume('default'); this.scene.launch('TakePhotoMode', { playerMeguDef: launchMegu() }); this.scene.bringToTop('TakePhotoMode'); } },
          { id: 'invite_friend', x: 487, y: 275, width: 85, height: 85, enabled: false, action: () => this.openFriendInviteMenu() }, // Friend invite (disabled here).
          { id: 'visit_friend', x: 68, y: 405, width: 85, height: 85, enabled: false, action: () => this.openFriendVisitMenu() }, // Friend visit (disabled here).
          { id: 'gym', x: 110, y: 443, width: 85, height: 114, enabled: true, action: () => {
            const playerMeguDef = launchMegu();
            if (!playerMeguDef) return;
            this.closeFooterMenu();
            this.openGymMode(playerMeguDef);
          } }, // Gym.
          { id: 'surf', x: 278, y: 443, width: 85, height: 114, enabled: true, action: () => {
            if (!window.SurfMode) return;
            const playerMeguDef = launchMegu();
            if (!playerMeguDef) return;
            this.closeFooterMenu(); this.scene.pause('default');
            this.scene.launch('SurfMode', { playerMeguDef }); this.scene.bringToTop('SurfMode');
          } }, // Surfing.
          { id: 'farm', x: 446, y: 443, width: 85, height: 114, enabled: true, action: () => {
            if (!canAccessPreview()) { showComingSoon(); return; }
            this.openFarmRoom();
          } },
          { id: 'ryokan', x: 110, y: 588, width: 85, height: 116, enabled: true, action: () => {
            if (!canAccessPreview()) { showComingSoon(); return; }
            this.openRyokan();
          } }
          //{ id: 'farm', x: 446, y: 443, width: 85, height: 114, enabled: true, action: () => this.openFarmRoom() },
          //{ id: 'ryokan', x: 110, y: 588, width: 85, height: 116, enabled: true, action: () => this.openRyokan() }
        ];
        outingItems.forEach(item => {
          const cfg = MeguMenuLayouts.button(this, 'outing', item.id, { x: item.x, y: item.y, width: item.width, height: item.height });
          if (item.enabled === false || cfg.enabled === false) return;
          const x = cfg.hitboxX ?? cfg.x;
          const y = cfg.hitboxY ?? cfg.y;
          const width = cfg.hitboxWidth ?? cfg.width;
          const height = cfg.hitboxHeight ?? cfg.height;
          const zone = this.add.zone(x + width / 2, y + height / 2, width, height)
            .setScrollFactor(0).setDepth(34).setInteractive({ useHandCursor: true });
          zone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.activeFooterMenu !== 'outing') return;
            if (!['farm', 'ryokan', 'photo', 'invite_friend', 'visit_friend'].includes(item.id) &&
                !this.checkThirstForPlay()) return;
            item.action();
          });
          objects.push(zone);
        });
  
        // Quit button in the Outing artwork's local coordinate space.
        const quitCfg = MeguMenuLayouts.button(this, 'outing', 'close', { x: 474, y: 690, width: 98, height: 74 });
        const quitX = quitCfg.hitboxX ?? quitCfg.x;
        const quitY = quitCfg.hitboxY ?? quitCfg.y;
        const quitW = quitCfg.hitboxWidth ?? quitCfg.width;
        const quitH = quitCfg.hitboxHeight ?? quitCfg.height;
        const quit = this.add.zone(quitX + quitW / 2, quitY + quitH / 2, quitW, quitH)
          .setScrollFactor(0).setDepth(35).setInteractive({ useHandCursor: true });
        const closeOutingMenu = (pointer, localX, localY, event) => {
          if (event && event.stopPropagation) event.stopPropagation();
          if (this.activeFooterMenu !== 'outing') return;
          this.closeFooterMenu();
        };
        quit.on('pointerdown', closeOutingMenu);
        quit.on('pointerup', closeOutingMenu);
        objects.push(quit);
      }
  
      if (isMeguMenu) {
        // MEGU menu controls use the top-left anchored 640x840 artwork.
        const meguItems = [
          { id: 'invite_friend', x: 110, y: 153, width: 85, height: 138, action: () => this.openFriendInviteMenu() },
          { id: 'visit_friend', x: 278, y: 153, width: 85, height: 138, action: () => this.openFriendVisitMenu() },
          { id: 'photo', x: 446, y: 153, width: 85, height: 138, action: () => { this.closeFooterMenu(); this.scene.resume('default'); this.scene.launch('TakePhotoMode', { playerMeguDef: launchMegu() }); this.scene.bringToTop('TakePhotoMode'); } },
          { id: 'charging_room', x: 110, y: 298, width: 85, height: 138, action: () => { this.closeFooterMenu(); this.openChargingRoom(); } },
          { id: 'study_room', x: 278, y: 298, width: 85, height: 138, action: () => this.openStudyRoom() },
          { id: 'potions', x: 446, y: 298, width: 85, height: 114, action: () => this.openMeguPotionsMenu() }
        ];
        meguItems.forEach(item => {
          const zone = MeguMenuLayouts.zone(this, 'megu', item.id, { x: item.x, y: item.y, width: item.width, height: item.height })
            .setScrollFactor(0).setDepth(34).setInteractive({ useHandCursor: true });
          zone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.activeFooterMenu !== 'megu') return;
            item.action();
          });
          objects.push(zone);
        });
  
        const quit = MeguMenuLayouts.zone(this, 'megu', 'close', { x: 474, y: 690, width: 98, height: 74 })
          .setScrollFactor(0).setDepth(35).setInteractive({ useHandCursor: true });
        quit.on('pointerdown', (pointer, localX, localY, event) => {
          if (event && event.stopPropagation) event.stopPropagation();
          if (this.activeFooterMenu !== 'megu') return;
          this.closeFooterMenu();
        });
        objects.push(quit);
      }

      if (isMeguPotionsMenu) {
        // Potions sub-menu (menu_megu_potions@2x.png) replaces MEGU while active.
        const medicineButtons = [
          { id: 'elixir', x: 137, y: 296, width: 85, height: 114, key: 'elixir' },
          { id: 'voltamin', x: 277, y: 296, width: 85, height: 114, key: 'voltamin' },
          { id: 'voltamin_lite', x: 416, y: 296, width: 85, height: 142, key: 'voltaminLite' }
        ];
        medicineButtons.forEach(item => {
          const zone = MeguMenuLayouts.zone(this, 'megu_potions', item.id, { x: item.x, y: item.y, width: item.width, height: item.height })
            .setScrollFactor(0).setDepth(34).setInteractive({ useHandCursor: true });
          zone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.activeFooterMenu !== 'megu_potions') return;
            this.openMedicineConfirmation(item.key);
          });
          objects.push(zone);
        });

        // Back button returns to the MEGU menu (swap to this.closeFooterMenu() to exit straight home).
        const quit = MeguMenuLayouts.zone(this, 'megu_potions', 'close', { x: 446, y: 510, width: 98, height: 74 })
          .setScrollFactor(0).setDepth(35).setInteractive({ useHandCursor: true });
        quit.on('pointerdown', (pointer, localX, localY, event) => {
          if (event && event.stopPropagation) event.stopPropagation();
          if (this.activeFooterMenu !== 'megu_potions') return;
          this.openFooterMenu('megu', { skipPrepare: true });
        });
        objects.push(quit);
      }
  
      if (isCareMenu) {
        const careButtons = [
          [110, 153, 85, 138, 'food'],
          [278, 153, 85, 138, 'bath'],
          [446, 153, 85, 138, 'clean'],
          [110, 298, 85, 138, 'background'],
          [446, 298, 85, 138, 'accessory']
        ];
        careButtons.forEach(([x, y, width, height, action]) => {
          if (GAME_ATTRIBUTES.inDaycare === true) return;
          const cfg = MeguMenuLayouts.button(this, 'care', action, { x, y, width, height });
          this.addCareMenuHotspot(
            objects,
            cfg.hitboxX ?? cfg.x,
            cfg.hitboxY ?? cfg.y,
            cfg.hitboxWidth ?? cfg.width,
            cfg.hitboxHeight ?? cfg.height,
            action,
            'care'
          );
        });

        // House Design button opens care_furniture and disables/hides Care.
        if (GAME_ATTRIBUTES.inDaycare !== true) {
          const houseDesign = MeguMenuLayouts.button(this, 'care', 'houseDesign', { x: 278, y: 298, width: 85, height: 138 });
          const hdX = houseDesign.hitboxX ?? houseDesign.x;
          const hdY = houseDesign.hitboxY ?? houseDesign.y;
          const hdW = houseDesign.hitboxWidth ?? houseDesign.width;
          const hdH = houseDesign.hitboxHeight ?? houseDesign.height;
          const houseDesignZone = this.add.zone(hdX + hdW / 2, hdY + hdH / 2, hdW, hdH)
            .setScrollFactor(0).setDepth(34).setInteractive({ useHandCursor: true });
          houseDesignZone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.activeFooterMenu !== 'care') return;
            this.openCareFurnitureMenu();
          });
          objects.push(houseDesignZone);
        }

        const daycare = MeguMenuLayouts.button(this, 'care', 'daycare', { x: 110, y: 443, width: 85, height: 115 });
        const dcX = daycare.hitboxX ?? daycare.x;
        const dcY = daycare.hitboxY ?? daycare.y;
        const dcW = daycare.hitboxWidth ?? daycare.width;
        const dcH = daycare.hitboxHeight ?? daycare.height;
        const daycareZone = this.add.zone(dcX + dcW / 2, dcY + dcH / 2, dcW, dcH)
          .setScrollFactor(0).setDepth(34).setInteractive({ useHandCursor: true });
        daycareZone.on('pointerdown', (p, x, y, event) => {
          event?.stopPropagation();
          if (this.activeFooterMenu !== 'care') return;
          this.openDaycareRoom();
        });
        objects.push(daycareZone);

        // Quit/close control uses the same Care-artwork-local coordinate space.
        const quitCfg = MeguMenuLayouts.button(this, 'care', 'close', { x: 474, y: 690, width: 98, height: 74 });
        const quitX = quitCfg.hitboxX ?? quitCfg.x;
        const quitY = quitCfg.hitboxY ?? quitCfg.y;
        const quitW = quitCfg.hitboxWidth ?? quitCfg.width;
        const quitH = quitCfg.hitboxHeight ?? quitCfg.height;
        const quit = this.add.zone(quitX + quitW / 2, quitY + quitH / 2, quitW, quitH)
          .setScrollFactor(0).setDepth(35).setInteractive({ useHandCursor: true });
        quit.on('pointerdown', (pointer, localX, localY, event) => {
          if (event && event.stopPropagation) event.stopPropagation();
          if (this.activeFooterMenu !== 'care') return;
          this.closeFooterMenu();
        });
        objects.push(quit);
      }

      if (isCareFurnitureMenu) {
        const furnitureButtons = [
          [137, 208, 85, 140, 'furniture'],
          [277, 208, 85, 140, 'editFurniture'],
          [416, 208, 85, 140, 'clearFurniture'],
          [179, 376, 85, 136, 'messageBoard'],
          [378, 373, 85, 143, 'jukebox'],
          [179, 542, 85, 142, 'layoutSave'],
          [378, 542, 85, 142, 'layoutLoad']
        ];
        furnitureButtons.forEach(([x, y, width, height, action]) => {
          if (GAME_ATTRIBUTES.inDaycare === true) return;
          const cfg = MeguMenuLayouts.button(this, 'care_furniture', action, { x, y, width, height });
          this.addCareMenuHotspot(
            objects,
            cfg.hitboxX ?? cfg.x,
            cfg.hitboxY ?? cfg.y,
            cfg.hitboxWidth ?? cfg.width,
            cfg.hitboxHeight ?? cfg.height,
            action,
            'care_furniture'
          );
        });

        // Back button returns to the Care menu (swap to this.closeFooterMenu() to exit straight home).
        const quitCfg = MeguMenuLayouts.button(this, 'care_furniture', 'close', { x: 464, y: 674, width: 98, height: 74 });
        const quitX = quitCfg.hitboxX ?? quitCfg.x;
        const quitY = quitCfg.hitboxY ?? quitCfg.y;
        const quitW = quitCfg.hitboxWidth ?? quitCfg.width;
        const quitH = quitCfg.hitboxHeight ?? quitCfg.height;
        const quit = this.add.zone(quitX + quitW / 2, quitY + quitH / 2, quitW, quitH)
          .setScrollFactor(0).setDepth(35).setInteractive({ useHandCursor: true });
        quit.on('pointerdown', (pointer, localX, localY, event) => {
          if (event && event.stopPropagation) event.stopPropagation();
          if (this.activeFooterMenu !== 'care_furniture') return;
          this.openFooterMenu('care', { skipPrepare: true });
        });
        objects.push(quit);
      }
  
      if (isStoreMenu) {
        // Store hitboxes use absolute 640x840 canvas coordinates.
        const addStoreHotspot = (x, y, width, height, action) => {
          const zone = this.add.zone(x + width / 2, y + height / 2, width, height)
            .setScrollFactor(0).setDepth(50).setInteractive({ useHandCursor: true });
          zone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.activeFooterMenu !== 'store') return;
            action();
          });
          objects.push(zone);
        };
        const storeButtons = [
          { id: 'food', x: 110, y: 153, width: 85, height: 114, action: () => { this.closeFooterMenu(); this.toggleFoodStore(); } },
          { id: 'furniture', x: 278, y: 153, width: 85, height: 114, action: () => { this.closeFooterMenu(); this.toggleFurnitureStore(); } },
          { id: 'background', x: 446, y: 153, width: 85, height: 114, action: () => { this.closeFooterMenu(); this.toggleBg(true, true); } },
          { id: 'special', x: 110, y: 298, width: 85, height: 138, action: () => { this.closeFooterMenu(); this.toggleSpecialStore(); } },
          //{ id: 'vending_machine', x: 278, y: 298, width: 85, height: 138, action: () => this.openVendingMachine() },
          { id: 'vending_machine', x: 278, y: 298, width: 85, height: 138, action: () => {
            if (!canAccessPreview()) { showComingSoon(); return; }
            this.openVendingMachine();
          } },
          { id: 'sell_furniture', x: 446, y: 298, width: 85, height: 138, action: () => { this.closeFooterMenu(); this.toggleFurnitureSell(); } }
        ];
        storeButtons.forEach(item => {
          const cfg = MeguMenuLayouts.button(this, 'store', item.id, { x: item.x, y: item.y, width: item.width, height: item.height });
          addStoreHotspot(cfg.hitboxX ?? cfg.x, cfg.hitboxY ?? cfg.y, cfg.hitboxWidth ?? cfg.width, cfg.hitboxHeight ?? cfg.height, item.action);
        });
        const storeClose = MeguMenuLayouts.button(this, 'store', 'close', { x: 474, y: 690, width: 98, height: 74 });
        addStoreHotspot(storeClose.hitboxX ?? storeClose.x, storeClose.hitboxY ?? storeClose.y, storeClose.hitboxWidth ?? storeClose.width, storeClose.hitboxHeight ?? storeClose.height, () => this.closeFooterMenu());
      }
      if (isOptionsMenu) {
        const addSettingsHotspot = (x, y, width, height, callback, label = 'SETTING') => {
          const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_$/, '');
          const zone = MeguMenuLayouts.zone(this, 'options', id, { x, y, width, height })
            .setScrollFactor(0).setDepth(34).setInteractive({ useHandCursor: true });
          zone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.activeFooterMenu !== 'options') return;
            callback(pointer);
          });
          objects.push(zone);
          return zone;
        };
        const scope = this.createFooterMenuScope(objects);
        const add = object => scope.add(object.setScrollFactor(0));
        const style = { fontFamily: 'Bebas Neue, Arial, sans-serif', fontSize: '18px', color: '#000000' };
        const bars = {};
        let dragging = null;
        const updateBar = (channel, pointer) => {
          const bar = bars[channel];
          const value = Phaser.Math.Clamp((pointer.x - bar.left) / bar.width, 0, 1);
          if (channel === 'bgm') this.setMusicVolume(value);
          else this.setSfxVolume(value);
        };
        const volumeDefaults = {
          bgm: { x: 256, y: 171, width: 200, height: 24 },
          sfx: { x: 256, y: 290, width: 200, height: 24 }
        };
        for (const [channel, fallback] of Object.entries(volumeDefaults)) {
          const cfg = MeguMenuLayouts.button(this, 'options', channel + '_volume', fallback);
          const left = cfg.x;
          const width = cfg.width;
          const centerY = cfg.y + cfg.height / 2;
          const barHeight = 18;
          add(this.add.rectangle(left, centerY, width, barHeight, 0xd0d0d0).setOrigin(0, 0.5).setStrokeStyle(1, 0x555555).setDepth(32));
          const fill = add(this.add.rectangle(left, centerY, width, barHeight, 0x777777).setOrigin(0, 0.5).setDepth(33));
          const knob = add(this.add.rectangle(left, centerY, 4, barHeight, 0x333333).setDepth(33));
          bars[channel] = { left, width, fill, knob };
          addSettingsHotspot(cfg.x, cfg.y, cfg.width, cfg.height, pointer => {
            dragging = { channel, id: pointer.id };
            updateBar(channel, pointer);
          }, channel + ' volume');
        }
        this.settingsVolumeMarkers = { refresh: () => {
          for (const [channel, bar] of Object.entries(bars)) {
            const value = Phaser.Math.Clamp(channel === 'bgm' ? this.musicVolume : this.sfxVolume, 0, 1);
            bar.fill.setScale(value, 1);
            bar.knob.setX(bar.left + bar.width * value);
          }
        }};
        this.updateSettingsVolumeMarkers();
        scope.listen(this.input, 'pointermove', pointer => {
          if (dragging && dragging.id === pointer.id && pointer.isDown) updateBar(dragging.channel, pointer);
        });
        scope.listen(this.input, 'pointerup', () => { dragging = null; });
        scope.listen(this.input, 'pointerupoutside', () => { dragging = null; });

        const muteCfg = MeguMenuLayouts.button(this, 'options', 'mute_all', { x: 472, y: 228, width: 90, height: 28 });
        const muteCenterX = muteCfg.x + muteCfg.width / 2;
        const muteCenterY = muteCfg.y + muteCfg.height / 2;
        add(this.add.rectangle(muteCenterX, muteCenterY, muteCfg.width, muteCfg.height, 0xffffff).setStrokeStyle(1, 0x555555).setDepth(32));
        add(this.add.text(muteCenterX, muteCenterY, 'MUTE ALL', style).setOrigin(0.5).setDepth(33));
        addSettingsHotspot(muteCfg.x, muteCfg.y, muteCfg.width, muteCfg.height, () => {
          this.setMusicVolume(0);
          this.setSfxVolume(0);
        }, 'mute all');

        const privacyCfg = MeguMenuLayouts.button(this, 'options', 'hide_account_from_friends', { x: 256, y: 413, width: 20, height: 20 });
        const privacyCenterX = privacyCfg.x + privacyCfg.width / 2;
        const privacyCenterY = privacyCfg.y + privacyCfg.height / 2;
        add(this.add.rectangle(privacyCenterX, privacyCenterY, privacyCfg.width, privacyCfg.height, 0xffffff).setStrokeStyle(1, 0x555555).setDepth(33));
        const privacyCheck = add(this.add.text(privacyCenterX, privacyCenterY, GAME_ATTRIBUTES.hideFromDiscovery ? '✓' : '', {
          fontFamily: 'Arial, sans-serif', fontSize: '17px', color: '#000000'
        }).setOrigin(0.5).setDepth(34));
        let privacySaving = false;
        addSettingsHotspot(privacyCfg.x, privacyCfg.y, privacyCfg.width, privacyCfg.height, async () => {
          if (privacySaving) return;
          privacySaving = true;
          const previous = !!GAME_ATTRIBUTES.hideFromDiscovery;
          GAME_ATTRIBUTES.hideFromDiscovery = !previous;
          privacyCheck.setText(GAME_ATTRIBUTES.hideFromDiscovery ? '✓' : '');
          persistGameAttributes();
          try {
            await saveMeguCloudData();
            this.showMeguMessage(GAME_ATTRIBUTES.hideFromDiscovery
              ? 'Your account is hidden from friend search' : 'Your account is visible to friends', false, 0, true);
          } catch (error) {
            GAME_ATTRIBUTES.hideFromDiscovery = previous;
            if (privacyCheck.active) privacyCheck.setText(previous ? '✓' : '');
            persistGameAttributes();
            console.warn('[MEGU] Could not save friend discovery setting:', error);
            this.showMeguMessage('Could not save privacy setting', false, 0, true);
          } finally { privacySaving = false; }
        }, 'HIDE ACCOUNT FROM FRIENDS');

        addSettingsHotspot(70, 485, 228, 67, () => exportMeguAccountBackup(this), 'EXPORT ACCOUNT BACKUP');
        addSettingsHotspot(345, 485, 228, 67, () => chooseMeguAccountBackup(this), 'RESTORE ACCOUNT BACKUP');
        addSettingsHotspot(243, 570, 154, 60, async () => {
          this.closeFooterMenu();
          await logoutMeguAccount();
        }, 'SETTINGS LOG OUT');
        addSettingsHotspot(243, 644, 154, 60, () => {
          if (typeof this.openGameCredits === 'function') this.openGameCredits();
          else this.showMeguMessage('Game credits coming soon!', true, 2500, true);
        }, 'GAME CREDITS');
        addSettingsHotspot(474, 690, 98, 74, () => this.closeFooterMenu(), 'SETTINGS QUIT');
      }
if (isSettingsCreditsMenu) {
        const creditLinks = [
          { x: 164, y: 207, width: 260, height: 24, url: 'https://pocket-se.info/archives/1223/' },
          { x: 184, y: 233, width: 248, height: 24, url: 'https://musmus.main.jp/english.html' },
          { x: 118, y: 259, width: 298, height: 24, url: 'https://opentracks.com/en/creator/detail/432' },
          { x: 170, y: 285, width: 298, height: 24, url: 'https://opentracks.com/en/creator/detail/269' },
          { x: 178, y: 312, width: 350, height: 24, url: 'https://pixabay.com/users/gregorquendel-19912121/' },
          { x: 146, y: 338, width: 346, height: 24, url: 'https://pixabay.com/music/rock-surf-rock-347666/' },
          { x: 164, y: 364, width: 328, height: 24, url: 'https://pixabay.com/users/geoffharvey-9096471/' },
          { x: 196, y: 391, width: 364, height: 24, url: 'https://pixabay.com/users/goldensoundlabs-31886162/' },
          { x: 196, y: 417, width: 298, height: 24, url: 'https://opentracks.com/en/creator/detail/130' },
          { x: 144, y: 443, width: 174, height: 24, url: 'https://vsq.co.jp/plus/' },
          { x: 170, y: 470, width: 158, height: 24, url: 'https://taira-komori.net' },
          { x: 128, y: 496, width: 134, height: 24, url: 'https://on-jin.com' }
        ];
        creditLinks.forEach(link => {
          const zone = this.add.zone(link.x + link.width / 2, link.y + link.height / 2, link.width, link.height)
            .setScrollFactor(0).setDepth(34).setInteractive({ useHandCursor: true });
          zone.on('pointerdown', (pointer, localX, localY, event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            if (this.activeFooterMenu !== 'settings_credits') return;
            window.open(link.url, '_blank', 'noopener,noreferrer');
          });
          objects.push(zone);
        });

        const quitCfg = MeguMenuLayouts.button(this, 'settings_credits', 'close', { x: 474, y: 690, width: 98, height: 74 });
        const quitX = quitCfg.hitboxX ?? quitCfg.x;
        const quitY = quitCfg.hitboxY ?? quitCfg.y;
        const quitW = quitCfg.hitboxWidth ?? quitCfg.width;
        const quitH = quitCfg.hitboxHeight ?? quitCfg.height;
        const quit = this.add.zone(quitX + quitW / 2, quitY + quitH / 2, quitW, quitH)
          .setScrollFactor(0).setDepth(35).setInteractive({ useHandCursor: true });
        quit.on('pointerdown', (pointer, localX, localY, event) => {
          if (event && event.stopPropagation) event.stopPropagation();
          if (this.activeFooterMenu !== 'settings_credits') return;
          // Back button returns to Settings (swap to this.closeFooterMenu() to exit straight home).
          this.openFooterMenu('options', { skipPrepare: true });
        });
        objects.push(quit);
      }
    },
initializeHomeNavigationControls() {
      // Sumo stat training is available in the dedicated Gym mode.
      this.homeSumoTrainingButtons = null;
      // Developer-only Sumo controls are restricted to tester/admin accounts.
      if (typeof meguHasRole === 'function' && meguHasRole('tester')) {
        this.sumoDebugButton = this.add.rectangle(565, 620, 126, 28, 0x49334f, 0.96)
          .setStrokeStyle(2, 0xffe7ac).setDepth(19).setInteractive({ useHandCursor:true });
        this.sumoDebugButtonLabel = this.add.text(565, 620, 'SUMO DEBUG', { ...textStyle(11), color:'#ffffff', fontStyle:'bold' })
          .setOrigin(0.5).setDepth(20);
        this.sumoDebugButton.on('pointerdown', () => this.openSumoDebugMenu());
      }

      // Bottom bar occupies y=844..950 (640x106).
      this.bottomBar = null;
      if (this.textures.exists('bottom-bar')) {
        this.bottomBar = this.add.image(0, 844, 'bottom-bar')
          .setOrigin(0, 0).setDisplaySize(W, 106).setDepth(6);
      }
      // Re-enabled Care menu button: local bottom-bar bounds (8, 6, 112, 92).
      // Convert its local artwork coordinates to game-canvas coordinates.
      this.careMenuButton = MeguMenuLayouts.zone(this,'footer','care',{x:8,y:850,width:112,height:92})
        .setDepth(20).setInteractive({ useHandCursor: true });
      this.careMenuButton.on('pointerdown', () => this.openFooterMenu('care'));
      // Store menu button: local bottom-bar bounds (256, 6, 112, 92).
      this.storeMenuButton = MeguMenuLayouts.zone(this,'footer','store',{x:256,y:850,width:112,height:92})
        .setDepth(20).setInteractive({ useHandCursor: true });
      this.storeMenuButton.on('pointerdown', () => this.openFooterMenu('store'));
      // Outing menu button: local bottom-bar bounds (131, 6, 112, 92).
      this.outingMenuButton = MeguMenuLayouts.zone(this,'footer','outing',{x:131,y:850,width:112,height:92})
        .setDepth(20).setInteractive({ useHandCursor: true });
      this.outingMenuButton.on('pointerdown', () => this.openFooterMenu('outing'));
      // Options menu button: local bottom-bar bounds (520, 6, 112, 92).
      this.optionsMenuButton = MeguMenuLayouts.zone(this,'footer','options',{x:520,y:850,width:112,height:92})
        .setDepth(20).setInteractive({ useHandCursor: true });
      this.optionsMenuButton.on('pointerdown', () => this.openFooterMenu('options'));
      // MEGU menu button: local bottom-bar bounds (380, 6, 113, 92).
      this.meguMenuButton = MeguMenuLayouts.zone(this,'footer','megu',{x:380,y:850,width:113,height:92})
        .setDepth(20).setInteractive({ useHandCursor: true });
      this.meguMenuButton.on('pointerdown', () => this.openFooterMenu('megu'));
    }
});

Object.assign(Main.prototype, {
checkThirstForPlay() {
      if (typeof isMeguThirstEnabled !== 'function' || !isMeguThirstEnabled()) return true;
      const thirst = Number.isFinite(Number(GAME_ATTRIBUTES.thirst)) ? Number(GAME_ATTRIBUTES.thirst) : 100;
      if (thirst < 25) {
        const petName = String(GAME_ATTRIBUTES.petName || '').trim() || 'MEGU';
        this.showMeguMessage?.(`${petName} is too thirsty to play`, true, 3000, true);
        return false;
      }
      return true;
    },
openCareFurnitureMenu() {
      if (GAME_ATTRIBUTES.inDaycare === true) return;
      // Switching from Care reuses beginFooterMenu() -> closeFooterMenu(), which
      // disables and destroys all Care hitboxes before creating Care Furniture.
      this.openFooterMenu('care_furniture', { skipPrepare: true });
    },
openMeguPotionsMenu() {
      if (GAME_ATTRIBUTES.inDaycare === true) return;
      // Switching from MEGU reuses beginFooterMenu() -> closeFooterMenu(), which
      // disables and destroys all MEGU hitboxes before creating Potions.
      this.openFooterMenu('megu_potions', { skipPrepare: true });
    },
  openGameCredits() {
    // Switching from Settings reuses beginFooterMenu() -> closeFooterMenu(),
    // disabling and destroying Settings hitboxes while Credits is open.
    this.openFooterMenu('settings_credits', { skipPrepare: true });
  },
addCareMenuHotspot(objects, x, y, width, height, action, expectedMenu = 'care') {
      // Care controls are fixed to the canvas, not the scrolling world. Keep
      // their hit areas in screen space and above the artwork/shade so clicks
      // always reach the intended action.
      const zone = this.add.zone(x + width / 2, y + height / 2, width, height)
        .setScrollFactor(0)
        .setDepth(34)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (pointer, localX, localY, event) => {
        if (event && event.stopPropagation) event.stopPropagation();
        if (expectedMenu && this.activeFooterMenu !== expectedMenu) return;
        this.handleCareMenuAction(action);
      });
      objects.push(zone);
      return zone;
    }
});
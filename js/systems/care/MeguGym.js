/* MeguGym: Gym mode implemented as a Main-scene room, like Charging Room. */
Object.assign(Main.prototype, {
  startGymTrainingExercise(statKey) {
    if (!this.gymActive || this.gymClosing) {
      console.warn('[Gym] Training animation skipped: Gym inactive', { statKey, gymActive: this.gymActive, gymClosing: this.gymClosing });
      return false;
    }
    const exercise = statKey === 'power'
      ? (Math.random() < 0.5 ? 'barbell' : 'punching')
      : statKey === 'agility'
        ? (Math.random() < 0.5 ? 'trampoline' : 'balance')
        : statKey === 'technique' ? 'dance'
        : statKey === 'endurance' ? 'treadmill' : null;
    if (!exercise) return false;
    if (this.pet && this.meguRenderer && !this.meguRenderer.destroyed) {
      const startY = exercise === 'trampoline' ? 580 : exercise === 'balance' ? 386 : 442;
      this.pet.x = 320; this.pet.y = startY;
      if (this.target) { this.target.x = 320; this.target.y = startY; }
      this.meguRenderer.lockedPosition = null;
      this.meguRenderer.setPosition(320, startY);
    }
    const starters = {
      barbell: () => this.startMeguBarbell(),
      punching: () => this.startMeguPunchingBag(),
      trampoline: () => this.startMeguTrampoline(),
      balance: () => this.startMeguBallBalance(),
      dance: () => this.startMeguDance(0),
      treadmill: () => this.startMeguTreadmill()
    };
    console.info('[Gym] Starting training exercise', { statKey, exercise });
    starters[exercise]();
    const active = exercise === 'barbell' ? !!this.meguBarbell
      : exercise === 'punching' ? !!this.meguPunchingBag
      : exercise === 'trampoline' ? !!this.meguTrampoline
      : exercise === 'balance' ? !!this.meguBallBalance
      : exercise === 'dance' ? !!this.meguDance
      : !!this.meguTreadmill;
    if (!active) console.warn('[Gym] Routine did not activate', { statKey, exercise });
    return active;
  },
  openGymTrainingResult(result) {
    if (!result || !this.gymActive || this.gymClosing) return;
    if (this.gymTrainingModalObjects?.length) return;
    const objects = [];
    this.gymTrainingModalObjects = objects;
    if (this.cache.audio.exists('gym-training-complete-sfx')) {
      try {
        this.sound.play('gym-training-complete-sfx', { volume: Number(this.sfxVolume ?? 0.7) });
      } catch (e) {
        console.warn('[Gym] Training complete sound failed', e);
      }
    }
    const add = object => { objects.push(object); return object; };
    const depth = 100100, cx = 320, cy = 320, top = cy - 165;
    const shade = add(this.add.rectangle(cx, cy, 640, 640, 0x000000, 0.72).setDepth(depth).setInteractive());
    shade.on('pointerdown', (p, x, y, e) => e?.stopPropagation?.());
    add(this.add.image(cx, cy, 'level-reward-message-bg').setDisplaySize(470, 330).setDepth(depth + 1));
    if (this.textures.exists('gym-training-icon')) {
      const icon = add(this.add.image(cx, top + 77, 'gym-training-icon').setDepth(depth + 2));
      icon.setScale(Math.min(1, 68 / Math.max(icon.width, icon.height)));
    }
    const style = { fontFamily: 'sans-serif', fontSize: '16px', color: '#c9ff9f', stroke: '#18351b', strokeThickness: 3, align: 'center', wordWrap: { width: 420 } };
    const statLabel = String(result.statKey || '').toUpperCase();
    add(this.add.text(cx, top + 137, result.isCritical ? 'CRITICAL Training Complete!' : 'Training Complete!', style).setOrigin(0.5).setDepth(depth + 2));
    add(this.add.text(
      cx,
      top + 202,
      `${statLabel} +${result.gained}\n(${result.beforeValue} → ${result.afterValue})`,
      { ...style, fontSize: '18px' }
    ).setOrigin(0.5).setDepth(depth + 2));
    const close = () => {
      if (this.gymTrainingModalObjects !== objects) return;
      this.gymTrainingModalObjects = null;
      objects.forEach(o => { if (o?.active) o.destroy(); });
    };
    const okButton = add(this.add.image(cx, top + 287, 'elixir-confirm-ok')
      .setDepth(depth + 3).setInteractive({ useHandCursor: true }));
    okButton.setScale(Math.min(78 / Math.max(1, okButton.width), 54 / Math.max(1, okButton.height)));
    okButton.on('pointerdown', (p, x, y, e) => { e?.stopPropagation?.(); close(); });
  },
    openGymTrainingConfirmation(statKey) {
      if (!['power', 'agility', 'technique', 'endurance'].includes(statKey) || !this.gymActive || this.gymClosing) return;
      if (this.gymTrainingModalObjects?.length || this.pendingGymResult || this.meguTrampoline || this.meguTreadmill ||
          this.meguPunchingBag || this.meguBarbell || this.meguBallBalance || this.meguDance) return;
      const selected = this.characterDefs && (this.characterDefs[getCharacterIndex(this.characterDefs)] || this.characterDefs[0]);
      const characterId = String(selected?.id || 'ID1');
      const record = getSumoCharacterStatRecord(characterId, GAME_ATTRIBUTES.shiny === true);
      const cap = getCharacterStatCap(statKey, characterId, GAME_ATTRIBUTES.shiny === true);
      const freeLimit = 5;
      const usedToday = () => GAME_ATTRIBUTES.sumoTrainingLastFreeDay === localCalendarDay()
        ? Math.max(0, Math.min(freeLimit, Math.trunc(Number(GAME_ATTRIBUTES.sumoTrainingFreeCount) || 0))) : 0;
      const extra = MeguFoodEffects.credits('gym');
      const free = usedToday() < freeLimit || extra > 0;
      const elixir = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.elixir) || 0));
      const weightCost = statKey === 'agility' || statKey === 'endurance';
      const objects = [];
      this.gymTrainingModalObjects = objects;
      const add = object => { objects.push(object); return object; };
      const depth = 100100, cx = 320, cy = 320, top = cy - 165;
      const shade = add(this.add.rectangle(cx, cy, 640, 640, 0x000000, 0.72).setDepth(depth).setInteractive());
      shade.on('pointerdown', (p, x, y, e) => e?.stopPropagation?.());
      add(this.add.image(cx, cy, 'level-reward-message-bg').setDisplaySize(470, 330).setDepth(depth + 1));
      if (this.textures.exists('gym-training-icon')) {
        const icon = add(this.add.image(cx, top + 77, 'gym-training-icon').setDepth(depth + 2));
        icon.setScale(Math.min(1, 68 / Math.max(icon.width, icon.height)));
      }
      const style = { fontFamily:'sans-serif', fontSize:'16px', color:'#c9ff9f', stroke:'#18351b', strokeThickness:3, align:'center', wordWrap:{width:420} };
      add(this.add.text(cx, top + 137, `Train ${statKey.toUpperCase()} +1?`, style).setOrigin(0.5).setDepth(depth + 2));
      const costText = free ? `Free training available: ${freeLimit - usedToday()}/${freeLimit} today.${extra ? ` + ${extra} bonus` : ''}` : `Cost: 1 Elixir (Holds: ${elixir}).`;
      const thirstSuffix = typeof isMeguThirstEnabled === 'function' && isMeguThirstEnabled() ? ' + 10% Thirst' : '';
      add(this.add.text(cx, top + 202, `${costText}\n30% Satiety + 30 Hygiene${thirstSuffix}.${weightCost ? '\nWeight decreases by 10%.' : ''}`, {...style, fontSize:'14px'}).setOrigin(0.5).setDepth(depth + 2));
      const close = () => {
        if (this.gymTrainingModalObjects !== objects) return;
        this.gymTrainingModalObjects = null;
        objects.forEach(o => { if (o?.active) o.destroy(); });
      };
      const notice = message => {
        if (typeof this.showMeguMessage === 'function') this.showMeguMessage(message);
        else if (typeof this.showMessage === 'function') this.showMessage(message);
      };
      const confirm = () => {
        close();
        if (Number(record.stats[statKey]) >= cap) { notice('Training failed: stat is already at maximum.'); return; }
        const used = usedToday();
        const stillFree = used < freeLimit;
        const hasBonus = MeguFoodEffects.credits('gym') > 0;
        if (!stillFree && !hasBonus && Number(GAME_ATTRIBUTES.elixir || 0) < 1) { notice('Training failed: not enough Elixir.'); return; }
        if (stillFree) {
          GAME_ATTRIBUTES.sumoTrainingLastFreeDay = localCalendarDay();
          GAME_ATTRIBUTES.sumoTrainingFreeCount = used + 1;
        }
        else if (hasBonus) MeguFoodEffects.consumeCredit('gym');
        else GAME_ATTRIBUTES.elixir = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.elixir) || 0) - 1);
        const beforeValue = Math.trunc(Number(record.stats[statKey]) || 5);
        const baseCritChance = 0.05; // Set to 0 if criticals should only happen with food buffs.
        const critBonusPct = typeof MeguFoodEffects !== 'undefined' && typeof MeguFoodEffects.buffAmount === 'function'
          ? MeguFoodEffects.buffAmount('gym_crit_chance') : 0;
        const isCritical = Math.random() < Phaser.Math.Clamp(baseCritChance + critBonusPct / 100, 0, 1);
        const statStep = isCritical ? 2 : 1;
        const afterValue = Phaser.Math.Clamp(beforeValue + statStep, 5, cap);
        const gained = afterValue - beforeValue;
        record.stats[statKey] = afterValue;
        record.training[statKey] = Math.max(0, Math.trunc(Number(record.training[statKey]) || 0)) + Math.max(1, gained);
        applyExerciseCost(weightCost ? Math.max(0, Number(GAME_ATTRIBUTES.weight) || 0) * 0.10 : 0, 0.30, this, 0.10);
        applyHygieneCost(30, this);
        save(); this.updateMedicineHud?.(); this.refreshGymAttributeHud?.();
        const result = { statKey, gained, beforeValue, afterValue, cap, isCritical: isCritical && gained > 1 }; 

        const started = this.startGymTrainingExercise(statKey);
        if (started) this.pendingGymResult = result;
        else this.openGymTrainingResult(result);
      };
      const makeButton = (x, texture, action) => {
        const button = add(this.add.image(x, top + 287, texture)
          .setDepth(depth + 3).setInteractive({ useHandCursor: true }));
        button.setScale(Math.min(78 / Math.max(1, button.width), 54 / Math.max(1, button.height)));
        button.on('pointerdown', (p, x, y, e) => { e?.stopPropagation?.(); action(); });
      };
      makeButton(cx - 42, 'elixir-confirm-ok', confirm);
      makeButton(cx + 42, 'elixir-confirm-close', close);
    },
    openGymMode(playerMeguDef = null) {
      if (this.gymActive || this.gymClosing || this.chargingRoomActive || this.chargingRoomClosing) return;
    if (typeof this.checkThirstForPlay === 'function' && !this.checkThirstForPlay()) return;    if (!this.prepareForExternalInteraction()) return;

    this.closeFooterMenu();
    this.endPetting();
    // Keep Home coordinates independent of Gym exercise movement.
    this.gymHomePosition = this.pet ? { x: this.pet.x, y: this.pet.y, look: this.look } : null;
    this.gymActive = true;
    this.gymClosing = false;
    this.pendingGymResult = null;
    // Cancel any Home destination already queued before Gym was opened.
    if (this.pet && this.target) {
      this.target.x = this.pet.x;
      this.target.y = this.pet.y;
    }
    this.wander = false;
    this.clickMoveActive = false;
    // Disable the Home room hit-zone itself while Gym owns the play area.
    if (this.room?.input) this.room.input.enabled = false;
    this.gymObjects = [];
    this.gymMeguDef = playerMeguDef;
    this.gymStatRecord = null;

    MeguRoomCommon.navigation(this, false, true);

    MeguRoomCommon.silence(this);
    const needGymCompleteSfx = !this.cache.audio.exists('gym-training-complete-sfx');
      if (needGymCompleteSfx) this.load.audio('gym-training-complete-sfx', 'assets/sound/sfx/SE_changed.wav');
    const camera = this.cameras.main;
    const buildGym = () => {
      if (!this.gymActive) return;
      // Use the shared BGM slot so the general volume/mute controls apply.
      if (this.cache.audio.exists('megu-gym-bgm')) {
        const previous = this.bgmSound;
        this.jukeboxPlaybackRequestId = (this.jukeboxPlaybackRequestId || 0) + 1;
        this.gymHomeBgm = previous;
        const gymBgm = this.sound.add('megu-gym-bgm', { loop: true, volume: this.musicVolume });
        previous?.stop();
        this.gymBgm = gymBgm;
        this.bgmSound = gymBgm;
        gymBgm.play();
      }
      const add = MeguRoomCommon.track(this.gymObjects);

      // Match Charging Room: cover only the 640x640 play area. The original
      // Home stats panel (y=644..844) and bottom bar (y=844..950) stay intact.
      add(MeguRoomCommon.background(this, 'gym-background', 0x171321));      const selected = this.characterDefs && (this.characterDefs[getCharacterIndex(this.characterDefs)] || this.characterDefs[0]);
      const characterId = String(selected?.id || this.gymMeguDef?.logicalId || this.gymMeguDef?.id || 'ID1');
      this.gymCharacterId = characterId;
      this.gymStatRecord = getSumoCharacterStatRecord(characterId, GAME_ATTRIBUTES.shiny === true);

      add(this.add.rectangle(320, 31, 604, 48, 0x20182a, 0.86)
        .setStrokeStyle(2, 0xffe7ac).setDepth(50020));
      add(this.add.text(320, 13, 'MEGU TRAINING', {
        ...textStyle(13), fontStyle: 'bold', color: '#ffe7ac'
      }).setOrigin(0.5).setDepth(50021));
      this.gymAttributeText = add(this.add.text(320, 39, '', {
        ...textStyle(13), fontStyle: 'bold', color: '#ffffff', align: 'center'
      }).setOrigin(0.5).setDepth(50021));
      this.refreshGymAttributeHud();

      // One invisible equipment hitbox per stat, in 640x640 background coordinates.
      const hotspots = [
        ['endurance', 15, 405, 145, 205],
        ['agility', 30, 225, 235, 94],
        ['technique', 482, 465, 132, 128],
        ['power', 400, 80, 200, 281]
      ];
      for (const [statKey, x, y, w, h] of hotspots) {
        const zone = add(this.add.zone(x + w / 2, y + h / 2, w, h)
          .setScrollFactor(0).setDepth(50024).setName('gym-train-' + statKey)
          .setInteractive({useHandCursor: true}));
        zone.on('pointerdown', (pointer, localX, localY, event) => {
          event?.stopPropagation?.();
          this.openGymTrainingConfirmation(statKey);
        });
      }

      if (typeof meguHasRole === 'function' && meguHasRole('tester')) {
        const reset = add(this.add.rectangle(320, 80, 205, 28, 0x70465f, 0.98)
          .setStrokeStyle(2, 0xffd5ec).setDepth(50024).setInteractive({useHandCursor:true}));
        add(this.add.text(320, 80, 'RESET DAILY TRAINING', {...textStyle(11), color:'#ffffff'}).setOrigin(0.5).setDepth(50025));
        reset.on('pointerdown', (pointer, x, y, event) => {
          event?.stopPropagation?.();
          GAME_ATTRIBUTES.sumoTrainingLastFreeDay = '';
          GAME_ATTRIBUTES.sumoTrainingFreeCount = 0;
          save();
        });
      }

      const closeTexture = this.textures.exists('level-reward-close')
        ? 'level-reward-close' : 'edit-close-icon';
      if (this.textures.exists(closeTexture)) {
        const closeCfg=MeguMenuLayouts.button(this,'gym','close',{x:590,y:42,width:92,height:76});
        const close = add(this.add.image(closeCfg.x, closeCfg.y, closeTexture).setDisplaySize(closeCfg.width, closeCfg.height)
          .setDepth(50040).setInteractive({ useHandCursor: true }));
        close.on('pointerdown', (pointer, localX, localY, event) => {
          if (event?.stopPropagation) event.stopPropagation();
          this.closeGymMode();
        });
      }

      if (this.pet) {
        this.pet.x = 320; this.pet.y = 580;
        if (this.target) { this.target.x = 320; this.target.y = 580; }
      }
      const atlasKey = meguTextureKey(GAME_ATTRIBUTES.petId || 'ID1', GAME_ATTRIBUTES.shiny === true);
      if (this.meguRenderer && !this.meguRenderer.destroyed && this.characterSprite?.active && this.textures.exists(atlasKey)) {
        this.meguRenderer.setAtlas(atlasKey);
        MeguRoomCommon.idle(this.meguRenderer, this.pet.x, this.pet.y, Number(this.look) > 0, 50001, 50000.5);
      }
      camera.fadeIn(250, 0, 0, 0);
    };

    // Load the Gym-only ball before entering; it is not part of Home's preload.
    const enterGym = () => {
      if (!this.gymActive || this.gymClosing) return;
      camera.once('camerafadeoutcomplete', buildGym);
      camera.fadeOut(250, 0, 0, 0);
    };
    // Load both Gym-only training props on entry; remove them on exit.
    const needGymBgm = !this.cache.audio.exists('megu-gym-bgm');
    if (needGymBgm) this.load.audio('megu-gym-bgm', 'assets/sound/bgm/watson_lost_frogman.mp3');
    const needBalance = !this.textures.exists('megu-balance-ball');
    const needPunch = !this.textures.exists('megu-gym-punching-bag');
    const needPunchSound = !this.cache.audio.exists('sumo-sfx-beat');
    const needTreadmill = !this.textures.exists('megu-gym-treadmill');
    const needTrampoline = !this.textures.exists('megu-gym-trampoline');
    const needTreadmillSfx = !this.cache.audio.exists('treadmill-sfx');
    const needBarbellDropSfx = !this.cache.audio.exists('barbell-drop-sfx');
    if (needBalance) this.load.image('megu-balance-ball', 'assets/gym/balance_ball@2x.png');
    if (needPunch) this.load.image('megu-gym-punching-bag', 'assets/gym/punching_bag@2x.png');
    if (needPunchSound) this.load.audio('sumo-sfx-beat', 'assets/sound/sfx/SE_beat.wav');
    if (needTreadmill) this.load.image('megu-gym-treadmill', 'assets/gym/treadmill@2x.png');
    if (needTrampoline) this.load.image('megu-gym-trampoline', 'assets/gym/trampouline@2x.png');
    if (needTreadmillSfx) this.load.audio('treadmill-sfx', 'assets/sound/sfx/SE_treadmill.wav');
    if (needBarbellDropSfx) this.load.audio('barbell-drop-sfx', 'assets/sound/sfx/SE_weight_drop.wav');
    if (needGymBgm || needBalance || needPunch || needPunchSound || needTreadmill || needTrampoline || needGymCompleteSfx || needTreadmillSfx || needBarbellDropSfx) {
      this.load.once('complete', enterGym);
      this.load.start();
    } else enterGym();
  },

  refreshGymAttributeHud() {
    if (!this.gymAttributeText?.active || !this.gymStatRecord) return;
    const stats = this.gymStatRecord.stats;
    this.gymAttributeText.setText(
      `POWER ${stats.power}     AGILITY ${stats.agility}     TECHNIQUE ${stats.technique}     ENDURANCE ${stats.endurance}`
    );
  },


  updateGymMode(time, delta = 16) {
    if (!this.gymActive || this.gymClosing) return;
    // Gym freezes Home movement. Do not run updateHomePetMovement here.
    if (this.pet && this.target) {
      this.target.x = this.pet.x;
      this.target.y = this.pet.y;
    }
    this.wander = false;
    this.clickMoveActive = false;
    const renderer = this.meguRenderer;
    if (!renderer || renderer.destroyed || !this.pet) return;
    renderer.setVisible(true);
    renderer.setDepth(50001, 50000.5);
    if (this.meguTrampoline) {
      this.updateMeguTrampoline(time, delta, renderer);
      return;
    }
    if (this.meguTreadmill) {
      this.updateMeguTreadmill(time, delta, renderer);
      return;
    }
    if (this.meguPunchingBag) {
      this.updateMeguPunchingBag(time, delta, renderer);
      return;
    }
    if (this.meguBarbell) {
      this.updateMeguBarbell(time, delta, renderer);
      return;
    }
    if (this.meguBallBalance) {
      this.updateMeguBallBalance(time, delta, renderer);
      return;
    }
    if (this.meguDance) {
      this.updateMeguDance(time, delta, renderer);
      return;
    }
    if (this.pendingGymResult && !this.gymTrainingModalObjects?.length) {
      const result = this.pendingGymResult;
      this.pendingGymResult = null;
      this.openGymTrainingResult(result);
    }
    this.updateHomePetFacing(time);
    renderer.setPosition(this.pet.x, this.pet.y);
    renderer.setFlipX(Number(this.look) > 0);
    renderer.setRotation(0);
    renderer.playAnimation('standing');
    renderer.update(time, delta);
  },

  closeGymMode() {
    if (!this.gymActive || this.gymClosing) return;
    this.gymClosing = true;
    this.pendingGymResult = null;
    if (this.gymTrainingModalObjects) {
      this.gymTrainingModalObjects.forEach(object => { if (object?.active) object.destroy(); });
      this.gymTrainingModalObjects = null;
    }
    this.meguDance = null;
    this.stopMeguTrampoline();
    this.stopMeguTreadmill();
    this.stopMeguBallBalance();
    this.stopMeguBarbell();
    this.stopMeguPunchingBag();
    const camera = this.cameras.main;
    camera.once('camerafadeoutcomplete', () => {
      if (this.gymBgm) {
        this.gymBgm.stop();
        this.gymBgm.destroy();
        this.gymBgm = null;
        this.bgmSound = this.gymHomeBgm || this.defaultBgmSound;
        this.gymHomeBgm = null;
        if (this.bgmSound) {
          this.bgmSound.setVolume(this.musicVolume);
          if (!this.bgmSound.isPlaying) this.bgmSound.play({ loop: true, volume: this.musicVolume });
        }
      }
      MeguRoomCommon.destroy(this.gymObjects);
      this.gymObjects = [];
      // Release the Gym-only ball texture after its sprite has been destroyed.
      if (this.textures.exists('megu-balance-ball')) this.textures.remove('megu-balance-ball');
      if (this.textures.exists('megu-gym-punching-bag')) this.textures.remove('megu-gym-punching-bag');
      if (this.textures.exists('megu-gym-treadmill')) this.textures.remove('megu-gym-treadmill');
      if (this.textures.exists('megu-gym-trampoline')) this.textures.remove('megu-gym-trampoline');
      this.gymAttributeText = null;
      this.gymStatRecord = null;
      const home = this.gymHomePosition;
      this.gymHomePosition = null;
      if (home && this.pet) {
        this.pet.x = home.x; this.pet.y = home.y;
        this.look = home.look;
        if (this.target) { this.target.x = home.x; this.target.y = home.y; }
      }
      this.wander = false;
      this.clickMoveActive = false;
      this.gymActive = false;
      this.gymClosing = false;
      if (this.room?.input) this.room.input.enabled = true;
      MeguRoomCommon.navigation(this, true, true);
      if (this.meguRenderer && !this.meguRenderer.destroyed) {
        this.meguRenderer.endJump();
        this.meguRenderer.lockedPosition = null;
        this.meguRenderer.setState(MeguRenderer.STATES.STANDING_1);
        this.meguRenderer.setDepth(4.15);
        this.meguRenderer.setPosition(this.pet.x, this.pet.y);
        this.meguRenderer.setFlipX(Number(this.look) > 0);
        this.meguRenderer.setRotation(0);
      }
      this.syncMeguMenuVisibility();
      this.nextMeguVoiceAt = this.time ? this.time.now + Phaser.Math.Between(5000, 10000) : null;
      camera.fadeIn(250, 0, 0, 0);
    });
    camera.fadeOut(250, 0, 0, 0);
  }
});
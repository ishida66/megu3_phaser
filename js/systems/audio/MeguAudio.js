/* ===== Merged from MeguAudio.js ===== */
/* Audio preferences, sound instances, and volume controls for Main. */


Object.assign(Main.prototype, {
  initializeAudio() {
      this.settingsVolumeMarkers = null;
      this.updateSettingsVolumeMarkers = () => this.settingsVolumeMarkers?.refresh?.();
      // Persist audio preferences locally so logging out or signing into another
      // account does not reset the user's volume sliders.
      const readSavedAudioVolume = (key, fallback) => {
        try {
          const raw = localStorage.getItem(key);
          if (raw === null || raw.trim() === '') return fallback;
          const value = Number(raw);
          return Number.isFinite(value) ? Phaser.Math.Clamp(value, 0, 1) : fallback;
        } catch (_) { return fallback; }
      };
      const saveAudioVolume = (key, value) => {
        try { localStorage.setItem(key, String(Phaser.Math.Clamp(value, 0, 1))); } catch (_) {}
      };
      // Audio starts on the first user interaction to satisfy browser autoplay rules.
      this.musicVolume = readSavedAudioVolume('megu.audio.bgm_volume', 0);
      this.defaultBgmSound = this.sound.add('megu-bgm', { loop: true, volume: this.musicVolume });
      this.bgmSound = this.defaultBgmSound;
      this.currentJukeboxTrackId = null;
      this.jukeboxAudioLoadPromises = new Map();
      this.jukeboxMenuOpen = false;
      this.jukeboxMenuObjects = [];
      this.jukeboxMenuPage = 0;
      this.jukeboxMenuFurnitureIndex = -1;
      // Character-menu audio pauses the BGM and uses the same user-controlled music volume.
      this.characterMenuBgmShouldResume = false;
      this.pendingCharacterBgmResume = false;
      this.characterChangingSound = this.cache.audio.exists('character-changing-sfx')
        ? this.sound.add('character-changing-sfx', { volume: this.musicVolume }) : null;
      this.audioUnlocked = false;
      this.nextMeguVoiceAt = null;
      this.currentMeguVoiceKey = '';
      this.input.once('pointerdown', () => {
        this.audioUnlocked = true;
        this.playJukeboxTrack(this.getConfiguredHouseBgmTrackId()).catch(error => console.warn('[MEGU] Could not start configured house BGM:', error));
        // Start voices after a randomized delay, then repeat about every 15 seconds on average.
        this.nextMeguVoiceAt = this.time.now + Phaser.Math.Between(5000, 10000);
      });
      this.volumeLabel = this.add.text(418, 40, this.uiText('BGM volume'), textStyle(12)).setOrigin(0.5).setDepth(3);
      this.volumeTrack = this.add.rectangle(478, 40, 48, 8, 0x7b8499).setDepth(3).setInteractive({ useHandCursor: true });
      this.volumeFill = this.add.rectangle(454, 40, 0, 8, 0xffd34f).setOrigin(0, 0.5).setDepth(3);
      this.volumeKnob = this.add.circle(454, 40, 7, 0xffffff).setDepth(4).setStrokeStyle(2, 0x4f7cff).setInteractive({ useHandCursor: true });
      this.volumeHit = this.add.rectangle(478, 40, 70, 28, 0xffffff, 0.001).setDepth(5).setInteractive({ useHandCursor: true });
      [this.volumeLabel, this.volumeTrack, this.volumeFill, this.volumeKnob, this.volumeHit].forEach(o => { if (o) { o.setVisible(false); o.disableInteractive && o.disableInteractive(); } });
      this.setMusicVolume = value => {
        this.musicVolume = Phaser.Math.Clamp(value, 0, 1);
        saveAudioVolume('megu.audio.bgm_volume', this.musicVolume);
        if (this.bgmSound) this.bgmSound.setVolume(this.musicVolume);
        if (this.characterChangingSound) this.characterChangingSound.setVolume(this.musicVolume);
        const left = 454, right = 502, x = left + (right - left) * this.musicVolume;
        this.volumeKnob.setPosition(x, 40);
        this.volumeFill.setSize(Math.max(0, x - left), 8);
        this.volumeLabel.setText(this.uiText('BGM volume'));
        if (this.updateSettingsVolumeMarkers) this.updateSettingsVolumeMarkers();
      };
      this.volumeDragging = false;
      const setVolumeFromPointer = pointer => this.setMusicVolume(Phaser.Math.Clamp((pointer.x - 454) / 48, 0, 1));
      const beginVolumeDrag = pointer => { this.volumeDragging = true; setVolumeFromPointer(pointer); };
      // Top-screen volume controls are removed; volume remains adjustable in Options.
      this.volumeTrack.disableInteractive();
      this.volumeHit.disableInteractive();
      this.volumeKnob.disableInteractive();
      this.input.on('pointermove', pointer => { if (this.volumeDragging && pointer.isDown) setVolumeFromPointer(pointer); });
      this.input.on('pointerup', () => { this.volumeDragging = false; });
      this.setMusicVolume(this.musicVolume);
      this.sfxVolume = readSavedAudioVolume('megu.audio.sfx_volume', 0.8);
      this.clickSound = this.sound.add('click-sfx', { volume: this.sfxVolume });
      // One canvas-level listener covers all scenes and interactive objects,
      // even when a button consumes Phaser's pointer event or Main is paused.
      const canvas = this.game.canvas;
      const playGlobalClick = event => {
        if (event.button !== 0) return;
        const scenes = this.game.scene;
        if (scenes.isActive('BallTossMinigame') || scenes.isActive('JumpRopeMinigame')) return;
        if (!(this.sfxVolume > 0) || !this.cache.audio.exists('click-sfx')) return;
        // Resume within the gesture for browsers that suspend Web Audio.
        const context = this.sound.context;
        if (context?.state === 'suspended') context.resume().catch(() => {});
        this.clickSound.setVolume(this.sfxVolume);
        this.clickSound.play();
      };
      canvas.addEventListener('pointerdown', playGlobalClick, { capture: true, passive: true });
      this.events.once('shutdown', () => {
        canvas.removeEventListener('pointerdown', playGlobalClick, true);
      });
      this.meguVoiceSounds = ART.meguVoiceSfx.map((_, i) => this.sound.add(`megu-voice-${i + 1}`, { volume: this.sfxVolume }));
      this.foodSound = this.sound.add('food-sfx', { volume: this.sfxVolume });
      this.washSound = this.sound.add('wash-sfx', { volume: this.sfxVolume });
      this.sweepSound = this.sound.add('sweep-sfx', { volume: this.sfxVolume });
      this.bathMode = false;
      this.cleanMode = false;
      this.bathPointerDown = false;
      this.bathLastPointer = null;
      this.bathRubMs = 0;
      this.bathSoundPlayed = false;
      this.bathInstructionText = null;
      this.bathBubbles = [];
      this.hygieneFlySprites = [];
      this.hygieneFlyNextStepAt = [];
      this.happySound1 = this.sound.add('happy1-sfx', { volume: this.sfxVolume });
      this.happySound2 = this.sound.add('happy2-sfx', { volume: this.sfxVolume });
      this.happySound3 = this.sound.add('happy3-sfx', { volume: this.sfxVolume });
      this.houseChangedSound = this.cache.audio.exists('house-complete-sfx')
        ? this.sound.add('house-complete-sfx', { volume: this.sfxVolume }) : null;
      this.sfxLabel = this.add.text(278, 40, this.uiText('SFX volume'), textStyle(12)).setOrigin(0.5).setDepth(3);
      this.sfxTrack = this.add.rectangle(337, 40, 48, 8, 0x7b8499).setDepth(3).setInteractive({ useHandCursor: true });
      this.sfxFill = this.add.rectangle(313, 40, 0, 8, 0xffd34f).setOrigin(0, 0.5).setDepth(3);
      this.sfxKnob = this.add.circle(313, 40, 7, 0xffffff).setDepth(4).setStrokeStyle(2, 0x4f7cff).setInteractive({ useHandCursor: true });
      this.sfxHit = this.add.rectangle(337, 40, 70, 28, 0xffffff, 0.001).setDepth(5).setInteractive({ useHandCursor: true });
      [this.sfxLabel, this.sfxTrack, this.sfxFill, this.sfxKnob, this.sfxHit].forEach(o => { if (o) { o.setVisible(false); o.disableInteractive && o.disableInteractive(); } });
      this.setSfxVolume = value => {
        this.sfxVolume = Phaser.Math.Clamp(value, 0, 1);
        saveAudioVolume('megu.audio.sfx_volume', this.sfxVolume);
        if (this.clickSound) this.clickSound.setVolume(this.sfxVolume);
        if (this.meguVoiceSounds) this.meguVoiceSounds.forEach(sound => sound.setVolume(this.sfxVolume));
        if (this.foodSound) this.foodSound.setVolume(this.sfxVolume);
        if (this.washSound) this.washSound.setVolume(this.sfxVolume);
        if (this.happySound1) this.happySound1.setVolume(this.sfxVolume);
        if (this.happySound2) this.happySound2.setVolume(this.sfxVolume);
        if (this.happySound3) this.happySound3.setVolume(this.sfxVolume);
        if (this.characterCompleteSound) this.characterCompleteSound.setVolume(this.sfxVolume);
        if (this.houseChangedSound) this.houseChangedSound.setVolume(this.sfxVolume);
        if (this.onsenAmbientSound && this.onsenAmbientSound.setVolume) {
          const onsenScale = Number.isFinite(this.onsenAmbientVolumeScale) ? this.onsenAmbientVolumeScale : 0.6;
          this.onsenAmbientSound.setVolume(Phaser.Math.Clamp(this.sfxVolume * onsenScale, 0, 1));
        }
        const left = 313, right = 361, x = left + (right - left) * this.sfxVolume;
        this.sfxKnob.setPosition(x, 40);
        this.sfxFill.setSize(Math.max(0, x - left), 8);
        if (this.updateSettingsVolumeMarkers) this.updateSettingsVolumeMarkers();
      };
      this.sfxDragging = false;
      const setSfxFromPointer = pointer => this.setSfxVolume(Phaser.Math.Clamp((pointer.x - 313) / 48, 0, 1));
      const beginSfxDrag = pointer => { this.sfxDragging = true; setSfxFromPointer(pointer); };
      this.sfxTrack.disableInteractive();
      this.sfxHit.disableInteractive();
      this.sfxKnob.disableInteractive();
      this.input.on('pointermove', pointer => { if (this.sfxDragging && pointer.isDown) setSfxFromPointer(pointer); });
      this.input.on('pointerup', () => { this.sfxDragging = false; });
      this.setSfxVolume(this.sfxVolume);
  },
});


/* ===== Merged from MeguJukebox.js ===== */
/* MeguJukebox: Main-scene methods extracted from game.js. */


Object.assign(Main.prototype, {
playMenuSound(sound, volume) {
      if (!sound) return;
      if (sound.isPlaying) sound.stop();
      sound.setVolume(Phaser.Math.Clamp(Number(volume) || 0, 0, 1));
      sound.play();
    },
resumeBgmAfterCharacterMenu() {
      const shouldResume = !!this.characterMenuBgmShouldResume;
      this.characterMenuBgmShouldResume = false;
      if (shouldResume && this.bgmSound) {
        this.bgmSound.setVolume(this.musicVolume);
        if (!this.bgmSound.isPlaying) this.bgmSound.play();
      }
      if (this.audioUnlocked) this.nextMeguVoiceAt = this.time.now + Phaser.Math.Between(5000, 10000);
    }
});

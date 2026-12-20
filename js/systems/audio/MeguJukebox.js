/* Dedicated Main-scene system. */
Object.assign(Main.prototype, {
isJukeboxFurnitureObject(object) {
      if (!object || object.kind === 'food') return false;
      const item = this.getFurnitureDefinitionForObject(object);
      return !!(object.jukeboxFlag || (item && item.jukeboxFlag));
    },
getConfiguredHouseBgmTrackId(furniture = GAME_ATTRIBUTES.furn) {
      const objects = Array.isArray(furniture) ? furniture : [];
      for (let i = objects.length - 1; i >= 0; i--) {
        const object = objects[i];
        if (!this.isJukeboxFurnitureObject(object)) continue;
        const id = object.jukeboxTrackId != null ? object.jukeboxTrackId : object.bgmId;
        if (id != null && this.jukeboxTracks.some(track => String(track.id) === String(id))) return String(id);
      }
      return null;
    },
findJukeboxFurnitureAt(x, y) {
      const objects = Array.isArray(GAME_ATTRIBUTES.furn) ? GAME_ATTRIBUTES.furn : [];
      const depthMap = this.getFurnitureDepthMap();
      const order = objects.map((object, index) => ({ object, index, depth: depthMap.get(object) || 0 }))
        .filter(entry => this.isJukeboxFurnitureObject(entry.object))
        .sort((a, b) => b.depth - a.depth || b.index - a.index);
      for (const entry of order) {
        const sprite = this.furnitureSprites && this.furnitureSprites[entry.index];
        if (sprite && sprite.active && sprite.visible && sprite.alpha > 0.05 && sprite.getBounds().contains(x, y)) return entry.index;
        // A furniture image can still be loading when the user clicks it. Keep
        // the placed object's hit area available so the jukebox is not locked
        // behind the temporary placeholder texture.
        if ((!sprite || !sprite.active || !sprite.visible || sprite.alpha <= 0.05) &&
            Math.abs(x - Number(entry.object.x || 0)) <= 56 &&
            y >= Number(entry.object.y || 0) - 100 && y <= Number(entry.object.y || 0) + 12) return entry.index;
      }
      return -1;
    },
startJukeboxPlacement() {
      // A house can contain only one jukebox. Check persisted furniture, not sprites:
      // sprites may not yet be loaded when the player presses the menu button.
      const placed = this.getActiveFurnitureLayout?.() || GAME_ATTRIBUTES.furn || [];
      const alreadyPlaced = placed.some(object => object && object.kind !== 'food' && (
        this.isJukeboxFurnitureObject(object) ||
        String(object.furnitureId ?? object.id ?? '') === '99998' ||
        String(object.assetStem ?? '').toUpperCase() === 'KG99998'
      ));
      if (alreadyPlaced) {
        if (typeof this.showMeguMessage === 'function') this.showMeguMessage('A jukebox is already placed.');
        return;
      }
      // ID 99998 is the requested jukebox placement item. Fall back to its canonical
      // asset definition if the thumbnail atlas omitted it from the picker index.
      const item = (this.furnitureDefsById && this.furnitureDefsById.get('99998'))
        || this.makeFurnitureDefinition('KG99998', '99998', 64, 64);
      item.jukeboxFlag = true;
      this.closeFooterMenu();
      this.closeJukeboxMenu();
      this.toggleFurn(false);
      this.startEdit(item, false);
    },
closeJukeboxMenu() {
      // Invalidate pending preview loads before removing the modal. This prevents
      // a late audio load from changing music after Cancel/Close.
      this.jukeboxPlaybackRequestId = (this.jukeboxPlaybackRequestId || 0) + 1;
      // Destroy every modal object, even if Phaser has already marked it inactive.
      // In particular, never leave the dimming backdrop or its hit area behind.
      this.jukeboxStringPickerScope?.destroy();
      this.jukeboxStringPickerScope = null;
      this.destroyUiObjects(this.jukeboxMenuObjects, { removeListeners: true, destroyInactive: true });
      this.jukeboxMenuObjects = [];
      this.jukeboxMenuOpen = false;
      this.jukeboxMenuClosing = false;
      this.jukeboxMenuFurnitureIndex = -1;
      this.jukeboxMenuSelectedTrackId = null;
      this.jukeboxMenuOriginalTrackId = null;
      // The backdrop is an ordinary scene object, not a camera fade. Reset both
      // camera FX and alpha so no interrupted transition can leave the house dim.
      const camera = this.cameras && this.cameras.main;
      if (camera) { camera.resetFX(); camera.setAlpha(1); }
    },
openJukeboxMenu(furnitureIndex) {
      if (this.visitingHouse || this.friendHouseTransition || this.jukeboxMenuOpen) return;
      const object = GAME_ATTRIBUTES.furn && GAME_ATTRIBUTES.furn[furnitureIndex];
      if (!this.isJukeboxFurnitureObject(object)) return;
      this.closeFooterMenu();
      this.jukeboxMenuOpen = true;
      this.jukeboxMenuFurnitureIndex = furnitureIndex;
      this.jukeboxMenuPage = 0;
      this.jukeboxMenuOriginalTrackId = object.jukeboxTrackId != null ? String(object.jukeboxTrackId)
        : (object.bgmId != null ? String(object.bgmId) : null);
      this.jukeboxMenuSelectedTrackId = this.jukeboxMenuOriginalTrackId;
      const tracks = this.jukeboxTracks || [];
      this.jukeboxStringPickerScope = MeguStringPicker.open(this, {
        title: 'Select Music', board: false,
        entries: tracks.map(track => ({label: `${track.name || `Track ${track.id}`}${Number(track.level || 1) > Math.max(1, Number(GAME_ATTRIBUTES.level) || 1) ? `  (Lv.${track.level})` : ''}`})),
        selected: tracks.findIndex(track => String(track.id) === this.jukeboxMenuSelectedTrackId),
        onSelect: async index => {
          const target = GAME_ATTRIBUTES.furn && GAME_ATTRIBUTES.furn[this.jukeboxMenuFurnitureIndex];
          if (!target || !this.isJukeboxFurnitureObject(target)) { this.closeJukeboxMenu(); return; }
          this.jukeboxMenuSelectedTrackId = String(tracks[index].id);
          this.audioUnlocked = true;
          try { await this.playJukeboxTrack(tracks[index].id); }
          catch (error) { console.warn('[MEGU] Jukebox preview could not be played:', error); }
        },
        onBack: () => this.cancelJukeboxMenu(),
        onConfirm: () => {
          const target = GAME_ATTRIBUTES.furn && GAME_ATTRIBUTES.furn[this.jukeboxMenuFurnitureIndex];
          if (!target || !this.isJukeboxFurnitureObject(target)) { this.closeJukeboxMenu(); return; }
          const id = this.jukeboxMenuSelectedTrackId;
          if (id == null || id === '') { delete target.jukeboxTrackId; delete target.bgmId; }
          else { target.jukeboxTrackId = String(id); delete target.bgmId; }
          save(); this.closeJukeboxMenu();
          this.playJukeboxTrack(id == null || id === '' ? null : id).catch(error => console.warn('[MEGU] Music playback failed:', error));
        }
      });
    },
async playJukeboxTrack(trackId, { fallbackFile = null, keepPlaying = false } = {}) {
      // Each request gets a monotonically increasing token. If another track is
      // selected while an MP3 is loading, only the newest request may take over.
      const playbackRequestId = (this.jukeboxPlaybackRequestId || 0) + 1;
      this.jukeboxPlaybackRequestId = playbackRequestId;
      const track = trackId == null
        ? (fallbackFile ? { id: `scene-default-${fallbackFile}`, file: fallbackFile } : null)
        : this.jukeboxTracks.find(item => String(item.id) === String(trackId));
      if (trackId != null && !track) throw new Error(`Unknown jukebox track: ${trackId}`);

      if (keepPlaying && this.currentJukeboxTrackId === (track ? String(track.id) : null) && this.bgmSound?.isPlaying) return true;

      let nextSound = this.defaultBgmSound;
      if (track) {
        const key = `jukebox-bgm-${String(track.id).replace(/[^a-z0-9_-]/gi, '-')}`;
        if (!this.cache.audio.exists(key)) {
          let pending = this.jukeboxAudioLoadPromises.get(key);
          if (!pending) {
            pending = new Promise((resolve, reject) => {
              const cleanup = () => {
                this.load.off(`filecomplete-audio-${key}`, complete);
                this.load.off('loaderror', fail);
                this.jukeboxAudioLoadPromises.delete(key);
              };
              const complete = () => {
                cleanup();
                this.cache.audio.exists(key) ? resolve() : reject(new Error(`Missing audio: ${track.file}.mp3`));
              };
              const fail = file => {
                if (file && file.key === key) {
                  cleanup();
                  reject(new Error(`Could not load ${track.file}.mp3`));
                }
              };
              this.load.once(`filecomplete-audio-${key}`, complete);
              this.load.on('loaderror', fail);
              this.load.audio(key, `assets/sound/bgm/${track.file}.mp3`);
              if (!(this.load.isLoading && this.load.isLoading())) this.load.start();
            });
            this.jukeboxAudioLoadPromises.set(key, pending);
          }
          await pending;
        }
        // Create a fresh instance for every selection. Reusing a previously
        // stopped Phaser sound can leave its WebAudio source in a stale state.
        nextSound = this.sound.add(key, { loop: true, volume: this.musicVolume });
      }

      // A newer preview/cancel may have been requested while this track loaded.
      if (playbackRequestId !== this.jukeboxPlaybackRequestId) {
        if (nextSound && nextSound !== this.defaultBgmSound && nextSound.destroy) nextSound.destroy();
        return false;
      }

      const previous = this.bgmSound;
      // Stop unconditionally: Phaser's isPlaying flag can be false during an
      // audio-context transition even though the old instance still owns a node.
      if (previous && previous !== nextSound) {
        try { previous.stop(); } catch (e) {}
        if (previous !== this.defaultBgmSound && previous.destroy) {
          try { previous.destroy(); } catch (e) {}
        }
      }

      this.bgmSound = nextSound;
      this.currentJukeboxTrackId = track ? String(track.id) : null;
      if (nextSound) {
        nextSound.setVolume(this.musicVolume);
        // Start the new sound even when switching from another preview. The
        // browser audio context is unlocked by the user's track-selection click.
        if (!nextSound.isPlaying) {
          const played = nextSound.play({ loop: true, volume: this.musicVolume });
          if (played === false) {
            try {
              const context = this.sound && this.sound.context;
              if (context && context.state === 'suspended' && context.resume) context.resume();
            } catch (e) {}
          }
        }
      }
      return true;
    },
async cancelJukeboxMenu() {
      if (!this.jukeboxMenuOpen || this.jukeboxMenuClosing) return;
      this.jukeboxMenuClosing = true;
      const originalTrackId = this.jukeboxMenuOriginalTrackId;
      this.closeJukeboxMenu();
      try {
        await this.playJukeboxTrack(originalTrackId == null || originalTrackId === '' ? null : originalTrackId);
      } catch (error) {
        console.warn('[MEGU] Could not restore jukebox music after cancelling:', error);
      }
    }
});

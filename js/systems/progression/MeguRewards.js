/* Dedicated Main-scene system. */
Object.assign(Main.prototype, {
specialRewardCatalogEntry(key) {
      const raw = this.cache.json.get('special-store-description') || {};
      return ((raw.application || raw).special_store || []).find(row => String(row.item_name) === key);
    },
specialRewardName(key) {
      if (key === 'gold') return 'Gold';
      return this.getLocalizedString(this.specialRewardCatalogEntry(key)?.strings).name || key;
    },
queueItemRewards(rewards, options = {}) {
      if (options.preview) {
        this.previewItemRewards = (this.previewItemRewards || []).concat(rewards.map(reward => ({ ...reward, ...options })));
      } else enqueueMeguItemRewards(rewards, options);
    },
canShowItemRewards() {
      return !!this._initialSplashLoadComplete && !this.levelUpRewardState &&
          !this.medicineConfirmationObjects && !this.footerMenuOpen && !this.menuOpen && !this.foodOpen && !this.bOpen && !this.fOpen &&
          !this.editMode && !this.bathMode && !this.chargingRoomActive && !this.chargingRoomClosing && !this.gymActive && !this.gymClosing &&
          (!this.farmRoomActive || (this.farmRoomReady && !this.farmRoomClosing)) && !this.studyRoomActive && !this.studyRoomClosing && !this.daycareRoomActive && !this.daycareRoomClosing && !this.visitingHouse && !this.friendHouseTransition &&
          !this.isEvolutionAnimating && !this.evolutionTransition?.active && !this.dailyChargeAnimationRun && !this.stressCelebrationActive &&
          !this.foodSequenceActive && !this.messageBoardUi && !this.jukeboxMenuOpen && !this.accessoryPickerOpen && !this.accessoryEditorOpen;
    },
flushItemRewards() {
      if (!this.canShowItemRewards()) return;
      const pending = GAME_ATTRIBUTES.pendingItemRewards;
      const persisted = Array.isArray(pending) && pending.length > 0;
      const entry = persisted ? pending[0] : this.previewItemRewards?.shift();
      if (!entry) return;
      const pet = String(GAME_ATTRIBUTES.petName || 'MEGU');
      const rewards = [entry].map(r => {
        if (r.renderedReward) return { ...r.renderedReward, pendingEntry: entry };
        const quantity = Math.max(1, Math.trunc(Number(r.quantity) || 1));
        let name = r.name, item = r.item, icon = r.icon, iconPath = r.iconPath, type = r.type;
        if (type === 'furniture') {
          const id = String(r.id ?? item?.id);
          item ||= this.furnitureDefsById?.get(id) || this.makeFurnitureDefinition(`KG${id}`, id);
          name ||= this.furnitureRecordsById?.get(id)?.name || item.name || `Furniture ${id}`;
        } else if (type === 'food') {
          item ||= this.foodDefs?.find(v => String(v.id) === String(r.id));
          name ||= item?.name || `Food ${r.id}`;
        } else if (type === 'gold' || r.key === 'gold') { type = 'gold'; name ||= 'Gold'; }
        else if (r.key) {
          const row = this.specialRewardCatalogEntry(r.key);
          type = 'icon';
          name = this.specialRewardName(r.key);
          if (row) { icon = `special-store-icon-${row.id}`; iconPath = `assets/special_store/ID${row.id}@2x.png`; }
          else if (r.key === 'elixir') icon = 'elixir-confirm-icon';
        }
        const article = /^[aeiou]/i.test(name || '') ? 'an' : 'a';
        const amount = quantity > 1 || type === 'gold' ? `${quantity.toLocaleString()} × ${name}` : `${article} ${name}`;
        return { type, item, icon, iconPath, pendingEntry: persisted ? entry : null, confirmOk: true, appearSfx: 'house-changed-sfx',
          message: r.message || `${r.prefix ? r.prefix + '\n' : ''}${pet} ${r.verb || 'received'} ${amount}!` };
      });
      this.showLevelUpRewardSequence(rewards);
    },
showLevelUpRewardSequence(rewards) {
      const queue = (Array.isArray(rewards) ? rewards : []).filter(reward => reward && reward.message);
      if (!queue.length) return;
      // Stop an in-progress petting gesture before making the reward screen modal,
      // and restart the ambient voice timer so it won't fire immediately on close.
      if (this.pettingActive) this.endPetting();
      if (this.audioUnlocked) this.nextMeguVoiceAt = this.time.now + Phaser.Math.Between(5000, 10000);
      if (this.levelUpRewardState && this.levelUpRewardState.container && this.levelUpRewardState.container.active) {
        this.levelUpRewardState.queue.push(...queue);
        return;
      }
      this.levelUpRewardState = { queue, index: 0, container: null, temporaryTextureKey: null, atlasKey: null };
      this.showLevelUpRewardAtIndex(0);
    },
showLevelUpRewardAtIndex(index) {
      const state = this.levelUpRewardState;
      if (!state || index < 0 || index >= state.queue.length) {
        if (state) this.levelUpRewardState = null;
        return;
      }
      if (state.container && state.container.active) state.container.destroy(true);
      if (state.temporaryTextureKey && this.textures.exists(state.temporaryTextureKey)) this.removeTextureIfUnused(state.temporaryTextureKey);
      state.temporaryTextureKey = null;
      state.atlasKey = null;
      state.index = index;
      const reward = state.queue[index];
      const layout = (id, fallback) => MeguMenuLayouts.button(this, 'level_reward', id, fallback);
      const popup = layout('panel', { x: W / 2 - 235, y: 155, width: 470, height: 330 });
      const popupCenterX = popup.x + popup.width / 2;
      const popupCenterY = popup.y + popup.height / 2;
      const local = (id, fallback) => {
        const item = layout(id, fallback);
        return { ...item, cx: item.x + item.width / 2 - popupCenterX, cy: item.y + item.height / 2 - popupCenterY };
      };
      const imageArea = local('reward_image', { x: W / 2 - 60, y: 170, width: 120, height: 120 });
      const messageArea = local('message', { x: W / 2 - 135, y: 333, width: 270, height: 66 });
      const closeArea = local('close', { x: W / 2 - 24, y: 427, width: 48, height: 48 });
      const container = this.add.container(popupCenterX, popupCenterY).setDepth(100000);
      state.container = container;
  
      // An invisible modal surface consumes taps outside the close button. The
      // reward can only advance/dismiss through the explicit close image.
      const blocker = this.add.rectangle(0, 0, 1280, 1280, 0xffffff, 0).setInteractive();
      blocker.setDepth(0);
      container.add(blocker);
  
      // White reward-image frame. Use a native rectangle GameObject so it is
      // reliably rendered as a child of the reward container on every renderer.
      const imageBox = this.add.rectangle(imageArea.cx, imageArea.cy, imageArea.width, imageArea.height, 0xffffff, 1)
        .setOrigin(0.5)
        .setStrokeStyle(1, 0xd8d8d8, 1);
      imageBox.setDepth(1);
      container.add(imageBox);
  
      // Expand the existing speech-card background to surround the complete
      // reward layout: 10px above the 120x120 item frame and 10px below the
      // 48px close button. The frame spans y=-155..-35 and the close button
      // spans y=107..155, fitting the centered 470x330 medium background.
      const rewardCardTop = -155;
      const rewardCardBottom = 155;
      const rewardCardHeight = rewardCardBottom - rewardCardTop;
      const rewardCardCenterY = (rewardCardTop + rewardCardBottom) / 2;
      let rewardMessageBackground;
      if (this.textures.exists('level-reward-message-bg')) {
        // Dedicated medium artwork for reward popups only; keep its 470x330
        // dimensions and center it on the reward container.
        rewardMessageBackground = this.add.image(0, 0, 'level-reward-message-bg')
          .setOrigin(0.5)
          .setDisplaySize(popup.width, popup.height);
      } else {
        rewardMessageBackground = this.add.rectangle(0, 0, popup.width, popup.height, 0x26392b, 0.96)
          .setOrigin(0.5)
          .setStrokeStyle(2, 0x8bd889);
      }
      rewardMessageBackground.setDepth(0);
      container.add(rewardMessageBackground);
  
      const addRewardImage = (key, frame, sourceWidth, sourceHeight) => {
        if (!container.active || !this.textures.exists(key)) return;
        const image = this.add.image(imageArea.cx, imageArea.cy, key, frame);
        image.setOrigin(0.5);
        const width = Math.max(1, Number(sourceWidth) || image.width || 1);
        const height = Math.max(1, Number(sourceHeight) || image.height || 1);
        const scale = Math.min((imageArea.width - 12) / width, (imageArea.height - 12) / height);
        image.setScale(scale).setDepth(2);
        container.add(image);
      };
  
      if (reward.type === 'icon' && reward.icon) {
        if (this.textures.exists(reward.icon)) addRewardImage(reward.icon);
        else if (reward.iconPath) {
          this.load.once(`filecomplete-image-${reward.icon}`, () => {
            if (container.active && this.textures.exists(reward.icon)) addRewardImage(reward.icon);
          });
          this.load.image(reward.icon, reward.iconPath);
          if (!this.load.isLoading()) this.load.start();
        }
      } else if (reward.type === 'gold') {
        if (this.textures.exists('level-reward-gold')) addRewardImage('level-reward-gold');
      } else if (reward.type === 'food' && reward.item) {
        const item = reward.item;
        const atlas = this.findTransientAtlasConfig(item.key);
        if (atlas) {
          state.atlasKey = atlas.key;
          this.loadTransientAtlas(atlas).then(loaded => {
            if (loaded && container.active && this.textures.exists(item.key) && this.textures.get(item.key).has(item.frame)) {
              const frame = this.textures.get(item.key).get(item.frame);
              addRewardImage(item.key, item.frame, frame && frame.width, frame && frame.height);
            }
          });
        }
      } else if (reward.type === 'furniture' && reward.item) {
        const item = reward.item;
        const animation = item.animation || this.furnitureRecordsById?.get(String(item.id))?.animation;
        if (animation) {
          // The catalog thumbnail is cropped to the first spritesheet entry.
          // Never use the raw furniture PNG for an animated reward.
          const definition = this.furnitureDefsById?.get(String(item.id)) || item;
          const atlas = this.findTransientAtlasConfig(definition.thumbnailKey);
          if (atlas && definition.thumbnailFrame) {
            state.atlasKey = atlas.key;
            this.loadTransientAtlas(atlas).then(loaded => {
              if (loaded && container.active && this.textures.exists(atlas.key) &&
                  this.textures.get(atlas.key).has(definition.thumbnailFrame)) {
                addRewardImage(atlas.key, definition.thumbnailFrame);
              } else if (!container.active) {
                this.releaseAtlasTexture(atlas.key);
              }
            });
          }
        } else if (this.textures.exists(item.assetKey)) addRewardImage(item.assetKey);
        else {
          const key = item.assetKey;
          this.load.once(`filecomplete-image-${key}`, () => {
            if (container.active && this.textures.exists(key)) addRewardImage(key);
            else if (this.textures.exists(key) && !this.isFurnitureImageUsed(key)) this.removeTextureIfUnused(key);
          });
          this.queueFurnitureImage(item, true);
        }
      } else if (reward.type === 'house' && reward.item) {
        const item = reward.item;
        this.loadBackgroundThumbnailSource(item).then(sourceInfo => {
          if (!sourceInfo || !sourceInfo.image || !container.active) {
            if (sourceInfo && sourceInfo.temporary && sourceInfo.image) sourceInfo.image.src = '';
            return;
          }
          const key = `level-reward-house-${String(item.id).replace(/[^a-z0-9_-]/gi, '-')}`;
          if (!this.textures.exists(key)) {
            const texture = this.textures.createCanvas(key, 120, 120);
            if (texture) {
              const ctx = texture.getContext();
              const source = sourceInfo.image;
              const sw = Math.max(1, source.naturalWidth || source.width || 1);
              const sh = Math.max(1, source.naturalHeight || source.height || 1);
              const scale = Math.min(108 / sw, 108 / sh);
              const dw = sw * scale, dh = sh * scale;
              ctx.clearRect(0, 0, 120, 120);
              ctx.imageSmoothingEnabled = true;
              if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(source, (120 - dw) / 2, (120 - dh) / 2, dw, dh);
              texture.refresh();
              state.temporaryTextureKey = key;
              addRewardImage(key);
            }
          } else {
            state.temporaryTextureKey = key;
            addRewardImage(key);
          }
          if (sourceInfo.temporary && sourceInfo.image) sourceInfo.image.src = '';
        });
      }
  
      const message = this.add.text(messageArea.cx, messageArea.cy, reward.message, {
        fontFamily: 'sans-serif', fontSize: '16px', color: '#c9ff9f',
        stroke: '#18351b', strokeThickness: 3,
        align: 'center', wordWrap: { width: messageArea.width }, maxLines: 3,
        padding: { x: 8, y: 4 }
      }).setOrigin(0.5, 0.5).setDepth(3);
      this.fitTextToBounds(message, reward.message, {
        width: messageArea.width, height: messageArea.height, baseSize: 16, jaBaseSize: 16,
        jaMinSize: 8, jaMaxLines: 3, enBaseSize: 16, enMaxLines: 3
      });
      container.add(message);
  
      const closeKey = reward.confirmOk ? 'elixir-confirm-ok' : 'level-reward-close';
      if (this.textures.exists(closeKey)) {
        const close = this.add.image(closeArea.cx, closeArea.cy, closeKey).setOrigin(0.5).setDepth(4);
        const source = this.textures.get(closeKey).getSourceImage();
        const sw = Math.max(1, source && source.width || close.width || 1);
        const sh = Math.max(1, source && source.height || close.height || 1);
        const scale = Math.min(closeArea.width / sw, closeArea.height / sh);
        close.setScale(scale).setInteractive({ useHandCursor: true });
        const closeHitbox = this.add.zone(
          (closeArea.hitboxX ?? closeArea.x) + (closeArea.hitboxWidth ?? closeArea.width) / 2 - popupCenterX,
          (closeArea.hitboxY ?? closeArea.y) + (closeArea.hitboxHeight ?? closeArea.height) / 2 - popupCenterY,
          closeArea.hitboxWidth ?? closeArea.width, closeArea.hitboxHeight ?? closeArea.height
        ).setInteractive({ useHandCursor: true }).setDepth(5);
        closeHitbox.on('pointerdown', pointer => {
          if (pointer && pointer.event && pointer.event.stopPropagation) pointer.event.stopPropagation();
          if (!this.levelUpRewardState || this.levelUpRewardState.container !== container) return;
          if (reward.pendingEntry && GAME_ATTRIBUTES.pendingItemRewards?.[0] === reward.pendingEntry) {
            GAME_ATTRIBUTES.pendingItemRewards.shift();
            persistGameAttributes();
          }
          if (reward.type === 'gold' && this.cache.audio.exists('gold-sfx')) {
            try { this.sound.play('gold-sfx', { volume: Number(this.sfxVolume ?? 0.7) }); } catch (e) { console.warn('[Reward] Gold sound failed', e); }
          }
          const nextIndex = state.index + 1;
          if (container.active) container.destroy(true);
          if (state.temporaryTextureKey && this.textures.exists(state.temporaryTextureKey)) this.removeTextureIfUnused(state.temporaryTextureKey);
          if (state.atlasKey) {
            if (reward.type === 'furniture') this.releaseAtlasTexture(state.atlasKey);
            else this.releaseUnusedFoodAtlases();
          }
          state.index = -1;
          if (reward.type === 'furniture' && reward.item && !this.isFurnitureImageUsed(reward.item.assetKey)) {
            this.removeTextureIfUnused(reward.item.assetKey);
            if (this.furnitureImageLoadKeys) this.furnitureImageLoadKeys.delete(reward.item.assetKey);
          }
          state.container = null;
          state.temporaryTextureKey = null;
          state.atlasKey = null;
          if (nextIndex < state.queue.length) this.showLevelUpRewardAtIndex(nextIndex);
          else this.levelUpRewardState = null;
        });
        container.add([close, closeHitbox]);
      }
      if (reward.appearSfx && this.cache.audio.exists(reward.appearSfx)) {
        try { this.sound.play(reward.appearSfx, { volume: Number(this.sfxVolume ?? 0.7) }); } catch (e) { console.warn('[Reward] Sound playback failed', e); }
      }
    }
});

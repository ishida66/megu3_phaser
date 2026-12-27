// Shared room furniture renderer. Main owns catalog and asset loading; the
// target scene owns display objects. Contexts never share sprite arrays.
const MeguFurnitureRenderer = {
  createContext(layout) {
    return {layout, furnitureSprites:[], furniturePositionLabels:[], furnitureAnimationFrameLabels:[], furnitureDepthOrder:[], furnitureDepthOrderInitialized:false};
  },
  destroy(context) {
    if (!context) return;
    for (const key of ['furnitureSprites','furniturePositionLabels','furnitureAnimationFrameLabels']) {
      for (const object of context[key]) object?.destroy();
      context[key].length=0;
    }
  },
  render(owner, scene, context, minDepth=0.2, maxDepth=1.8) {
    return this.renderWithOwner.call(owner, scene, context, minDepth, maxDepth);
  },
  renderWithOwner(scene, context, minDepth, maxDepth) {
    const furnitureDepthByItem = MeguFurnitureRenderer.depthMap(context,minDepth,maxDepth);
    while(context.furnitureSprites.length>context.layout.length) context.furnitureSprites.pop()?.destroy();
    context.layout.forEach((q, i) => {
      if (!q) return;
      const isFoodProp = q && q.kind === 'food';
      let item;
      let textureKey;
      let frameName;
      let displayWidth;
      let displayHeight;
      let tintFoodFallback = false;
      if (isFoodProp) {
        textureKey = q.key || 'food-atlas-0';
        frameName = q.frame;
        const textureExists = this.textures.exists(textureKey) && frameName && this.textures.get(textureKey).has(frameName);
        if (!textureExists) {
          textureKey = '__DEFAULT';
          frameName = undefined;
          tintFoodFallback = true;
        }
        displayWidth = Math.max(12, Number(q.displayWidth) || 48);
        displayHeight = Math.max(12, Number(q.displayHeight) || 48);
        item = { width: displayWidth, height: displayHeight };
      } else {
        item = this.getFurnitureDefinitionForObject(q);
        if (item) {
          if (item.animation) {
            this.queueFurnitureAnimation(item, true, scene.load);
            const animationReady = this.textures.exists(item.animationAtlasKey) && this.anims.exists(item.animationKey);
            // Always prepare the standalone PNG as a fallback while the
            // animation atlas/sequence is unavailable, including atlas load
            // failures (not only malformed frame metadata).
            if (!animationReady && !this.textures.exists(item.assetKey)) {
              this.queueFurnitureImage(item, true, scene.load);
            }
          } else {
            this.queueFurnitureImage(item, true, scene.load);
          }
          const animatedReady = !!(item.animation && this.textures.exists(item.animationAtlasKey) && this.anims.exists(item.animationKey));
          textureKey = animatedReady ? item.animationAtlasKey : (this.textures.exists(item.assetKey) ? item.assetKey : '__DEFAULT');
          if (animatedReady) {
            const animationTexture = this.textures.get(textureKey);
            const animationFrames = animationTexture.getFrameNames(false);
            const firstToken = String(item.animation.list[0] == null ? '' : item.animation.list[0]).trim();
            frameName = animationTexture.has(firstToken)
              ? firstToken
              : (/^\d+$/.test(firstToken) && Number(firstToken) < animationFrames.length
                ? animationFrames[Number(firstToken)]
                : animationFrames[0]);
            // Animated furniture dimensions come from its own atlas JSON frame
            // metadata (sourceSize when trimmed), never the thumbnail atlas.
            const animationFrame = animationTexture.get(frameName);
            displayWidth = Math.max(1, Number(animationFrame && (animationFrame.realWidth || animationFrame.width)) || 64);
            displayHeight = Math.max(1, Number(animationFrame && (animationFrame.realHeight || animationFrame.height)) || 64);
          } else {
            frameName = undefined;
            // Static furniture dimensions come directly from the full-resolution
            // furniture PNG, not from the thumbnail atlas metadata.
            const furnitureTexture = this.textures.exists(item.assetKey) ? this.textures.get(item.assetKey) : null;
            const sourceImage = furnitureTexture && furnitureTexture.getSourceImage ? furnitureTexture.getSourceImage() : null;
            displayWidth = Math.max(1, Number(sourceImage && (sourceImage.naturalWidth || sourceImage.width)) || 64);
            displayHeight = Math.max(1, Number(sourceImage && (sourceImage.naturalHeight || sourceImage.height)) || 64);
          }
        } else {
          textureKey = '__DEFAULT';
          frameName = undefined;
          displayWidth = 48;
          displayHeight = 48;
          tintFoodFallback = true;
        }
      }
      // Furniture dimensions are taken from their actual PNG or animation JSON.
      // Food props retain their separately configured display dimensions.
      let sprite = context.furnitureSprites[i];
      if (!sprite || !sprite.active) {
        sprite = scene.add.sprite(q.x, q.y - displayHeight / 2, textureKey, frameName);
        context.furnitureSprites[i] = sprite;
      }
      const useAnimatedTexture = !isFoodProp && item && item.animation &&
        this.textures.exists(item.animationAtlasKey) && this.anims.exists(item.animationKey);
      // Do not call setTexture with a fixed frame on every render pass for an
      // animated sprite; that would continually reset its current animation frame.
      if (sprite.texture.key !== textureKey || (!useAnimatedTexture && sprite.frame.name !== frameName)) {
        sprite.setTexture(textureKey, frameName);
      }
      sprite.setPosition(q.x, q.y - displayHeight / 2)
        .setDisplaySize(displayWidth, displayHeight)
        .setFlipX(!!q.flipX)
        .setAlpha(1)
        .setTint(tintFoodFallback ? 0xffd34f : 0xffffff)
        // All furniture rendering follows the explicit bottom-to-top array.
        // Depth does not jump when an object moves across Y or when another is clicked.
        .setDepth(furnitureDepthByItem.get(q) ?? minDepth)
        .setVisible(!context.hidden);
      if (useAnimatedTexture) {
        this.createFurnitureAnimation(item);
        if (sprite.anims && (!sprite.anims.currentAnim || sprite.anims.currentAnim.key !== item.animationKey)) sprite.play(item.animationKey);
      }

      // Animated furniture frame debug labels are intentionally disabled.

      // Item-name / coordinate debug labels are intentionally omitted in furniture edit mode.
      const debugLabel = context.furniturePositionLabels?.[i];
      if (debugLabel && debugLabel.active) debugLabel.setVisible(false);
    });
  },
  depthMap(context,minDepth=0.2,maxDepth=1.8) {
    const order = MeguFurnitureRenderer.ensureOrder(context);
    return new Map(order.map((item,index)=>[item,minDepth+(index+1)/(order.length+1)*(maxDepth-minDepth)]));
  },
  ensureOrder(context) {
    const items=(context.layout || []).filter(Boolean);
    const valid=new Set(items), seen=new Set();
    const sorted=items.map((item,index)=>({item,index,rank:item.depthOrder!=null && item.depthOrder!=='' && Number.isFinite(Number(item.depthOrder))?Number(item.depthOrder):Infinity})).sort((a,b)=>a.rank===b.rank?a.index-b.index:a.rank-b.rank).map(e=>e.item);
    const order=[];
    for(const item of [...(context.furnitureDepthOrderInitialized?context.furnitureDepthOrder:[]),...sorted]) if(valid.has(item)&&!seen.has(item)){seen.add(item);order.push(item);}
    context.furnitureDepthOrder=order;context.furnitureDepthOrderInitialized=true;
    order.forEach((item,index)=>item.depthOrder=index);
    return order;
  }
};
// Existing editor APIs resolve runtime state through the active room context.
for (const key of ['furnitureSprites','furniturePositionLabels','furnitureAnimationFrameLabels','furnitureDepthOrder','furnitureDepthOrderInitialized']) {
  Object.defineProperty(Main.prototype,key,{configurable:true,get(){return this.getFurnitureRoomContext()[key];},set(value){this.getFurnitureRoomContext()[key]=value;}});
}
/* MeguFurnitureEditing: Main-scene methods extracted from game.js. */
Object.assign(Main.prototype, {
getFurnitureRoomContext() {
      return this.ryokanFurnitureSession?.context || (this.homeFurnitureContext ||= MeguFurnitureRenderer.createContext(GAME_ATTRIBUTES.furn));
    },
getActiveFurnitureLayout() {
      return this.ryokanFurnitureSession?.layout || GAME_ATTRIBUTES.furn;
    },
startEdit(item, consumeInventory = true) {
      if (!item || item.id == null) return;
      if (consumeInventory && !this.furnitureStoreMode) {
        if (this.ryokanFurnitureSession && this.getFurnitureInventoryCount(item.id) <= 0) return;
        if (this.getFurnitureInventoryCount(item.id) > 0) this.removeFurnitureFromInventory(item.id, 1);
      }
      this.toggleFurn(false);
      if (item.animation) this.queueFurnitureAnimation(item, true);
      else this.queueFurnitureImage(item, true);
      const placedFurniture = {
        kind: 'furniture',
        furnitureId: String(item.id),
        assetStem: String(item.assetStem || `KG${item.id}`),
        jukeboxFlag: !!item.jukeboxFlag,
        x: W / 2, y: 430, flipX: false
      };
      this.getActiveFurnitureLayout().push(placedFurniture);
      // A newly placed item is the newest selection; the prior selection becomes
      // the second-highest layer while all other saved furniture ordering stays intact.
      this.prioritizeFurnitureSelection(placedFurniture);
      this.editIdx = this.getActiveFurnitureLayout().length - 1;
      this.lastFurnitureClick = null;
      this.setEdit(true);
      save();
      this.updateGameAttributeDisplay();
    },
isOverFurnitureDeleteZone(x, y) {
      const z = this.deleteDropZoneBounds;
      return !!z && x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height;
    },
syncFurnitureDeleteZone(pointerX = -9999, pointerY = -9999) {
      if (!this.deleteDropZoneBg || !this.deleteDropZoneText) return;
      const visible = !!this.editMode;
      const draggingOver = visible && !!(this.drag && this.drag.moved) && this.isOverFurnitureDeleteZone(pointerX, pointerY);
      this.deleteDropZoneBg.setVisible(visible).setAlpha(draggingOver ? 0.65 : 1);
      this.deleteDropZoneText.setVisible(visible)
        .setText(draggingOver ? 'Release to delete' : 'Remove furniture')
        .setStyle({ fontSize: '11px', wordWrap: { width: 85 } });
    },
ensureFurnitureDepthOrder() {
      const context=this.getFurnitureRoomContext();
      context.layout=this.getActiveFurnitureLayout();
      return MeguFurnitureRenderer.ensureOrder(context);
    },
syncFurnitureDepthOrderRanks() {
      const order = Array.isArray(this.furnitureDepthOrder) ? this.furnitureDepthOrder : [];
      order.forEach((item, index) => {
        if (item && typeof item === 'object') item.depthOrder = index; // bottom = 0, frontmost = length - 1
      });
    },
captureFurnitureEditBaseOrder() {
      // Kept as the edit-mode entry hook, but no longer snapshots/recalculates
      // depths: the explicit array persists across selection, dragging, and exit.
      this.ensureFurnitureDepthOrder();
    },
getFurnitureDepthMap() {
      const context=this.getFurnitureRoomContext();
      context.layout=this.getActiveFurnitureLayout();
      return MeguFurnitureRenderer.depthMap(context);
    },
prioritizeFurnitureSelection(item) {
      if (!item || !Array.isArray(this.getActiveFurnitureLayout()) || !this.getActiveFurnitureLayout().includes(item)) return;
      const order = this.ensureFurnitureDepthOrder();
      const currentIndex = order.indexOf(item);
      if (currentIndex !== -1) order.splice(currentIndex, 1);
      order.push(item); // The newest selection is always the highest-ranked array entry.
      this.furnitureDepthOrder = order;
      this.syncFurnitureDepthOrderRanks();
      save();
    },
deleteEditedFurniture() {
      const idx = this.editIdx;
      if (idx < 0 || idx >= this.getActiveFurnitureLayout().length) return;
      const deletedItem = this.getActiveFurnitureLayout()[idx];
      const sprite = this.furnitureSprites[idx];
      if (sprite && sprite.active) sprite.destroy();
      this.furnitureSprites.splice(idx, 1);
      const positionLabel = this.furniturePositionLabels[idx];
      if (positionLabel && positionLabel.active) positionLabel.destroy();
      this.furniturePositionLabels.splice(idx, 1);
      const animationFrameLabel = this.furnitureAnimationFrameLabels && this.furnitureAnimationFrameLabels[idx];
      if (animationFrameLabel && animationFrameLabel.active) animationFrameLabel.destroy();
      if (this.furnitureAnimationFrameLabels) this.furnitureAnimationFrameLabels.splice(idx, 1);
      this.getActiveFurnitureLayout().splice(idx, 1);
      if (deletedItem?.kind !== 'food' && deletedItem?.furnitureId != null && String(deletedItem.furnitureId) !== '99998') {
        this.addFurnitureToInventory(deletedItem.furnitureId, 1, deletedItem.source || 'game');
      }
      this.furnitureDepthOrder = (this.furnitureDepthOrder || []).filter(item => item !== deletedItem);
      this.furnitureDepthOrderInitialized = true;
      this.syncFurnitureDepthOrderRanks();
      this.releaseUnusedFurnitureImages();
      if (deletedItem && deletedItem.kind === 'food') this.releaseUnusedFoodAtlases();
      // The last remaining item in the depth array stays on top after deletion.
      this.editIdx = -1;
      this.drag = null;
      this.lastFurnitureClick = null;
      save();
      this.updateGameAttributeDisplay();
      this.syncFurnitureDeleteZone();
    },
setEdit(on) {
      on = !!on;
      if (on === this.editMode) {
        this.mainUI.forEach(o => o.setVisible(!on));
        this.editUI.forEach(o => o.setVisible(on));
        if (this.editExitButton) this.editExitButton.setVisible(on);
        if (this.editExitLabel) this.editExitLabel.setVisible(on);
        this.syncFurnitureDeleteZone();
        return;
      }
  
      if (on) {
        // Freeze the room's current stacking order once. Edit-mode drawing uses
        // this snapshot instead of recalculating depth from current Y coordinates.
        this.captureFurnitureEditBaseOrder();
        // Remember movement state so MEGU can resume after furniture editing, but
        // never wander or advance while hidden behind the editor.
        this.editSavedPetMotion = {
          target: { x: this.target.x, y: this.target.y },
          wander: this.wander,
          clickMoveActive: this.clickMoveActive,
          look: this.look,
          nextMoveStepAt: this.nextMoveStepAt
        };
        this.target.x = this.pet.x;
        this.target.y = this.pet.y;
        this.wander = false;
        this.clickMoveActive = false;
        this.nextMoveStepAt = this.time.now + 500;
        this.blinkUntil = 0;
  
        // Hide all character layers and labels, and silence the random voice/message loop.
        if (this.characterNameText) this.characterNameText.setVisible(false);
        // No on-screen SFX debug label.
        if (this.g) this.g.setVisible(false);
        if (this.meguMessageTimer) { this.meguMessageTimer.remove(false); this.meguMessageTimer = null; }
        if (this.meguMessageContainer && this.meguMessageContainer.active) this.meguMessageContainer.destroy(true);
        this.meguMessageContainer = null;
        (this.meguVoiceSounds || []).forEach(sound => {
          if (!sound) return;
          sound.off('complete');
          if (sound.isPlaying) sound.stop();
        });
        this.currentMeguVoiceKey = '';
        this.nextMeguVoiceAt = null;
      } else {
        // Resume the movement target that was in effect before edit mode.
        const savedMotion = this.editSavedPetMotion;
        if (savedMotion) {
          this.target.x = savedMotion.target.x;
          this.target.y = savedMotion.target.y;
          this.wander = !!savedMotion.wander;
          this.clickMoveActive = !!savedMotion.clickMoveActive;
          this.look = Number(savedMotion.look) || 0;
          this.nextMoveStepAt = this.time.now + 500;
        }
        this.editSavedPetMotion = null;
        if (this.characterNameText) this.characterNameText.setVisible(true);
        if (this.g) this.g.setVisible(true);
        // No on-screen SFX debug label.
        // Start a fresh randomized interval instead of firing a voice immediately on exit.
        if (this.audioUnlocked) this.nextMeguVoiceAt = this.time.now + Phaser.Math.Between(5000, 10000);
      }
  
      this.editMode = on;
      this.syncMeguMenuVisibility();
      this.mainUI.forEach(o => o.setVisible(!on));
      this.editUI.forEach(o => o.setVisible(on));
      if (this.editExitButton) this.editExitButton.setVisible(on);
      if (this.editExitLabel) this.editExitLabel.setVisible(on);
      this.syncFurnitureDeleteZone();
      if (on && this.editIdx >= 0 && this.getActiveFurnitureLayout()[this.editIdx]) {
        this.prioritizeFurnitureSelection(this.getActiveFurnitureLayout()[this.editIdx]);
      }
      if (!on) {
        this.editIdx = -1;
        this.drag = null;
        this.lastFurnitureClick = null;
        // Keep furnitureDepthOrder and each item's depthOrder so the scene stack
        // remains stable after leaving edit mode and after a reload.
        save();
      }
    }
});

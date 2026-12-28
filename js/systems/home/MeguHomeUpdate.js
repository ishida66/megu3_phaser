// Home-scene per-frame update responsibilities extracted from Main.update().
// Loaded after game.js; methods retain Main scene context through prototype mixin.

Object.assign(Main.prototype, {
  updateVisitorHouseHost(time) {
    if (this.visitingHouse && this.visitingHouse.hostRenderer && this.visitingHouse.hostRenderer.layer && this.visitingHouse.hostRenderer.layer.active) {
      const visit=this.visitingHouse,renderer=visit.hostRenderer,host=renderer.sprite,friend=visit.hostPetTarget;
      const textureKey=friend && friend.key ? friend.key : renderer.atlasKey;
      const texture=this.textures.exists(textureKey)?this.textures.get(textureKey):null;
      if(friend&&texture){
        renderer.setDepth(4+(friend.y-400)*0.01);
        const petting=friend.petPoseUntil>time&&!!friend.petPoseFrame&&texture.has(friend.petPoseFrame);
        if(petting){
          if(renderer.state!==MeguRenderer.STATES.HAPPY)renderer.setState(MeguRenderer.STATES.HAPPY);
          friend._standing=false;friend._idleStill=false;
        }else{
          friend.petPoseUntil=0;friend.petPoseFrame=null;
          if(Math.hypot(friend.targetX-friend.x,friend.targetY-friend.y)<=0.5){
            if(time>=friend.nextWanderAt){
              const wanderPoint=randomHomeWalkablePoint();
              friend.targetX=wanderPoint.x;friend.targetY=wanderPoint.y;
              friend.nextWanderAt=time+Phaser.Math.Between(1800,4200);
            }
          }
          const dx=friend.targetX-friend.x,dy=friend.targetY-friend.y,d=Math.hypot(dx,dy);
          const moving=d>0.5;
          let movedThisStep=false;
          if(moving){
            if(!friend.nextMoveStepAt||time>=friend.nextMoveStepAt){
              const stepSize=2;
              const distance=Math.min(d,stepSize);
              const nextX=friend.x+dx/d*distance,nextY=friend.y+dy/d*distance;
              if(!isInsideHomeWalkableArea(nextX,nextY)){
                friend.targetX=friend.x;friend.targetY=friend.y;friend.nextWanderAt=time+Phaser.Math.Between(1800,4200);
              }else{
                friend.x=nextX;friend.y=nextY;
                movedThisStep=true;
              }
              friend.look=Math.sign(dx)||friend.look;
              friend.walkFrameToggle=!friend.walkFrameToggle;
              friend.nextMoveStepAt=time+500;
              if(distance>=d-0.001){friend.x=friend.targetX;friend.y=friend.targetY;friend.nextWanderAt=time+Phaser.Math.Between(1800,4200);}
            }
          }else{
            friend.nextMoveStepAt=time+500;
          }
          const facingDistance=Math.hypot(friend.targetX-friend.x,friend.targetY-friend.y);
          const idleForFacing=facingDistance<=0.5;
          if(idleForFacing){
            if(!friend.nextIdleFacingAt)friend.nextIdleFacingAt=time+Phaser.Math.Between(1200,3500);
            if(time>=friend.nextIdleFacingAt){friend.look=friend.look<0?1:-1;friend.nextIdleFacingAt=time+Phaser.Math.Between(1200,3500);}
          }else friend.nextIdleFacingAt=0;
          const idleEligible=!moving;
          const hasStill=renderer.hasState(MeguRenderer.STATES.HAPPY);
          if(!friend.nextIdleStillAt)friend.nextIdleStillAt=time+Phaser.Math.Between(18000,35000);
          if(friend.idleStillUntil&&(time>=friend.idleStillUntil||!idleEligible)){
            friend.idleStillUntil=0;friend.nextIdleStillAt=time+Phaser.Math.Between(18000,35000);
          }
          if(!friend.idleStillUntil&&time>=friend.nextIdleStillAt){
            if(idleEligible&&hasStill){friend.idleStillUntil=time+Phaser.Math.Between(4000,6500);friend.idleStillMirror=Math.random()<0.5;}
            else friend.nextIdleStillAt=time+Phaser.Math.Between(18000,35000);
          }
          const idleStill=!!friend.idleStillUntil&&time<friend.idleStillUntil&&idleEligible&&hasStill;
          if(moving){
            if(renderer.animation!=='walking'||!renderer.manualAnimation)renderer.playAnimation('walking',{manual:true});
            else if(movedThisStep)renderer.advanceAnimationFrame();
          }else if(idleStill){
            if(renderer.state!==MeguRenderer.STATES.HAPPY)renderer.setState(MeguRenderer.STATES.HAPPY);
          }else if(renderer.animation!=='standing'||renderer.manualAnimation){
            renderer.playAnimation('standing');
          }
          if(!moving&&!idleStill)friend._standing=true;
          else friend._standing=false;
          friend._idleStill=idleStill;
          renderer.setFlipX(idleStill?((friend.look>0)!==friend.idleStillMirror):(friend.look>0));
        }
        if(!renderer.isMovementLocked())renderer.setPosition(friend.x,friend.y);
        friend.x=host.x;friend.y=host.y;

      }
    }
  },
  updateHomeTransitionGate(time) {
    if (this.evolutionTransition && this.evolutionTransition.active) {
      this.updateEvolutionTransition(time);
      return true;
    }
    return false;
  },
  updateHomeAmbientVoice(time) {
    if (!this.levelUpRewardState && !this.stressCelebrationActive && !this.editMode && !this.menuOpen && this.audioUnlocked && this.nextMeguVoiceAt != null && time >= this.nextMeguVoiceAt) {
      this.playRandomMeguVoice(time);
    }
  },
  updateHomeFoodCompletion(time) {
    if (this.foodActionActive && time >= this.foodAnimationUntil) {
      this.foodActionActive = false;
      this.foodAnimationUntil = 0;
      if (this.foodSequenceStage === 'eating') {
        // Celebrate only after the full eating animation completes. Force the
        // large heart asset here; normal petting keeps its 60/30/10 random mix.
        if (this.foodStressBonus > 0) this.beginStressCelebration(this.foodTotalFriendshipReward, 'heart-l');
        else this.popHeart('heart-l');
        this.foodStressBonus = 0; this.foodTotalFriendshipReward = 0;
        this.foodSequenceStage = 'idle';
        this.foodSequenceActive = false;
        this.foodSequenceItem = null;
        // Feeding must always return the home renderer to its normal visible
        // body state. Other UI flows can hide the body sprite independently
        // of the renderer container, so restoring the container alone is not
        // sufficient.
        this.syncMeguMenuVisibility();
        this.clickMoveActive = false;
        this.nextMoveStepAt = time + 500;
        this.releaseUnusedFoodAtlases();
      }
    }
  },
  updateHomeBackground() {
    const preferredBackground = BG[GAME_ATTRIBUTES.bg];
    const B = (preferredBackground && this.textures.exists(preferredBackground.key) ? preferredBackground : null) ||
      BG.find(item => item && this.textures.exists(item.key));
    if (this.roomBg && B && this.textures.exists(B.key)) this.roomBg.setTexture(B.key).setDisplaySize(640, 640).setVisible(true);
    const bgg = this.bgg; bgg.clear();
    const fb = this.fb, ff = this.ff; fb.clear(); ff.clear();
  },
  cleanupHomeFurnitureSprites() {
    // Keep room props as sprites. Food selected from the Food menu can also be
    // stored as a persistent furniture-like object with its own atlas/frame.
    while (this.furnitureSprites.length > this.getActiveFurnitureLayout().length) this.furnitureSprites.pop().destroy();
    while (this.furniturePositionLabels.length > this.getActiveFurnitureLayout().length) {
      const label = this.furniturePositionLabels.pop();
      if (label && label.active) label.destroy();
    }
    while (this.furnitureAnimationFrameLabels.length > this.getActiveFurnitureLayout().length) {
      const label = this.furnitureAnimationFrameLabels.pop();
      if (label && label.active) label.destroy();
    }
  },
  renderHomeFurniture() {
    const context = this.getFurnitureRoomContext();
    context.layout = this.getActiveFurnitureLayout();
    context.hidden = !!this.visitingHouse;
    MeguFurnitureRenderer.render(this, this, context);
    this.g.clear();
  },
  updateHomePetMovement(time) {
    const bounds = this.farmRoomActive ? this.farmBounds() : this.daycareRoomActive ? this.daycareRoomBounds() : null;
    const step = Math.floor(time / 500), beat = step % 2;
    if (step !== this.lastStep) {
      this.lastStep = step;
      const foodApproach = this.foodSequenceActive && this.foodSequenceStage === 'approaching';
      const can = !this.pettingActive && !this.bathMode && !this.editMode && Number(GAME_ATTRIBUTES.health) > 0 && !this.movementStopped && !this.foodActionActive && !this.foodSequenceActive;
      if ((this.movementStopped && !foodApproach) || this.foodActionActive || (this.foodSequenceActive && !foodApproach)) {
        this.target.x = this.pet.x; this.target.y = this.pet.y; this.wander = false;
      }
      if (can && Math.hypot(this.target.x - this.pet.x, this.target.y - this.pet.y) <= 0.5 && Math.random() < 0.1) {
        const wanderPoint = bounds ? {x:Phaser.Math.FloatBetween(bounds.left,bounds.right),y:Phaser.Math.FloatBetween(bounds.top,bounds.bottom)} : randomHomeWalkablePoint();
        this.target.x = wanderPoint.x;
        this.target.y = wanderPoint.y;
        this.wander = true;
      }
    }
    // Move in discrete, small increments on a short timer instead of smooth per-frame motion.
    const foodApproach = this.foodSequenceActive && this.foodSequenceStage === 'approaching';
    if (this.movementStopped && !foodApproach) { this.target.x = this.pet.x; this.target.y = this.pet.y; this.wander = false; }
    const canMove = !this.pettingActive && !(this.levelUpCelebrationUntil && time < this.levelUpCelebrationUntil) && !this.stressCelebrationActive && !this.accessoryPickerOpen && !this.accessoryEditorOpen && !this.bathMode && !this.editMode && (Number(GAME_ATTRIBUTES.health) > 0 || foodApproach) && (!this.movementStopped || foodApproach) && !this.foodActionActive && (!this.foodSequenceActive || foodApproach) && !(this.petClickUntil && time < this.petClickUntil);
    const dx = this.target.x - this.pet.x, dy = this.target.y - this.pet.y, d = Math.hypot(dx, dy);
    if (canMove && d > 0.5) {
      if (!this.nextMoveStepAt || time >= this.nextMoveStepAt) {
        const stepSize = (this.wander ? 4 : 12) * (this.clickMoveActive ? 2 : 1) * 0.5;
        const distance = Math.min(d, stepSize);
        const nextX=this.pet.x+dx/d*distance, nextY=this.pet.y+dy/d*distance;
        if(!(bounds ? nextX>=bounds.left && nextX<=bounds.right && nextY>=bounds.top && nextY<=bounds.bottom : isInsideHomeWalkableArea(nextX,nextY))){
          this.target.x=this.pet.x; this.target.y=this.pet.y; this.wander=false; this.clickMoveActive=false;
        } else {
          this.pet.x=nextX; this.pet.y=nextY; this.look = Math.sign(dx);
        }
        // Toggle the walking frame exactly when a discrete movement step occurs.
        this.walkFrameToggle = !this.walkFrameToggle;
        if (this.meguRenderer && this.meguRenderer.animation === 'walking') this.meguRenderer.advanceAnimationFrame();
        this.nextMoveStepAt = time + (this.clickMoveActive ? 250 : 500);
        if (distance >= d - 0.001) this.clickMoveActive = false;
      }
    } else {
      this.nextMoveStepAt = time + 500;
      if (!this.editMode && (d <= 0.5 || !canMove)) {
        if (d <= 0.5) { this.pet.x = this.target.x; this.pet.y = this.target.y; this.wander = false; this.clickMoveActive = false; }
      }
    }

  },
  updateHomePetFacing(time) {
    // Randomly change MEGU's facing while stationary or being petted. Movement
    // still determines the facing direction, and the randomized interval avoids
    // a predictable rhythm. No visible hitbox/debug rectangle is drawn.
    const facingDistance = Math.hypot(this.target.x - this.pet.x, this.target.y - this.pet.y);
    const isIdleForFacing = facingDistance <= 0.5 && !this.clickMoveActive && !this.wander;
    const facingBusy = this.bathMode || this.editMode || this.foodActionActive || this.foodSequenceActive;
    const idleStillInProgress = !!this.idleStillUntil && time < this.idleStillUntil;
    const randomFacingAllowed = !facingBusy && !idleStillInProgress && (this.pettingActive || isIdleForFacing);
    if (randomFacingAllowed) {
      if (!this.nextIdleFacingAt) this.nextIdleFacingAt = time + Phaser.Math.Between(1200, 3500);
      if (time >= this.nextIdleFacingAt) {
        this.look = this.look < 0 ? 1 : -1;
        this.nextIdleFacingAt = time + Phaser.Math.Between(1200, 3500);
      }
    } else {
      this.nextIdleFacingAt = 0;
    }

  },
  renderHomeCharacter(time, delta) {
    const g = this.g;
    const r = 42, k = r / 84;
    const col = FALLBACK_CHARACTER[1];
    this.finishFoodApproachIfArrived(this.foodActionToken);
    const joy = time < this.joyUntil;
    const mood = joy ? 2 : 0;
    // Keep the character completely still while idle: no bounce or side-to-side sway.
    const bounce = 0;
    const sway = 0;
    const px = this.pet.x, py = this.pet.y - r;
    // No on-screen SFX debug label.
    // Do not render the character's internal ID/name label behind MEGU.
    if (this.characterNameText) this.characterNameText.setVisible(false);

    // Ground shadow is owned exclusively by MeguRenderer; do not draw a second one here.
    const activeDef = this.characterDefs && this.characterDefs[getCharacterIndex(this.characterDefs)];
    // The renderer's atlas is authoritative. Reconstructing a key from the
    // character ID can disagree with custom textureKey entries and make the
    // legacy fallback hide the renderer body while leaving its shadow alive.
    const atlasKey = this.meguRenderer && !this.meguRenderer.destroyed && this.meguRenderer.atlasKey
      ? this.meguRenderer.atlasKey
      : (activeDef ? meguTextureKey(activeDef.id, GAME_ATTRIBUTES.shiny === true) : 'ID1');
    const approachMoving = this.foodSequenceActive && this.foodSequenceStage === 'approaching';
    // Zero-HEALTH incapacitation is suspended while MEGU is going to eat.
    // This lets the character use its normal walking frames to reach the food.
    const healthIncapacitated = Number(GAME_ATTRIBUTES.health) <= 0 && !approachMoving;
    const moving = Math.hypot(this.target.x - this.pet.x, this.target.y - this.pet.y) > 1 && !healthIncapacitated && (!this.movementStopped || approachMoving) && !this.foodActionActive && (!this.foodSequenceActive || approachMoving);
    const clicked = !!this.petClickUntil && time < this.petClickUntil;
    const foodFrame = atlasKey + '_10-2x';
    const foodPose = this.foodActionActive && time < this.foodAnimationUntil && this.textures.exists(atlasKey) && this.textures.get(atlasKey).has(foodFrame);
    const stillFrame = atlasKey + '_11-2x';
    const hasStillFrame = !!(this.textures.exists(atlasKey) && this.textures.get(atlasKey).has(stillFrame));
    const petClickFrameActive = !!(clicked && this.petClickFrame && this.textures.exists(atlasKey) && this.textures.get(atlasKey).has(this.petClickFrame));
    if (!clicked) this.petClickFrame = null;
    const baseScreenForStill = !this.editMode && !this.menuOpen && !this.bOpen && !this.fOpen && !this.foodOpen && !this.footerMenuOpen;
    const idleEligibleForStill = !healthIncapacitated && baseScreenForStill && !moving && !clicked && !this.pettingActive && !this.foodActionActive && !this.foodSequenceActive;
    if (!this.nextIdleStillAt) this.nextIdleStillAt = time + Phaser.Math.Between(18000, 35000);
    if (this.idleStillUntil && (time >= this.idleStillUntil || !idleEligibleForStill)) {
      this.idleStillUntil = 0;
      this.nextIdleStillAt = time + Phaser.Math.Between(18000, 35000);
    }
    if (!this.idleStillUntil && time >= this.nextIdleStillAt) {
      if (idleEligibleForStill && hasStillFrame) {
        // Base duration is about five seconds; add natural timing variation.
        this.idleStillUntil = time + Phaser.Math.Between(4000, 6500);
        this.idleStillMirror = Math.random() < 0.5;
      } else {
        // If the pet is busy (or this character has no frame 11), try again later.
        this.nextIdleStillAt = time + Phaser.Math.Between(18000, 35000);
      }
    }
    const idleStillActive = !!this.idleStillUntil && time < this.idleStillUntil && idleEligibleForStill && hasStillFrame;
    const lowSatietyFrame = atlasKey + '_9-2x';
    const incapacitatedFrame = lowSatietyFrame;
    const satietyVal = Number(GAME_ATTRIBUTES.satiety) || 0;
    const maxSatietyVal = Number(GAME_ATTRIBUTES.max_satiety) || 0;
    const isLowSatiety = maxSatietyVal > 0 ? (satietyVal / maxSatietyVal) < 0.2 : satietyVal < 20;
    const lowSatietyIdle = !healthIncapacitated && !moving && !clicked && !foodPose && !idleStillActive &&
      isLowSatiety && this.textures.exists(atlasKey) && this.textures.get(atlasKey).has(lowSatietyFrame);
    const thirstEnabled = isMeguThirstEnabled() && GAME_ATTRIBUTES.inDaycare !== true;

    const thirstVal = Number.isFinite(Number(GAME_ATTRIBUTES.thirst)) ? Number(GAME_ATTRIBUTES.thirst) : 100;
    const dehydratedIdle = thirstEnabled && !healthIncapacitated && !moving && !clicked && !foodPose && !idleStillActive &&
      thirstVal <= 0;
    const thirstyIdle = thirstEnabled && !healthIncapacitated && !dehydratedIdle && !moving && !clicked && !foodPose && !idleStillActive &&
      thirstVal < 30;
    const frameA = moving ? atlasKey + '_3-2x' : atlasKey + '_5-2x';
    const frameB = moving ? atlasKey + '_4-2x' : atlasKey + '_6-2x';
    // Walking frames toggle only when the character's position is updated.
    // Idle poses retain their independent, time-based standing animation.
    const walkFrame = this.walkFrameToggle ? frameA : frameB;
    const idleFrame = Math.floor(time / 500) % 2 ? frameA : frameB;
    const celebrationFrameCandidates = [atlasKey + '_10-2x', atlasKey + '_10'];
    const celebrationFrame = this.textures.exists(atlasKey)
      ? celebrationFrameCandidates.find(frame => this.textures.get(atlasKey).has(frame)) : null;
    const levelUpCelebrationActive = !!this.levelUpCelebrationUntil && time < this.levelUpCelebrationUntil && !!celebrationFrame;
    if (this.levelUpCelebrationUntil && time >= this.levelUpCelebrationUntil) this.levelUpCelebrationUntil = 0;
    let baseFrame = moving ? walkFrame : idleFrame;
    if (clicked && hasStillFrame) baseFrame = stillFrame;
    if (idleStillActive) baseFrame = stillFrame;
    if (lowSatietyIdle) baseFrame = lowSatietyFrame;
    if (petClickFrameActive) baseFrame = this.petClickFrame;
    if (foodPose) baseFrame = foodFrame;
    if (levelUpCelebrationActive) baseFrame = celebrationFrame;
    if (healthIncapacitated && this.textures.exists(atlasKey) && this.textures.get(atlasKey).has(incapacitatedFrame)) baseFrame = incapacitatedFrame;
    // Character name/ID label intentionally disabled on the home screen.
    const homeRendererSprite = this.meguRenderer && !this.meguRenderer.destroyed
      ? this.meguRenderer.sprite : null;
    if (homeRendererSprite && homeRendererSprite.active && this.textures.exists(atlasKey)) {
      // Keep the legacy alias synchronized with the renderer-owned sprite.
      this.characterSprite = homeRendererSprite;
      // The home scene decides gameplay state and position; MeguRenderer owns
      // frame selection, standing animation, blinking, and emotional pose locks.
      const characterFlipX = idleStillActive ? ((this.look > 0) !== this.idleStillMirror) : (this.look > 0);
      const characterDepth = ((this.daycareRoomActive || this.farmRoomActive) ? 50001 : 4) + (this.pet.y - 400) * 0.01;
      let requestedState = null;
      if (healthIncapacitated || lowSatietyIdle || dehydratedIdle) requestedState = MeguRenderer.STATES.VERY_SAD;
      else if (thirstyIdle) requestedState = MeguRenderer.STATES.WORRIED;
      else if (levelUpCelebrationActive || foodPose) requestedState = MeguRenderer.STATES.VERY_HAPPY;
      else if (petClickFrameActive) {
        const match = String(this.petClickFrame || '').match(/_(9|10|11|12|13)(?:-2x)?$/);
        requestedState = ({9:MeguRenderer.STATES.VERY_SAD,10:MeguRenderer.STATES.VERY_HAPPY,11:MeguRenderer.STATES.HAPPY,12:MeguRenderer.STATES.WORRIED,13:MeguRenderer.STATES.SAD})[Number(match && match[1])] || MeguRenderer.STATES.HAPPY;
      } else if (clicked && hasStillFrame || idleStillActive) requestedState = MeguRenderer.STATES.HAPPY;

      const emotional = requestedState && MeguRenderer.EMOTIONAL_STATES.has(requestedState);
      if (!emotional) {
        if (moving) this.meguRenderer.playAnimation('walking', { manual: true });
        else this.meguRenderer.playAnimation('standing', { frameDuration: 500 });
        this.meguRenderer.setPosition(px, this.pet.y);
      } else {
        // Set the lock at the current home position before applying the pose.
        if (!this.meguRenderer.isMovementLocked()) this.meguRenderer.setPosition(px, this.pet.y);
        this.meguRenderer.setState(requestedState);
      }
      this.meguRenderer.setFlipX(characterFlipX);
      this.meguRenderer.setRotation(healthIncapacitated ? Math.PI / 2 : 0);
      this.meguRenderer.setDepth(characterDepth);
      this.syncMeguMenuVisibility();
      this.meguRenderer.update(time, delta);
      this.updateAccessoryHomeOverlay();
      this.maybeShowThirstMessage?.(time);

    } else if (!this.editMode && !homeRendererSprite) {
      // Only draw the legacy fallback when no renderer exists. Do not hide a
      // live renderer's body merely because a reconstructed atlas key or
      // compatibility alias is temporarily unavailable; its shadow is a
      // separate display object and would otherwise remain on its own.
      drawBody(g, px, py, r, col);
      g.fillStyle(col).fillEllipse(px - r * 0.45, py + r * 0.85, r * 0.5, r * 0.25).fillEllipse(px + r * 0.45, py + r * 0.85, r * 0.5, r * 0.25);
    }
    const ex = r * 0.38, ey = py - r * 0.255;
    if (!(this.characterSprite && this.textures.exists(atlasKey))) {
    g.lineStyle(5 * k, 0x222222);
    if (mood > 0) {
      [-1, 1].forEach(s => { g.beginPath(); g.arc(px + s * ex, ey + 4 * k, 11 * k, Math.PI, Math.PI * 2); g.strokePath(); });
    } else {
      g.fillStyle(0xffffff); [-1, 1].forEach(s => g.fillCircle(px + s * ex, ey, 14 * k));
      g.fillStyle(0x222222); [-1, 1].forEach(s => g.fillCircle(px + s * ex + this.look * 3 * k, ey + 2 * k, 7 * k));
    }
    g.lineStyle(5 * k, 0x222222); g.beginPath();
    if (mood === 2) g.fillStyle(0x7a2a2a).fillEllipse(px, py + r * 0.3, r * 0.5, r * 0.4);
    else g.arc(px, py + r * 0.255, r * 0.3, 0.15, Math.PI - 0.15);
    g.strokePath();
    if (mood > 0) { g.fillStyle(0xff7a9c, 0.6); [-1, 1].forEach(s => g.fillCircle(px + s * r * 0.65, py + r * 0.255, 10 * k)); }
    }


  },
});

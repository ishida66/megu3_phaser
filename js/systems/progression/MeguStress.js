/* Dedicated Main-scene system. */
Object.assign(Main.prototype, {
stressActionLabel(action = GAME_ATTRIBUTES.stressAction) {
      const labels = { pet8:'Get petted 8 times', eat:'Eat', bath:'Take a bath', buyFurniture:'Buy new furniture', sumo:'Play sumo', jumpRope:'Jump rope', ballToss:'Play ball toss', jockey:'Race in jockey', surf:'Go surfing', inviteFriend:'Invite a friend', visitFriend:'Visit a friend house' };
      return labels[action] || '';
    },
ensureStressAssignment() {
      const now = Date.now();
      if ((Number(GAME_ATTRIBUTES.stressNextAt) || 0) > now) return;
      const actions = ['pet8','eat','bath','buyFurniture','sumo','jumpRope','ballToss','jockey','surf','inviteFriend','visitFriend'];
      const previous = String(GAME_ATTRIBUTES.stressAction || '');
      let next = Phaser.Utils.Array.GetRandom(actions);
      if (next === previous) next = Phaser.Utils.Array.GetRandom(actions.filter(action => action !== previous));
      GAME_ATTRIBUTES.stressAction = next;
      GAME_ATTRIBUTES.stress = this.stressActionLabel(next);
      GAME_ATTRIBUTES.stressPetCount = 0;
      GAME_ATTRIBUTES.stressNextAt = now + 3600000;
      this.refreshBaseStatsValues(); save();
    },
consumeStressAction(action) {
      if (String(GAME_ATTRIBUTES.stressAction || '') !== action) return 0;
      const maxFriendship = Math.max(0, Number(GAME_ATTRIBUTES.max_friendship) || this.getFriendshipRequirement(GAME_ATTRIBUTES.level));
      const bonus = Math.max(1, Math.round(maxFriendship * 0.30));
      GAME_ATTRIBUTES.stressAction = ''; GAME_ATTRIBUTES.stress = ''; GAME_ATTRIBUTES.stressPetCount = 0;
      this.refreshBaseStatsValues(); save(); return bonus;
    },
completeStressAction(action) {
      if (this.stressCelebrationActive) return false;
      const bonus = this.consumeStressAction(action); if (!bonus) return false;
      this.addFriendship(bonus, 'stress'); this.beginStressCelebration(bonus); return true;
    },
beginStressCelebration(reward, heartKey = null) {
      if (this.stressCelebrationActive) return;
      const gain = Math.max(0, Math.trunc(Number(reward) || 0));
      this.stressCelebrationActive = true; this.stressPreviousMovementStopped = !!this.movementStopped;
      this.movementStopped = true; this.wander = false; this.clickMoveActive = false;
      if (this.pet && this.target) { this.target.x = this.pet.x; this.target.y = this.pet.y; }
      if (this.pettingActive) this.endPetting();
      const activeDef = this.characterDefs && this.characterDefs[getCharacterIndex(this.characterDefs)];
      const atlasKey = activeDef ? meguTextureKey(activeDef.id, GAME_ATTRIBUTES.shiny === true) : 'ID1';
      const atlas = this.textures.exists(atlasKey) ? this.textures.get(atlasKey) : null;
      this.petClickFrame = atlas ? ([`${atlasKey}_10-2x`, `${atlasKey}_10`].find(frame => atlas.has(frame)) || null) : null;
      this.petClickUntil = this.time.now + 3000; this.joyUntil = this.time.now + 3000;
      this.popHeart(heartKey, gain);
      const idDigits = String(atlasKey).match(/\d+/); const meguId = idDigits ? String(Number(idDigits[0])) : '';
      const meguSize = this.meguSizesById && this.meguSizesById.get(meguId) || '1';
      const happySound = meguSize === '3' ? this.happySound3 : meguSize === '2' ? this.happySound2 : this.happySound1;
      (this.meguVoiceSounds || []).forEach(sound => { if (sound && sound.isPlaying) sound.stop(); });
      [this.happySound1, this.happySound2, this.happySound3].forEach(sound => { if (sound && sound.isPlaying) sound.stop(); });
      if (this.audioUnlocked && happySound) { happySound.setVolume(this.sfxVolume); happySound.play(); }
      this.stressPreviousInputEnabled = !this.input || this.input.enabled !== false;
      this.stressPreviousKeyboardEnabled = !this.input || !this.input.keyboard || this.input.keyboard.enabled !== false;
      if (this.input) this.input.enabled = false;
      if (this.input && this.input.keyboard) this.input.keyboard.enabled = false;
      if (this.stressCelebrationTimer) this.stressCelebrationTimer.remove(false);
      this.stressCelebrationTimer = this.time.delayedCall(3000, () => {
        this.stressCelebrationTimer = null; this.stressCelebrationActive = false;
        this.movementStopped = this.stressPreviousMovementStopped;
        if (this.input) this.input.enabled = this.stressPreviousInputEnabled;
        if (this.input && this.input.keyboard) this.input.keyboard.enabled = this.stressPreviousKeyboardEnabled;
        this.petClickUntil = 0; this.petClickFrame = null; this.joyUntil = 0;
        this.nextMoveStepAt = this.time.now + 500;
      });
      save();
    }
});

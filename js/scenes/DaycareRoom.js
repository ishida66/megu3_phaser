/* Daycare is a Main-scene room, like Gym and Charging Room. */
Object.assign(Main.prototype, {
  isPetInDaycare() { return GAME_ATTRIBUTES.inDaycare === true; },
  syncDaycareHomeNotice() {
    const show = this.isPetInDaycare() && !this.daycareRoomActive && !this.daycareRoomClosing;
    if (!show) { this.daycareHomeNotice?.destroy(); this.daycareHomeNotice = null; return; }
    this.meguRenderer?.setVisible(false);
    this.meguRenderer?.setShadowVisible(false);
    this.setHomeAccessoryVisibility(false);
    if (!this.daycareHomeNotice?.active) {
      this.daycareHomeNotice = this.createMeguMessageCard(`${GAME_ATTRIBUTES.petName || 'MEGU'} is in daycare`);
      const background = this.daycareHomeNotice.list[0];
      background.setInteractive({useHandCursor:true});
      background.on('pointerdown',(p,x,y,event)=>{event?.stopPropagation();this.openDaycareRoom();});
    }
  },
  getDaycareReward() {
    const config = this.cache.json.get('daycare-rewards');
    const started = Date.parse(GAME_ATTRIBUTES.daycareEnteredAt || '');
    if (!Number.isFinite(started) || Date.now() - started <= 8 * 60 * 60 * 1000) return null;
    const ids = [...new Set((Array.isArray(config?.furnitureIds) ? config.furnitureIds : [])
      .map(String).filter(id => /^\d+$/.test(id)))];
    if (!ids.length) return null;
    return ids[Phaser.Math.Between(0, ids.length - 1)];
  },
  toggleDaycareEnrollment() {
    if (!this.daycareRoomReady || this.daycareRoomClosing) return;
    const enrolled = this.isPetInDaycare();
    if (!enrolled && Number(GAME_ATTRIBUTES.gold || 0) < 100) { this.showMeguMessage('Not enough gold',false,0,true); return; }
    if (this.medicineConfirmationObjects) return;
    this.endPetting();
    this.openMedicineConfirmation(null, {
      message: enrolled ? `Take ${GAME_ATTRIBUTES.petName || 'MEGU'} out of daycare?` : `Put ${GAME_ATTRIBUTES.petName || 'MEGU'} in daycare?`,
      description: enrolled ? 'Leaving daycare is free.' : 'Cost: 100 gold.',
      onConfirm: () => this.applyDaycareEnrollment(enrolled)
    });
  },
  applyDaycareEnrollment(enrolled) {
    if (!this.daycareRoomReady || this.daycareRoomClosing || this.isPetInDaycare() !== enrolled) return;
    if (!enrolled && Number(GAME_ATTRIBUTES.gold || 0) < 100) { this.showMeguMessage('Not enough gold',false,0,true); return; }
    const rewardId = enrolled ? this.getDaycareReward() : null;
    this.reconcileBackgroundTime?.();
    if (!enrolled) GAME_ATTRIBUTES.gold = Number(GAME_ATTRIBUTES.gold || 0) - 100;
    GAME_ATTRIBUTES.inDaycare = !enrolled;
    if (this.audioUnlocked && this.cache.audio.exists('friend-join-sfx')) {
      this.sound.play('friend-join-sfx', { volume: this.sfxVolume });
    }
    const now = new Date().toISOString();
    GAME_ATTRIBUTES.daycareEnteredAt = enrolled ? null : now;
    GAME_ATTRIBUTES.lastAccessed = GAME_ATTRIBUTES.cleanLastUpdatedAt = GAME_ATTRIBUTES.hygieneLastUpdatedAt = now;
    this.daycareEnrollmentButton?.setText(enrolled ? 'Enter daycare' : 'Leave daycare');
    if (rewardId !== null) this.addFurnitureToInventory(rewardId, 1, 'game');
    this.updateGameAttributeDisplay();
    if (rewardId !== null) this.queueItemRewards([{ type: "furniture", id: rewardId }]);
    else persistGameAttributes();
  },
  openDaycareRoom() {
    if (this.daycareRoomActive || this.daycareRoomClosing || this.gymActive || this.gymClosing || this.chargingRoomActive || this.chargingRoomClosing) return;
    if (!this.prepareForExternalInteraction(true)) return;
    this.closeFooterMenu();
    this.endPetting();
    this.daycareRoomActive = true;
    this.syncDaycareHomeNotice();
    this.daycareRoomClosing = false;
    this.daycareRoomObjects = [];
    this.daycareRoomTimers = [];
    this.daycareRoomReady = false;
    if (this.pet && this.target) { this.target.x = this.pet.x; this.target.y = this.pet.y; }
    this.wander = false;
    this.clickMoveActive = false;
    if (this.room?.input) this.room.input.enabled = false;
    MeguRoomCommon.navigation(this, false, true);
    MeguRoomCommon.silence(this);
    const camera = this.cameras.main;
    const build = () => {
      if (!this.daycareRoomActive || this.daycareRoomClosing) return;
      const add = MeguRoomCommon.track(this.daycareRoomObjects);
      add(MeguRoomCommon.background(this, 'daycare-background', 0x263b43));
      const bg = this.daycareRoomObjects[0];
      this.daycareHomePosition = {x:this.pet.x,y:this.pet.y};
      this.pet.x = this.target.x = 320;
      this.pet.y = this.target.y = 580;
      this.nextMoveStepAt = 0;
      bg.on('pointerdown', pointer => {
        if (!this.daycareRoomReady || this.daycareRoomClosing || this.levelUpRewardState || this.stressCelebrationActive) return;
        if (this.medicineConfirmationObjects) return;
        if (this.isPetHit(pointer)) { this.beginPetting(pointer); return; }
        if (this.isPetInDaycare()) return;
        this.endPetting();
        const bounds = this.daycareRoomBounds();
        this.target.x = Phaser.Math.Clamp(pointer.x,bounds.left,bounds.right);
        this.target.y = Phaser.Math.Clamp(pointer.y,bounds.top,bounds.bottom);
        this.wander = false; this.clickMoveActive = true;
      });
      const atlas = (key,frame,x,y,w,h) => {
        if (!this.textures.exists(key) || !this.textures.get(key).has(frame)) { console.error('[Daycare] Missing atlas/frame',key,frame); return null; }
        return add(this.add.image(x,y,key,frame).setOrigin(0).setDisplaySize(w,h).setDepth(50000.2).setScrollFactor(0));
      };
      const teacher = atlas('daycare-teacher','sugiyama_1',10,190,177,237);
      const toy = atlas('daycare-toy','KG2008-2x',115,50,525,390);
      // Requested daycare display dimensions.
      if (toy) toy.setDepth(50000.1);
      const later = (delay,fn) => { const timer=this.time.delayedCall(delay,()=>{ this.daycareRoomTimers=this.daycareRoomTimers.filter(t=>t!==timer); fn(); }); this.daycareRoomTimers.push(timer); };
      const swapTeacherFrame = () => {
        if (!this.daycareRoomActive || this.daycareRoomClosing || !teacher?.active) return;
        teacher.setFrame(teacher.frame.name === 'sugiyama_1' ? 'sugiyama_2' : 'sugiyama_1');
        later(1000,swapTeacherFrame);
      };
      if (teacher) later(1000,swapTeacherFrame);
      if (toy) this.daycareRoomTimers.push(this.time.addEvent({delay:1000,loop:true,callback:()=>toy.setFrame(toy.frame.name==='KG2008-2x'?'KG2008_01-2x':'KG2008-2x')}));
      const close = add(this.textures.exists('elixir-confirm-close')
        ? this.add.image(600,39,'elixir-confirm-close').setDisplaySize(64,53)
        : this.add.text(600,39,'×',{fontSize:'42px',backgroundColor:'#ffffff',color:'#333333'}).setOrigin(0.5));
      close.setScrollFactor(0).setDepth(50040).setInteractive({useHandCursor:true}).on('pointerdown',(p,x,y,event)=>{event?.stopPropagation();this.closeDaycareRoom();});
      const enrollmentBackground = add(this.textures.exists('daycare-enrollment-button')
        ? this.add.image(320,40,'daycare-enrollment-button').setDisplaySize(208,80)
        : this.add.rectangle(320,40,196,68,0xffffff));
      enrollmentBackground.setDepth(50040).setScrollFactor(0).setInteractive({useHandCursor:true});
      this.daycareEnrollmentButton = add(this.add.text(320,40,this.isPetInDaycare() ? 'Leave daycare' : 'Enter daycare',{
        fontFamily:'Arial',fontSize:'22px',color:'#000000',align:'center'
      }).setOrigin(0.5).setDepth(50041).setScrollFactor(0));
      enrollmentBackground.on('pointerdown',(p,x,y,event)=>{event?.stopPropagation();this.toggleDaycareEnrollment();});
      const renderer = this.meguRenderer;
      if (renderer && !renderer.destroyed) {
        renderer.lockedPosition = null;
        renderer.setVisible(true); renderer.setShadowVisible(true);
        MeguRoomCommon.idle(renderer,320,580,false,50001+(580-400)*0.01);
        renderer.playAnimation('standing',{frameDuration:500});
      }
      // Legacy enrollments have no reliable start time; begin tracking on first visit.
      if (this.isPetInDaycare() && !Number.isFinite(Date.parse(GAME_ATTRIBUTES.daycareEnteredAt || ''))) {
        GAME_ATTRIBUTES.daycareEnteredAt = new Date().toISOString();
        persistGameAttributes();
      }
      this.daycareRoomReady = true;
      this.nextMeguVoiceAt = this.time.now + Phaser.Math.Between(5000,10000);
      camera.fadeIn(250,0,0,0);
    };
    const enter = () => MeguRoomCommon.fadeOut(camera,250,build);
    let pending = false;
    if (!this.textures.exists('daycare-enrollment-button')) {
      this.load.image('daycare-enrollment-button','assets/menus/buttons/btn_yes@2x.png'); pending = true;
    }
    if (!this.cache.json.exists('daycare-rewards')) {
      this.load.json('daycare-rewards', 'assets/json/daycare_rewards.json'); pending = true;
    }
    if (!this.textures.exists('daycare-background')) { this.load.image('daycare-background','assets/minigame/hoikuen@2x.png'); pending=true; }
    for (const [key,path] of [['daycare-teacher','assets/minigame/sugiyama_animated@2x'],['daycare-toy','assets/furniture/KG2008@2x']]) {
      if (!this.textures.exists(key)) { this.load.atlas(key,path+'.png',path+'.json'); pending=true; }
    }
    if (pending) { this.load.once('complete',enter); this.load.start(); } else enter();
  },
  daycareRoomBounds(sprite = this.meguRenderer?.sprite) {
    const half=Math.min(100,(sprite?.displayWidth || 80)/2);
    const height=sprite?.displayHeight || 80;
    const left=195+half, right=435-half;
    return {left,right,top:Math.min(625,425+height),bottom:625};
  },
  updateDaycareRoom(time,delta) {
    if (!this.daycareRoomReady || this.daycareRoomClosing) return;
    const renderer = this.meguRenderer;
    if (!renderer || renderer.destroyed) return;
    const bounds = this.daycareRoomBounds();
    for (const point of [this.pet,this.target]) {
      point.x = Phaser.Math.Clamp(point.x,bounds.left,bounds.right);
      point.y = Phaser.Math.Clamp(point.y,bounds.top,bounds.bottom);
    }
    if (!this.medicineConfirmationObjects) this.updateHomeAmbientVoice(time);
    this.updateHomePetMovement(time);
    this.updateHomePetFacing(time);
    this.renderHomeCharacter(time,delta);
  },
  closeDaycareRoom() {
    if (!this.daycareRoomActive || this.daycareRoomClosing || this.medicineConfirmationObjects) return;
    this.daycareRoomClosing = true;
    this.endPetting();
    MeguRoomCommon.silence(this);
    for (const timer of this.daycareRoomTimers) timer.remove(false);
    this.daycareRoomTimers = [];
    const camera = this.cameras.main;
    MeguRoomCommon.fadeOut(camera,250,()=>{
      MeguRoomCommon.destroy(this.daycareRoomObjects);
      this.daycareRoomObjects = [];
      this.daycareRoomReady = false;
      if (this.daycareHomePosition) {
        Object.assign(this.pet,this.daycareHomePosition);
        Object.assign(this.target,this.daycareHomePosition);
        this.daycareHomePosition = null;
      }
      this.wander = false; this.clickMoveActive = false;
      this.daycareRoomActive = false;
      this.daycareRoomClosing = false;
      if (this.room?.input) this.room.input.enabled = true;
      MeguRoomCommon.navigation(this,true,true);
      const renderer = this.meguRenderer;
      if (renderer && !renderer.destroyed && this.pet) {
        MeguRoomCommon.idle(renderer,this.pet.x,this.pet.y,Number(this.look)>0,4.15,4.14);

      }
      this.syncMeguMenuVisibility();
      this.syncDaycareHomeNotice();
      if (!this.isPetInDaycare()) this.updateAccessoryHomeOverlay();
      this.nextMeguVoiceAt = this.time ? this.time.now + Phaser.Math.Between(5000,10000) : null;
      camera.fadeIn(250,0,0,0);
    });
  }
});

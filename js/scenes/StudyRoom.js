/* Study Room is a Main-scene room, like Gym and Charging Room. */
Object.assign(Main.prototype, {
  openStudyRoom() {
    if (this.studyRoomActive || this.studyRoomClosing || this.gymActive || this.gymClosing || this.chargingRoomActive || this.chargingRoomClosing) return;
    if (!this.prepareForExternalInteraction()) return;
    this.closeFooterMenu();
    this.endPetting();
    this.studyRoomActive = true;
    this.studyRoomClosing = false;
    this.studyRoomObjects = [];
    this.studyRoomReady = false;
    if (this.pet && this.target) { this.target.x = this.pet.x; this.target.y = this.pet.y; }
    this.wander = false;
    this.clickMoveActive = false;
    if (this.room?.input) this.room.input.enabled = false;
    MeguRoomCommon.navigation(this, false, true);
    MeguRoomCommon.silence(this);
    const camera = this.cameras.main;
    const build = () => {
      if (!this.studyRoomActive || this.studyRoomClosing) return;
      const add = MeguRoomCommon.track(this.studyRoomObjects);
      add(MeguRoomCommon.background(this, 'study-room-background', 0x263b43));
      const hotspots = [
        ['tutorial',216,230,126,135], ['farmpedia',191,372,50,43],
        ['book',294,408,96,77], ['adventurepedia',410,104,58,64],
        ['achievements',408,179,62,67], ['megupedia',558,106,68,61],
        ['vending_machine_pedia',568,186,55,60], ['hints',465,10,96,76],
        ['foodpedia',140,163,110,58]
      ];
      this.studyRoomHotspots = {};
      for (const [id,x,y,w,h] of hotspots) {
        const zone = add(this.add.zone(x+w/2,y+h/2,w,h).setScrollFactor(0).setDepth(50020).setName('study-'+id).setInteractive({useHandCursor:true}));
        zone.on('pointerdown',(pointer,lx,ly,event)=>{
          event?.stopPropagation();
          if (this.studyRoomClosing) return;
          if (id === 'book') this.openNameChangeUi();
          else if (id === 'megupedia') this.openMegupedia();
          else this.events.emit('study-item',id);
        });
        this.studyRoomHotspots[id] = zone;
      }
      const close = add(this.textures.exists('elixir-confirm-close')
        ? this.add.image(600,39,'elixir-confirm-close').setDisplaySize(64,53)
        : this.add.text(600,39,'×',{fontSize:'42px',backgroundColor:'#ffffff',color:'#333333'}).setOrigin(0.5));
      close.setScrollFactor(0).setDepth(50040).setInteractive({useHandCursor:true}).on('pointerdown',(p,x,y,event)=>{event?.stopPropagation();this.closeStudyRoom();});
      const renderer = this.meguRenderer;
      if (renderer && !renderer.destroyed) {
        renderer.lockedPosition = null;
        MeguRoomCommon.idle(renderer,460,477,false,50001,50000.5);
        renderer.playAnimation('standing',{frameDuration:500});
      }
      this.studyRoomReady = true;
      camera.fadeIn(250,0,0,0);
    };
    const enter = () => MeguRoomCommon.fadeOut(camera,250,build);
    if (!this.textures.exists('study-room-background')) {
      this.load.image('study-room-background','assets/study_room/study_room@2x.png');
      this.load.once('complete',enter);
      this.load.start();
    } else enter();
  },
  updateStudyRoom(time,delta) {
    if (!this.studyRoomReady || this.studyRoomClosing) return;
    const renderer = this.meguRenderer;
    if (!renderer || renderer.destroyed) return;
    renderer.setPosition(460,477);
    renderer.setFlipX(false);
    renderer.setRotation(0);
    renderer.setDepth(50001,50000.5);
    renderer.playAnimation('standing',{frameDuration:500});
    renderer.update(time,delta);
    this.syncAccessoryForSprite?.(this,renderer.sprite,'accessoryHomeSprite',50001.03);
  },
  closeStudyRoom() {
    if (!this.studyRoomActive || this.studyRoomClosing) return;
    this.closeMegupedia();
    this.studyRoomClosing = true;
    const camera = this.cameras.main;
    MeguRoomCommon.fadeOut(camera,250,()=>{
      MeguRoomCommon.destroy(this.studyRoomObjects);
      this.studyRoomObjects = [];
      this.studyRoomHotspots = {};
      this.studyRoomReady = false;
      this.studyRoomActive = false;
      this.studyRoomClosing = false;
      if (this.room?.input) this.room.input.enabled = true;
      MeguRoomCommon.navigation(this,true,true);
      const renderer = this.meguRenderer;
      if (renderer && !renderer.destroyed && this.pet) {
        MeguRoomCommon.idle(renderer,this.pet.x,this.pet.y,Number(this.look)>0,4.15,4.14);
        this.syncAccessoryForSprite?.(this,renderer.sprite,'accessoryHomeSprite',4.18);
      }
      this.syncMeguMenuVisibility();
      this.nextMeguVoiceAt = this.time ? this.time.now + Phaser.Math.Between(5000,10000) : null;
      camera.fadeIn(250,0,0,0);
    });
  }
});

/* Megupedia: a read-only collection overlay owned by the Study Room. */


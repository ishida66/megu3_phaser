/* Persistent Ryokan state is independent of the home layout. */
// Separate code-side volume multiplier for SE_onsen.wav (0.0 to 1.0).
// Final volume = main.sfxVolume * ONSEN_AMBIENT_VOLUME.
const ONSEN_AMBIENT_VOLUME = 0.8;
const MeguRyokan = {
  state() {
    const a=GAME_ATTRIBUTES;
    if (!a.ryokan || typeof a.ryokan !== 'object') a.ryokan={};
    const r=a.ryokan;
    for(const key of ['lobby','room']) if(!Array.isArray(r[key])) r[key]=[];
    if(!Array.isArray(r.purchasedRooms))r.purchasedRooms=[];
    return r;
  },
  unlockPrice(main) {return Math.max(1,Math.floor(Number(main?.cache?.json?.get('ryokan-rooms')?.unlock_price)||1000000));},
  owned() {return GAME_ATTRIBUTES.ryokan?.owned===true;},
  rooms(main) {
    const raw=main?.cache?.json?.get('ryokan-rooms')?.rooms;
    const fallback=[{id:0,name:'Lobby',background_id:125,price:0,unlocked:1},{id:1,name:'Japanese guest room',background_id:152,price:0,unlocked:1}];
    const seen=new Set();
    return (Array.isArray(raw)?raw:fallback).filter(o=>o&&Number.isSafeInteger(o.id)&&o.id>=0&&Number.isSafeInteger(o.background_id)&&o.background_id>=0&&!seen.has(o.id)&&seen.add(o.id)).map(o=>({...o,key:o.id===0?'lobby':o.id===1?'room':`extension_${o.id}`,price:Math.max(0,Math.floor(Number(o.price)||0))})).sort((a,b)=>a.id-b.id);
  },
  unlocked(main) {const r=this.state();if(!this.owned())return [];return this.rooms(main).filter(o=>Number(o.unlocked)===1||r.purchasedRooms.includes(o.id));},
  layout(key) {const r=this.state();if(!Array.isArray(r[key]))r[key]=[];return r[key];},
  allLayouts() {const r=this.state();return Object.keys(r).filter(k=>k==='lobby'||k==='room'||/^extension_\d+$/.test(k)).map(k=>this.layout(k));},
  honor(main,room) {
    const counts=new Map();
    return this.layout(room).reduce((sum,o)=>{
      const id=String(o.furnitureId), n=counts.get(id)||0; counts.set(id,n+1);
      return sum+Math.max(0,Number(main.furnitureRecordsById?.get(id)?.price)||0)*Math.pow(.5,n)/1000;
    },0);
  },
  revenue(main) {const rooms=this.unlocked(main);const base=rooms.filter(o=>o.id<2).reduce((n,o)=>n+this.honor(main,o.key),0);return Math.min(10000,Math.floor(base/2))+rooms.filter(o=>o.id>=2).reduce((n,o)=>n+Math.min(10000,Math.floor(this.honor(main,o.key)/2)),0);},
  day(){const d=new Date();return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);},
  collect(main){if(!this.owned())return;const r=this.state(),today=this.day();if(!Number.isInteger(r.revenueDay)){r.revenueDay=today;return;}if(today<=r.revenueDay)return;const gold=(today-r.revenueDay)*this.revenue(main);r.revenueDay=today;if(gold)main.changeGold?.(gold);persistGameAttributes();},
  enrolled(){return GAME_ATTRIBUTES.ryokan?.enteredAt>0;}
};
// Fade only the playfield, leaving the shared bottom HUD visible.
const MeguRyokanFade = {
  duration: 350,
  overlay(scene, alpha) {
    return scene.add.rectangle(320,320,640,640,0x000000).setAlpha(alpha).setDepth(1000000);
  },
  out(scene, done) {
    const overlay=this.overlay(scene,0);
    scene.tweens.add({targets:overlay,alpha:1,duration:this.duration,ease:'Sine.easeInOut',onComplete:()=>done(overlay)});
  },
  in(scene, done, overlay=null) {
    overlay=overlay||this.overlay(scene,1);
    scene.tweens.add({targets:overlay,alpha:0,duration:this.duration,ease:'Sine.easeInOut',onComplete:()=>{overlay.destroy();done();}});
  }
};
Object.assign(Main.prototype,{
  openRyokan(screen='lobby',visitor=null){
    if((visitor&&MeguRyokan.enrolled())||this.ryokanActive||this.visitingHouse||this.friendHouseTransition||this.levelUpRewardState||this.evolutionTransition?.active||GAME_ATTRIBUTES.inDaycare||!this.prepareForExternalInteraction(true))return;
    if(!visitor&&!MeguRyokan.owned()){
      // Existing guests must be able to retrieve their pet without paying.
      if(MeguRyokan.enrolled()) {screen='onsen';}
      else {
        if(this.medicineConfirmationObjects)return;
        const price=MeguRyokan.unlockPrice(this);
        this.closeFooterMenu();
        this.openMedicineConfirmation(null,{message:`Unlock Ryokan for ${price.toLocaleString()} G?`,description:'Includes the lobby, Japanese guest room and Onsen.',onConfirm:()=>{
          if(MeguRyokan.owned()||this.ryokanActive||GAME_ATTRIBUTES.inDaycare||MeguRyokan.enrolled())return;
          if(Number(GAME_ATTRIBUTES.gold||0)<price){this.showMeguMessage('Not enough gold.',false,0,true);return;}
          this.changeGold(-price);const r=MeguRyokan.state();r.owned=true;r.revenueDay=MeguRyokan.day();persistGameAttributes();this.openRyokan('lobby');
        }});return;
      }
    }
    this.closeFooterMenu();this.endPetting();this.ryokanActive=true;this.ryokanNotice?.destroy();this.ryokanNotice=null;
    this.ryokanPreviousInput=this.input.enabled;this.input.enabled=false;
    MeguRyokanFade.out(this, overlay=>{
      this.ryokanFadeOverlay=overlay;
      this.scene.pause('default');this.scene.launch('RyokanScene',{screen,visitor});this.scene.bringToTop('RyokanScene');
    });
  },
  beginRyokanFurnitureSession(scene, mode) {
    if (this.ryokanFurnitureSession || !MeguRyokan.unlocked(this).some(o=>o.key===scene.page)) return;
    const layout = MeguRyokan.layout(scene.page);
    layout.forEach(o => { if (!o.kind) o.kind = 'furniture'; });
    const visibility = this.children.list.map(o => ({o, visible:o.visible, input:o.input?.enabled}));
    this.ryokanFurnitureSession = {scene,layout,visibility,context:MeguFurnitureRenderer.createContext(layout)};
    const sharedHud = new Set(this.getSharedBottomHudObjects());
    for (const {o} of visibility) { o.setVisible?.(sharedHud.has(o)); if(o.input) o.input.enabled=false; }
    this.ryokanFurnitureSession.background=this.textures.exists('ryokan-'+scene.page)?this.add.image(0,0,'ryokan-'+scene.page).setOrigin(0).setDisplaySize(640,640).setDepth(-1):this.add.rectangle(320,320,640,640,0xbcbcbc).setDepth(-1);
    // The existing editor controls are the only pre-existing interactive objects enabled here.
    for (const o of [...this.editUI,this.editExitButton,this.deleteDropZoneBg,this.deleteDropZoneText]) if(o?.input) o.input.enabled=true;
    scene.scene.sleep();this.scene.resume('default');this.input.enabled=true;
    if(mode==='add') this.toggleFurn(true); else if(mode==='jukebox') this.startJukeboxPlacement(); else this.setEdit(true);
  },
  finishRyokanFurnitureSession() {
    const session=this.ryokanFurnitureSession;if(!session)return;
    MeguFurnitureRenderer.destroy(session.context);
    session.background.destroy();
    for(const {o,visible,input} of session.visibility) if(o.active){o.setVisible?.(visible);if(o.input)o.input.enabled=input;}
    this.ryokanFurnitureSession=null;this.input.enabled=false;
    persistGameAttributes();this.scene.pause('default');session.scene.scene.wake();session.scene.draw();
  },
  syncRyokanNotice(){
    if(!MeguRyokan.enrolled()){this.ryokanNotice?.destroy();this.ryokanNotice=null;return false;}
    this.meguRenderer?.setVisible(false);this.meguRenderer?.setShadowVisible(false);this.setHomeAccessoryVisibility(false);
    const name=GAME_ATTRIBUTES.petName||'MEGU', message=Number(GAME_ATTRIBUTES.health)<=0?`${name} HAS PASSED OUT`:`${name} is at onsen`;
    if(!this.ryokanNotice?.active||this.ryokanNoticeText!==message){this.ryokanNotice?.destroy();this.ryokanNotice=this.createMeguMessageCard(message);this.ryokanNoticeText=message;this.ryokanNotice.list[0].setInteractive({useHandCursor:true}).on('pointerdown',(p,x,y,e)=>{e?.stopPropagation();this.openRyokan('onsen');});}
    return true;
  }
});
class RyokanScene extends Phaser.Scene {
  constructor(){super('RyokanScene');}
  init(data){this.main=this.scene.get('default');this.visitor=data.visitor||null;this.book=null;this.page=['onsen',...this.roomList().map(o=>o.key)].includes(data.screen)?data.screen:'lobby';this.selected=null;this.offset=0;this.objects=[];this.renderer=null;this.generation=0;this.transitioning=false;this.waterOpacity=.8;this.submersionDepth=60;this.waterlineLayers=[];this.onsenGuest=null;this.onsenGuestEncounter=null;}
  roomList(){return this.visitor?MeguRyokan.rooms(this.main).filter(o=>Number(o.unlocked)===1||this.visitor.purchasedRooms.includes(o.id)):MeguRyokan.unlocked(this.main);}
  roomLayout(){return this.visitor?(this.visitor.layouts[this.page]||[]):MeguRyokan.layout(this.page);}
  preload(){
    if(!this.textures.exists('menu-hotel-room'))this.load.image('menu-hotel-room','assets/menus/menu_hotel_room@2x.png');
    for(const o of MeguRyokan.rooms(this.main)){
      if(!(o.background_id>0))continue;
      const key='ryokan-'+o.key;if(!this.textures.exists(key))
        this.load.image(key,`assets/background/ID${o.background_id}@2x.png`);
    }
    if(!this.textures.exists('daycare-enrollment-button'))
      this.load.image('daycare-enrollment-button','assets/menus/buttons/btn_yes@2x.png');
    for(const [key,path] of Object.entries(
      {
        onsen:'assets/ryokan/rotenburo_temporary@2x.png',
        water:'assets/ryokan/rotenburo_water@2x.png',
        close:'assets/menus/buttons/btn_close@2x.png',
        arrow:'assets/menus/buttons/btn_arrow_up.png'
      }
    )
  )
  if(!this.textures.exists('ryokan-'+key))
    this.load.image('ryokan-'+key,path);
  if(!this.cache.audio.exists('onsen-ambient-sfx'))
    this.load.audio('onsen-ambient-sfx','assets/sound/sfx/SE_onsen.wav');
  }
  create(){
    this.cameras.main.setViewport(0,0,640,950).setBounds(0,0,640,950).setBackgroundColor('rgba(0,0,0,0)');
    this.events.once('shutdown',()=>{this.stopOnsenAmbient();this.closeRoomMusicMenu();this.closeExtensionMenu();MeguFurnitureRenderer.destroy(this.furnitureContext);this.furnitureContext=null;this.closeMedicineConfirmation();this.clearWaterline();this.onsenGuest?.destroy();this.onsenGuest=null;this.renderer?.destroy();this.renderer=null;});
    this.beginOnsenEncounter();
    this.draw();
    this.main.ryokanFadeOverlay?.destroy();this.main.ryokanFadeOverlay=null;
    this.transitioning=true;this.input.enabled=false;
    MeguRyokanFade.in(this,()=>{this.transitioning=false;this.input.enabled=true;});
  }
  changePage(page){
    if(this.book||this.transitioning||this.roomMusicMenu||this.medicineConfirmationObjects||page===this.page)return;
    this.transitioning=true;this.input.enabled=false;
    MeguRyokanFade.out(this,overlay=>{
      this.page=page;this.beginOnsenEncounter();this.offset=0;this.draw();
      MeguRyokanFade.in(this,()=>{this.transitioning=false;this.input.enabled=true;},overlay);
    });
  }
  track(o){this.objects.push(o);return o;}
  text(x,y,label,size=20){return this.track(this.add.text(x,y,label,{fontFamily:'Arial',fontSize:`${size}px`,color:'#292722',align:'center'}).setOrigin(.5).setDepth(100));}
  button(x,y,w,label,fn){const b=this.track(this.add.rectangle(x,y,w,42,0xe4d8b6).setStrokeStyle(2,0x66594b).setDepth(99).setInteractive({useHandCursor:true}));this.text(x,y,label,18);b.on('pointerdown',fn);return b;}
  iconButton(x,y,key,w,h,angle,fn){return this.track(this.add.image(x,y,key).setDisplaySize(w,h).setAngle(angle).setDepth(100).setInteractive({useHandCursor:true}).on('pointerdown',(p,x,y,e)=>{e?.stopPropagation();if(!this.medicineConfirmationObjects)fn();}));}
  draw(){this.closeRoomMusicMenu();this.closeExtensionMenu();MeguFurnitureRenderer.destroy(this.furnitureContext);this.furnitureContext=null;this.generation++;this.clearWaterline();this.onsenGuest?.destroy();this.onsenGuest=null;this.renderer?.destroy();this.renderer=null;this.objects.forEach(o=>o.destroy());this.objects=[];this.selected=null;this.addBackground();
    const rooms=this.roomList(), pages=['onsen',...rooms.map(o=>o.key)], index=pages.indexOf(this.page);
    this.iconButton(600,39,'ryokan-close',64,53,0,()=>this.exit());
    if(this.page!=='onsen'){
      this.text(320,30,rooms.find(o=>o.key===this.page)?.name||'Ryokan',20);
      if(!this.visitor){
      this.button(215,130,160,'Extensions',()=>this.openExtensionMenu());
      this.button(425,130,180,'Place jukebox',()=>this.placeRoomJukebox());
      }
    }
    if(this.visitor)this.text(320,65,`${this.visitor.username}'s Ryokan`,18);
    if(this.page==='lobby')this.button(320,185,180,'Visitor book',()=>this.openVisitorBook());
    if(index>0)this.iconButton(38,320,'ryokan-arrow',48,48,-90,()=>this.changePage(pages[index-1]));
    if(index>=0&&index<pages.length-1)this.iconButton(602,320,'ryokan-arrow',48,48,90,()=>this.changePage(pages[index+1]));
    if(this.page==='onsen')this.drawOnsen();else {this.drawFurniture();this.drawRoamingPet();}
    this.syncRoomMusic();
  }
  openExtensionMenu(){
    if(this.transitioning||this.medicineConfirmationObjects)return;
    this.closeExtensionMenu();
    const unlocked=new Set(MeguRyokan.unlocked(this.main).map(o=>o.id));
    const rooms=MeguRyokan.rooms(this.main).filter(o=>!unlocked.has(o.id));
    const scope=Main.prototype.createUiResourceScope.call(this);
    const menu=this.extensionMenu={scope,inputs:this.objects.filter(o=>o.input?.enabled),scroll:0,selected:-1};
    for(const o of menu.inputs)o.input.enabled=false;
    const add=o=>scope.add(o);
    const label=(x,y,t,size=20,color='#3d3024')=>add(this.add.text(x,y,t,textStyle(size,color)).setOrigin(0).setDepth(204));
    add(this.add.rectangle(320,475,640,950,0x000000,.55).setDepth(199).setInteractive());
    add(this.add.image(0,0,'menu-hotel-room').setOrigin(0).setDisplaySize(W,H).setDepth(200).setInteractive());
    const rows=[];
    const update=()=>{
      rows.forEach((row,i)=>{
        const index=menu.scroll+i, room=rooms[index];
        for(const o of [row.hit,row.name,row.detail,row.price,row.gold])o.setVisible(!!room);
        row.hit.input.enabled=!!room;
        row.preview.setVisible(false);
        if(!room)return;
        row.hit.setFillStyle(0xffd34f,index===menu.selected ? .16 : .001).setStrokeStyle(index===menu.selected?3:1,0xffd34f,index===menu.selected ? .98 : 0);
        this.fitTextToBounds(row.name,room.name,{width:420,height:32,baseSize:24,enBaseSize:24,enMaxLines:1,jaMaxLines:1});
        this.fitTextToBounds(row.detail,String(room.description||''),{width:420,height:48,baseSize:16,enBaseSize:16,enMaxLines:2,jaMaxLines:2});
        row.price.setText(room.price.toLocaleString());
        const key='ryokan-'+room.key;
        if(this.textures.exists(key))row.preview.setTexture(key).setDisplaySize(118,118).setVisible(true);
      });
      menu.scrollbar?.update();
      menu.ok?.setAlpha(rooms[menu.selected] ? .24 : .001);
    };
    MeguScrollableMenu.rows.forEach((layout,i)=>{
      const {thumb,desc}=layout;
      const hit=add(this.add.rectangle(321,desc.y+59,578,118,0xffd34f,.001).setDepth(202).setInteractive({useHandCursor:true}));
      const preview=add(this.add.image(thumb.x+61,thumb.y+61,'__DEFAULT').setDisplaySize(118,118).setDepth(203));
      const name=label(desc.x,desc.y,'',24),detail=label(desc.x,desc.y+34,'',16);
      const price=label(desc.x+22,desc.y+88,'',16,'#f28b22');
      const gold=add(this.add.image(desc.x+9,desc.y+96,'gold-icon').setDisplaySize(18,18).setDepth(204));
      rows.push({hit,preview,name,detail,price,gold});
      MeguScrollableMenu.bindRow(this,scope,hit,{getIndex:()=>menu.scroll+i,getCount:()=>rooms.length,getScroll:()=>menu.scroll,setScroll:v=>{menu.scroll=v;update();},onSelect:v=>{menu.selected=v;update();}});
    });
    menu.scrollbar=MeguScrollableMenu.createScrollbar(this,{scope,getCount:()=>rooms.length,getIndex:()=>menu.scroll,setIndex:v=>{menu.scroll=v;update();},depth:205});
    const button=(x,y,w,h,fn)=>add(this.add.rectangle(x+w/2,y+h/2,w,h,0xffd34f,.001).setDepth(210).setInteractive({useHandCursor:true})).on('pointerdown',(p,x,y,e)=>{e?.stopPropagation();if(!this.medicineConfirmationObjects)fn();});
    menu.ok=button(549,633,59,49,()=>{const room=rooms[menu.selected];if(room)this.confirmExtension(room);});
    button(478,633,65,49,()=>this.closeExtensionMenu());
    if(!rooms.length)label(168,190,'All rooms unlocked',24);
    if(typeof meguHasRole==='function'&&meguHasRole('tester')){
      for(const [x,t,reset] of [[175,'Unlock all rooms',false],[465,'Reset purchases',true]]){
        add(this.add.rectangle(x,580,240,42,0xe4d8b6).setDepth(209).setInteractive({useHandCursor:true})).on('pointerdown',()=>this.debugExtensions(reset));
        label(x,580,t,17).setOrigin(.5).setDepth(210);
      }
    }
    update();
  }
  destroyUiObjects(...args){return Main.prototype.destroyUiObjects.apply(this,args);}
  closeExtensionMenu(){const m=this.extensionMenu;if(!m)return;this.extensionMenu=null;m.scope.destroy();for(const o of m.inputs)if(o.active&&o.input)o.input.enabled=true;}
  confirmExtension(room){
    this.closeExtensionMenu();
    Main.prototype.openMedicineConfirmation.call(this,null,{message:`Unlock ${room.name} for ${room.price.toLocaleString()} G?`,description:'',onConfirm:()=>{
      const r=MeguRyokan.state();if(MeguRyokan.unlocked(this.main).some(o=>o.id===room.id))return;
      if(Number(GAME_ATTRIBUTES.gold||0)<room.price){const notice=this.track(Main.prototype.createMeguMessageCard.call(this,'Not enough gold.',true));this.time.delayedCall(3000,()=>{if(notice.active)notice.destroy();});return;}
      MeguRyokan.collect(this.main);this.main.changeGold(-room.price);r.purchasedRooms.push(room.id);MeguRyokan.layout(room.key);persistGameAttributes();this.draw();
    }});
  }
  debugExtensions(reset){
    if(typeof meguHasRole!=='function'||!meguHasRole('tester'))return;
    this.closeExtensionMenu();
    const apply=()=>{if(!meguHasRole('tester'))return;const r=MeguRyokan.state();MeguRyokan.collect(this.main);
      if(reset){for(const o of MeguRyokan.rooms(this.main).filter(o=>Number(o.unlocked)!==1)){const layout=MeguRyokan.layout(o.key);for(const item of layout){if(item.kind!=='food'&&item.furnitureId!=null&&String(item.furnitureId)!=='99998')this.main.addFurnitureToInventory(item.furnitureId,1,item.source||'game');}layout.length=0;}r.purchasedRooms=[];if(!MeguRyokan.unlocked(this.main).some(o=>o.key===this.page))this.page='lobby';}
      else r.purchasedRooms=MeguRyokan.rooms(this.main).filter(o=>Number(o.unlocked)!==1).map(o=>o.id);
      persistGameAttributes();this.draw();};
    if(reset)Main.prototype.openMedicineConfirmation.call(this,null,{message:'Reset all extension purchases? Furniture will be returned. Gold will not be refunded.',description:'',onConfirm:apply});else apply();
  }
  addBackground(){this.track(this.add.rectangle(320,320,640,640,0xbcbcbc));const key='ryokan-'+this.page;if(this.textures.exists(key))this.track(this.add.image(0,0,key).setOrigin(0).setDisplaySize(640,640).setDepth(1));}
  drawOnsen(){if(this.visitor){this.status=null;this.text(320,30,'Onsen — visiting',20);if(this.textures.exists('ryokan-water'))this.track(this.add.image(0,0,'ryokan-water').setOrigin(0).setDisplaySize(640,640).setDepth(4).setAlpha(this.waterOpacity));return;}const r=MeguRyokan.state();this.iconButton(320,40,'daycare-enrollment-button',208,80,0,()=>this.confirmEnrollment());
    this.track(this.add.text(320,40,MeguRyokan.enrolled()?'Leave onsen':'Enter onsen',{fontFamily:'Arial',fontSize:'22px',color:'#000000'}).setOrigin(.5).setDepth(101));
    if(MeguRyokan.enrolled()){
      const source=this.main.meguRenderer;try{this.renderer=new MeguRenderer(this,{atlasKey:source.atlasKey,framePrefix:source.framePrefix,x:320,y:722*640/950,shadow:false,depth:3});this.renderer.playAnimation('sleeping');}catch(e){console.error('[Ryokan] renderer',e);}
    }
    this.waterOverlay=null;
    if(this.textures.exists('ryokan-water'))this.waterOverlay=this.track(this.add.image(0,0,'ryokan-water').setOrigin(0).setDisplaySize(640,640).setDepth(4).setAlpha(this.waterOpacity));
    else console.warn('[Ryokan] Missing water overlay: assets/ryokan/rotenburo_water@2x.png');
    if(this.waterOverlay&&this.renderer)this.createWaterline();
    this.status=this.text(320,108,'',18);this.updateOnsen();
    // Guest encounters are independent of player enrollment.
    this.drawOnsenGuest();
  }
  beginOnsenEncounter(){
    // One fresh roll per screen entry, never on an enrollment redraw.
    this.onsenGuestEncounter=null;
    if(this.visitor||this.page!=='onsen')return;
    const encounter={profile:Promise.resolve(null),announced:false};
    this.onsenGuestEncounter=encounter;
    if(Math.random()<.25)encounter.profile=Promise.resolve().then(()=>fetchMeguPublicProfiles()).then(profiles=>profiles?.length?Phaser.Utils.Array.GetRandom(profiles):null).catch(error=>{console.warn('[Ryokan] Onsen guest unavailable:',error);return null;});
  }
  async drawOnsenGuest(){
    const generation=this.generation, encounter=this.onsenGuestEncounter;
    const current=()=>this.sys.isActive()&&this.page==='onsen'&&this.onsenGuestEncounter===encounter&&this.generation===generation;
    try {
      if(!encounter)return;
      const profile=await encounter.profile;if(!profile||!current())return;
      const paths=meguAssetPaths(profile.petId,profile.shiny===true);
      if(!this.textures.exists(paths.key)){
        await new Promise(resolve=>{
          this.load.once('complete',resolve);
          this.load.atlas(paths.key,paths.image,paths.json);
          if(!this.load.isLoading())this.load.start();
        });
      }
      if(!current()||!this.textures.exists(paths.key))return;
      const atlas=this.textures.get(paths.key);
      const frames=[5,6,8].map(n=>[`${paths.key}_${n}-2x`,`${paths.key}_${n}`].find(k=>atlas.has(k)));
      if(frames.some(f=>!f))return;
      // Reserve the central player slot even when the player is not enrolled.
      const maxWidth=(r)=>Math.max(r.sprite.displayWidth,...Object.values(r.frames).filter(Boolean).map(f=>r.sprite.texture.get(f).realWidth*Math.abs(r.sprite.scaleX)));
      const playerWidth=this.renderer?maxWidth(this.renderer):this.main.meguRenderer?maxWidth(this.main.meguRenderer):160;
      const guestWidth=Math.max(...frames.map(f=>atlas.get(f).realWidth));
      const inner=320-playerWidth/2-12,outer=65;
      // Keep native sprite scale; move toward the outer edge if needed.
      const x=Math.max(guestWidth/2,Math.min((outer+inner)/2,inner-guestWidth/2)), left=Math.random()<.5;
      const guest=new MeguRenderer(this,{atlasKey:paths.key,framePrefix:paths.key,x:left?x+20:640-x-20,y:722*640/950+40,shadow:false,depth:3,autoUpdate:false});
      this.onsenGuest=guest;guest.setFlipX(left);guest.playAnimation('sleeping');
      if(this.waterOverlay)this.createWaterline(guest);
      if(encounter.announced)return;
      encounter.announced=true;
      const message=this.track(Main.prototype.createMeguMessageCard.call(this,
        `${profile.username}'s ${profile.petName} is enjoying the hot spring!`,true));
      this.time.delayedCall(5000,()=>{if(current()&&message.active)message.setVisible(false);});
    }catch(error){console.warn('[Ryokan] Onsen guest unavailable:',error);}
  }
  // Local to the onsen: split the renderer's existing body and eye layers
  // into complementary world-space masks, without changing animation ownership.
  createWaterline(r=this.renderer){
    if(!r?.layer)return;
    const lower=this.add.graphics().setVisible(false), upper=this.add.graphics().setVisible(false);
    const lowerMask=lower.createGeometryMask(), upperMask=upper.createGeometryMask();
    const top=this.add.container(0,0).setDepth(5);
    const pairs=[r.sprite,r.overlay,r.blink].filter(Boolean).map(source=>{
      const copy=this.add.sprite(source.x,source.y,source.texture.key,source.frame.name);
      top.add(copy);return {source,copy};
    });
    r.layer.setMask(lowerMask);top.setMask(upperMask);
    this.waterlineLayers.push({lower,upper,lowerMask,upperMask,top,pairs,layer:r.layer,line:null,renderer:r});
    this.syncWaterline();
  }
  syncWaterline(){
    for(const w of this.waterlineLayers){
    const r=w.renderer;
    if(!r?.sprite)continue;
    const line=Phaser.Math.Clamp(r.sprite.y-this.submersionDepth,0,640);
    if(w.line!==line){
      w.line=line;
      w.lower.clear().fillStyle(0xffffff).fillRect(0,line,640,640-line);
      w.upper.clear().fillStyle(0xffffff).fillRect(0,0,640,line);
    }
    for(const {source,copy} of w.pairs){
      if(copy.texture!==source.texture||copy.frame!==source.frame)copy.setTexture(source.texture.key,source.frame.name);
      copy.setPosition(source.x,source.y).setOrigin(source.originX,source.originY)
        .setScale(source.scaleX,source.scaleY).setRotation(source.rotation)
        .setFlip(source.flipX,source.flipY).setAlpha(source.alpha).setVisible(source.visible);
    }
    w.top.setVisible(r.layer.visible).setAlpha(r.layer.alpha);
    }
  }
  clearWaterline(){
    for(const w of this.waterlineLayers){
    if(w.layer.active)w.layer.clearMask();
    if(w.top.active){w.top.clearMask();w.top.destroy(true);}
    w.lowerMask.destroy();w.upperMask.destroy();w.lower.destroy();w.upper.destroy();
    }
    this.waterlineLayers=[];
  }
  drawWaterOpacitySlider(){
    const x=180,w=280;
    this.track(this.add.rectangle(320,574,340,120,0xffffff,.85).setDepth(100));
    const slider=(y,max,get,set,caption)=>{
      const label=this.text(320,y-22,caption(get()),16).setDepth(101);
      this.track(this.add.rectangle(320,y,w,6,0x777777).setDepth(101));
      const knob=this.track(this.add.circle(x+w*get()/max,y,10,0xffffff).setStrokeStyle(2,0x444444).setDepth(102));
      const hit=this.track(this.add.rectangle(320,y,w+20,30,0xffffff,0).setDepth(103).setInteractive({useHandCursor:true,draggable:true}));
      const change=pointer=>{
        if(this.transitioning||this.medicineConfirmationObjects)return;
        const value=Phaser.Math.Clamp(Math.round((pointer.worldX-x)/w*max),0,max);
        set(value);knob.setX(x+w*value/max);label.setText(caption(value));
      };
      hit.on('pointerdown',(pointer,lx,ly,event)=>{event?.stopPropagation();change(pointer);});
      hit.on('drag',change);
    };
    slider(550,100,()=>Math.round(this.waterOpacity*100),v=>{this.waterOpacity=v/100;this.waterOverlay?.setAlpha(this.waterOpacity);},v=>`Water opacity: ${v}%`);
    slider(610,100,()=>this.submersionDepth,v=>{this.submersionDepth=v;this.syncWaterline();},v=>`Submersion depth: ${v} px`);
  }
  updateOnsen(){if(!this.status?.active)return;const dead=Number(GAME_ATTRIBUTES.health)<=0;
    this.status.setText(MeguRyokan.enrolled()&&dead?'MEGU HAS PASSED OUT':'');
    if(this.renderer&&dead&&this.renderer.state!==MeguRenderer.STATES.VERY_SAD){this.renderer.setState(MeguRenderer.STATES.VERY_SAD);this.renderer.setRotation(Math.PI/2);}
  }
  fitTextToBounds(...args){return this.main.fitTextToBounds(...args);}
  closeMedicineConfirmation(){Main.prototype.closeMedicineConfirmation.call(this);}
  confirmEnrollment(){
    if(this.medicineConfirmationObjects)return;
    const enrolled=MeguRyokan.enrolled(),name=GAME_ATTRIBUTES.petName||'MEGU';
    Main.prototype.openMedicineConfirmation.call(this,null,{
      message:enrolled?`Take ${name} out of the onsen?`:`Put ${name} in the onsen?`,
      description:'',
      onConfirm:()=>{if(MeguRyokan.enrolled()===enrolled)this.toggle();}
    });
  }
  toggle(){
    if(this.transitioning)return;
    const r=MeguRyokan.state();
    this.main.reconcileBackgroundTime?.();
    if(MeguRyokan.enrolled()){
      const eligible=Number(GAME_ATTRIBUTES.health)>0&&!r.passedOut;
      const requirement=this.main.getFriendshipRequirement(Number(GAME_ATTRIBUTES.level)||0);
      const raw=eligible?Math.max(0,Date.now()-Number(r.enteredAt))/3600000*.05*requirement+(Number(r.friendshipRemainder)||0):0;
      const gain=Math.floor(raw);
      if(eligible)r.friendshipRemainder=raw-gain;
      r.enteredAt=null;r.passedOut=false;r.satietyRemainder=0;r.healthRemainder=0;
      if(gain)this.main.addFriendship(gain,'onsen');
      persistGameAttributes();this.exit(gain);return;
    }
    if(!MeguRyokan.owned()||Number(GAME_ATTRIBUTES.health)<=0||GAME_ATTRIBUTES.inDaycare)return;
    r.enteredAt=Date.now();r.passedOut=false;r.satietyRemainder=0;r.healthRemainder=0;
    persistGameAttributes();this.draw();
  }
  createUiResourceScope(){return Main.prototype.createUiResourceScope.call(this);}
  isOnsenPage(){
    if(this.page==='onsen')return true;
    const room=this.roomList().find(o=>o.key===this.page);
    return !!(room&&(room.onsen===true||Number(room.onsen)===1||Number(room.has_onsen)===1||/onsen|hot\s*spring/i.test(String(room.name||''))));
  }
  stopOnsenAmbient(){
    const sound=this.onsenAmbientSound;
    if(sound){
      try{if(sound.isPlaying)sound.stop();}catch(e){}
      try{sound.destroy();}catch(e){}
    }
    if(this.main?.onsenAmbientSound===sound)this.main.onsenAmbientSound=null;
    this.onsenAmbientSound=null;
  }
  syncOnsenAmbient(){
    if(!this.isOnsenPage()){
      this.stopOnsenAmbient();
      return;
    }
    if(!this.cache.audio.exists('onsen-ambient-sfx'))return;
    const sfx=Number.isFinite(Number(this.main?.sfxVolume))?Number(this.main.sfxVolume):0.7;
    this.main.onsenAmbientVolumeScale=ONSEN_AMBIENT_VOLUME;
    const volume=Phaser.Math.Clamp(sfx*ONSEN_AMBIENT_VOLUME,0,1);
    if(!this.onsenAmbientSound){
      this.onsenAmbientSound=this.sound.add('onsen-ambient-sfx',{loop:true,volume});
      this.main.onsenAmbientSound=this.onsenAmbientSound;
    }else{
      this.onsenAmbientSound.setVolume(volume);
    }
    if(!this.onsenAmbientSound.isPlaying){
      try{this.onsenAmbientSound.play({loop:true,volume});}catch(e){console.warn('[Ryokan] Onsen SFX failed:',e);}
    }
  }
  syncRoomMusic(){
    const id=this.page==='onsen'?null:this.main.getConfiguredHouseBgmTrackId(this.roomLayout());
    this.main.playJukeboxTrack(id,{fallbackFile:'sparrowtune_hot_spring_city',keepPlaying:true}).catch(error=>console.warn('[MEGU] Ryokan music failed:',error));
    this.syncOnsenAmbient();
  }
  placeRoomJukebox(){
    if(this.page==='onsen'||this.transitioning||this.roomMusicMenu||this.extensionMenu||this.medicineConfirmationObjects)return;
    const layout=MeguRyokan.layout(this.page);
    if(layout.some(o=>this.main.isJukeboxFurnitureObject(o)||String(o.furnitureId)==='99998'))return;
    this.main.beginRyokanFurnitureSession(this,'jukebox');
  }
  onRoomMusicPointer(pointer){
    if(this.visitor||this.book)return;
    if(this.page==='onsen'||this.transitioning||this.roomMusicMenu||this.extensionMenu||this.medicineConfirmationObjects||!this.furnitureContext)return;
    if(this.objects.some(o=>o.input?.enabled&&o.getBounds?.().contains(pointer.x,pointer.y)))return;
    const context=this.furnitureContext;
    const hit=context.layout.map((object,i)=>({object,sprite:context.furnitureSprites[i]})).filter(e=>e.sprite?.active&&e.sprite.visible&&e.sprite.getBounds().contains(pointer.x,pointer.y)).sort((a,b)=>b.sprite.depth-a.sprite.depth)[0];
    if(hit&&this.main.isJukeboxFurnitureObject(hit.object))this.openRoomMusicMenu(hit.object);
  }
  openRoomMusicMenu(object){
    const main=this.main,tracks=main.jukeboxTracks||[],original=object.jukeboxTrackId??object.bgmId??null;
    const inputs=this.objects.filter(o=>o.input?.enabled);inputs.forEach(o=>o.input.enabled=false);
    const menu=this.roomMusicMenu={inputs,selected:original};
    const play=id=>main.playJukeboxTrack(id).catch(error=>console.warn('[MEGU] Ryokan music failed:',error));
    menu.scope=MeguStringPicker.open(this,{title:'Select Music',board:false,
      entries:tracks.map(t=>({label:`${t.name||`Track ${t.id}`}${Number(t.level||1)>Math.max(1,Number(GAME_ATTRIBUTES.level)||1)?`  (Lv.${t.level})`:''}`})),
      selected:tracks.findIndex(t=>String(t.id)===String(original)),
      onSelect:i=>{if(!tracks[i])return;menu.selected=String(tracks[i].id);main.audioUnlocked=true;play(menu.selected);},
      onBack:()=>{this.closeRoomMusicMenu();this.syncRoomMusic();},
      onConfirm:()=>{if(menu.selected==null){delete object.jukeboxTrackId;delete object.bgmId;}else{object.jukeboxTrackId=String(menu.selected);delete object.bgmId;}persistGameAttributes();this.closeRoomMusicMenu();this.syncRoomMusic();}
    });
  }
  closeRoomMusicMenu(){const menu=this.roomMusicMenu;if(!menu)return;this.roomMusicMenu=null;menu.scope?.destroy();menu.inputs.forEach(o=>{if(o.active&&o.input)o.input.enabled=true;});}
  drawFurniture(){const room=this.roomLayout();
    if(!this.visitor){
    this.button(215,80,190,'Add furniture',()=>this.main.beginRyokanFurnitureSession(this,'add'));
    this.button(425,80,180,'Edit furniture',()=>this.main.beginRyokanFurnitureSession(this,'edit'));
    }
    this.furnitureContext=MeguFurnitureRenderer.createContext(room);
    this.renderRoomFurniture();
  }
  renderRoomFurniture(){
    if(this.furnitureContext) MeguFurnitureRenderer.render(this.main,this,this.furnitureContext,2,10);
  }
  drawRoamingPet(){
    if(MeguRyokan.enrolled()||GAME_ATTRIBUTES.inDaycare)return;
    const source=this.main.meguRenderer;if(!source||!this.textures.exists(source.atlasKey))return;
    this.roamPosition={x:320,y:580};this.roamTarget={...this.roamPosition};
    this.roamNextStep=this.time.now+500;this.roamNextChoice=this.time.now+500;
    this.renderer=new MeguRenderer(this,{atlasKey:source.atlasKey,framePrefix:source.framePrefix,x:320,y:580,depth:10.58});
    this.renderer.playAnimation('standing',{frameDuration:500});
  }
  updateRoamingPet(time,delta){
    const r=this.renderer;if(!r||r.destroyed)return;
    if(MeguRyokan.enrolled()||GAME_ATTRIBUTES.inDaycare){r.destroy();this.renderer=null;return;}
    if(Number(GAME_ATTRIBUTES.health)<=0){r.setState(MeguRenderer.STATES.VERY_SAD);r.setRotation(Math.PI/2);r.update(time,delta);return;}
    const p=this.roamPosition,t=this.roamTarget;
    if(time>=this.roamNextChoice){this.roamNextChoice=time+500;if(Math.hypot(t.x-p.x,t.y-p.y)<=.5&&Math.random()<.1){
      const y=Phaser.Math.FloatBetween(480,635), inset=Math.max(0,140*(650-y)/170);
      t.x=Phaser.Math.FloatBetween(Math.max(20,inset),Math.min(620,640-inset));t.y=y;
    }}
    const dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy);
    if(d>.5){r.playAnimation('walking',{manual:true});if(time>=this.roamNextStep){
      const step=Math.min(2,d);p.x+=dx/d*step;p.y+=dy/d*step;
      if(Math.abs(dx)>.01)r.setFlipX(dx>0);
      r.setPosition(p.x,p.y);r.setDepth(10+p.y/1000);r.advanceAnimationFrame();this.roamNextStep=time+500;
    }}else{r.playAnimation('standing',{frameDuration:500});this.roamNextStep=time+500;}
    r.update(time,delta);
  }
  update(time,delta){if(this.page==='onsen'){this.updateOnsen();this.renderer?.update(time,delta);this.onsenGuest?.update(time,delta);this.syncWaterline();}else {this.renderRoomFurniture();this.updateRoamingPet(time,delta);}}
  async openVisitorBook(){
    if(this.book||this.transitioning)return;
    const target=this.visitor?.userId||meguAuthUser?.id;
    const inputs=this.objects.filter(o=>o.input?.enabled);inputs.forEach(o=>o.input.enabled=false);
    const book=this.book={objects:[],inputs};
    const add=o=>{book.objects.push(o);return o;};
    add(this.add.rectangle(320,320,640,640,0x000000,.65).setDepth(200).setInteractive());
    add(this.add.rectangle(320,320,470,350,0xf4e8ce).setStrokeStyle(2,0x66594b).setDepth(201));
    const text=(x,y,t,size=20)=>add(this.add.text(x,y,t,{fontFamily:'Arial',fontSize:`${size}px`,color:'#292722',align:'center',wordWrap:{width:430}}).setOrigin(.5).setDepth(202));
    text(320,170,'Visitor book',26);const stats=text(320,300,'Loading…');
    const button=(x,label,fn)=>{const b=add(this.add.rectangle(x,450,150,42,0xe4d8b6).setDepth(203).setInteractive({useHandCursor:true}));text(x,450,label).setDepth(204);b.on('pointerdown',fn);return b;};
    button(410,'Close',()=>{this.book=null;book.objects.forEach(o=>o.destroy());inputs.forEach(o=>{if(o.active&&o.input)o.input.enabled=true;});});
    let like=null,busy=false;
    const refresh=async(action)=>{if(busy)return;busy=true;try{const v=await meguRyokanBook(target,action);if(this.book!==book)return;stats.setText(`Total visits: ${v.total_visits}\nUnique visitors: ${v.unique_visitors}\nVisitors today: ${v.today_visitors}\nLikes received: ${v.likes}`);if(like){like.setAlpha(v.liked_today?.5:1);like.input.enabled=!v.liked_today;}}catch(e){if(this.book===book)stats.setText(String(e.message||e));}finally{busy=false;}};
    if(this.visitor)like=button(230,'Like',()=>refresh('like'));
    await refresh('read');
  }
  exit(friendshipGain=0){
    if(this.book||this.transitioning||this.roomMusicMenu)return;
    this.transitioning=true;this.input.enabled=false;
    MeguRyokanFade.out(this,()=>{
      this.stopOnsenAmbient();
      const main=this.main;
      main.ryokanActive=false;main.input.enabled=false;
      main.playJukeboxTrack(main.getConfiguredHouseBgmTrackId()).catch(error=>console.warn('[MEGU] Home music restore failed:',error));
      main.reconcileBackgroundTime?.();main.syncMeguMenuVisibility();main.syncRyokanNotice();
      this.scene.resume('default');
      MeguRyokanFade.in(main,()=>{
        main.input.enabled=main.ryokanPreviousInput??true;
        if(friendshipGain>0){
          main.popHeart('heart-l',friendshipGain);
          const def=main.characterDefs[getCharacterIndex(main.characterDefs)]||{};
          const digits=String(def.id||'').match(/\d+/);
          const size=main.meguSizesById?.get(digits?String(Number(digits[0])):'')||'1';
          const happySound=size==='3'?main.happySound3:size==='2'?main.happySound2:main.happySound1;
          if(main.audioUnlocked&&happySound){happySound.setVolume(main.sfxVolume);happySound.play();}
        }
      },main.ryokanFadeOverlay);
      main.ryokanFadeOverlay=null;
      this.scene.stop();
    });
  }
}
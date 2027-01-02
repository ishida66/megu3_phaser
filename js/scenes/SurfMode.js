// Surf minigame: standalone classic Phaser scene.
window.SurfMode = class SurfMode extends Phaser.Scene {
  constructor() { super('SurfMode'); }
  init(data) { this.def=data.playerMeguDef; this.phase='ready'; this.elapsed=0; this.attempt=0; this.remaining=15; this.rideDuration=15; this.crest=220; this.score=0; this.y=460; this.run=0; this.angle=0; this.scroll=0; this.drag=null; this.trick=null; this.combo=0; this.count=0; this.returned=false; this.velocity=0; this.flowSpeed=0; this.rebound=false; this.cameraY=0; this.paddlePulse=0; this.takeoffSurge=0; this.takeoffDelay=0; this.takeoffFeedback=0; this.grinding=false; this.grindHold=0; this.grindCarry=0; this.grindPoints=0; this.cutback=0; this.cutbackCooldown=0; this.flipOffset=0; this.idleBob=0; this.idleBobTarget=0; this.idleBobTimer=0; this.x=270; this.vx=0; this.facing=1; this.spinMirror=1; this.surfaceCooldown=0; this.surfaceEffect=0; this.floatCarry=0; this.floatPoints=0; this.floating=false; this.tailMirror=1; this.reverseFacing=0; }
  preload() {
    this.load.on('loaderror', file => { if (file.key === 'surf-bgm') console.error('[Surf] Audio load failed:', file.src || file.url); });
    if (!this.cache.audio.exists('surf-bgm')) this.load.audio('surf-bgm', 'assets/sound/bgm/tunetank_surfrock.mp3');
    if (!this.textures.exists('surf-board')) this.load.image('surf-board','assets/minigame/surf/surfboard.png');
    for (const i of [1,2]) {
      const key=`surf-background-${i}`;
      if (!this.textures.exists(key)) this.load.image(key,`assets/minigame/surf/surf_background_${i}@2x.png`);
    }
    this.load.image('surf-close','assets/menus/buttons/btn_close@2x.png');
    if (!this.textures.exists(this.def.id)) this.load.atlas(this.def.id,this.def.image,this.def.json);
  }
  create() {
    this.home=this.scene.get('default');
    this.home.bgmSound?.stop();
    this.music = null;
    this.events.once('shutdown', this.stopSurfMusic, this);
    this.startSurfMusic();
    // Match Ball Toss: render only over Home's playfield, leaving both bars visible.
    this.cameras.main.setViewport(0,0,640,640);
    this.cameras.main.resetFX();
    this.cameras.main.setAlpha(1);
    this.homeInputEnabled=this.home.input.enabled;
    this.home.input.enabled=false;
    this.events.once('shutdown',()=>{this.renderer?.destroy();if(this.home?.input)this.home.input.enabled=this.homeInputEnabled;});
    this.add.rectangle(320,320,640,640,0x153b57);
    this.cameras.main.setBackgroundColor(0xa8e0f5);
    this.add.rectangle(320,320,1600,2200,0xa8e0f5);
    const backgrounds=['surf-background-1','surf-background-2'].filter(key=>this.textures.exists(key));
    if (backgrounds.length) {
      const key=Phaser.Utils.Array.GetRandom(backgrounds);
      this.add.image(0,0,key).setOrigin(0,0).setScrollFactor(0);
    } else {
      console.error('[Surf] Missing surf background assets');
    }
    this.water=this.add.graphics();
    if (this.textures.exists('surf-board')) {
      this.board=this.add.image(30,-15,'surf-board').setOrigin(.5,0).setDepth(3);
    } else {
      console.error('[Surf] Missing assets/minigame/surf/surfboard.png');
      this.board=this.add.graphics().setPosition(30,-10).setDepth(3); this.board.fillStyle(0xffd36b).fillEllipse(0,0,105,15); this.board.lineStyle(2,0xc18a39).strokeEllipse(0,0,105,15);
    }
    try { this.renderer=new MeguRenderer(this,{atlasKey:this.def.id,x:0,y:-5,shadow:false,depth:4,autoUpdate:false}); }
    catch(e) { console.error('[Surf] Missing character',e); this.leave(); return; }
    this.rider=this.add.container(270,this.y,[this.board,this.renderer.layer]).setDepth(5);
    this.renderer.setScale(.9);
    this.renderer.setFlipX(!this.renderer.sprite.flipX);
    this.wake=this.add.graphics().setDepth(3);
    this.wakePoints=[];this.wakeClock=0;this.wakeWasActive=false;this.wakeFacing=0;this.splashParticles=[];this.splashPending=0;this.wasGrinding=false;this.wasFloating=false;
    this.spray=this.add.graphics().setDepth(4);
    const text=(x,y,t,size=24)=>this.add.text(x,y,t,{fontFamily:'Arial',fontSize:size+'px',color:'#ffffff',stroke:'#17435d',strokeThickness:4,align:'center'}).setOrigin(.5).setDepth(10).setScrollFactor(0);
    this.hud=text(320,30,''); this.message=text(320,95,'READY!'); this.help=text(320,555,'Tap START to catch the wave',18);
    this.meter=this.add.graphics().setDepth(10).setScrollFactor(0);
    this.inputHud=this.add.graphics().setDepth(12).setScrollFactor(0);
    this.inputHudLabel=text(552,287,'',15).setDepth(13);
    this.inputHudLabel.setVisible(false);
    this.startButton=this.add.rectangle(320,590,170,64,0x367b9c).setStrokeStyle(2,0xffffff).setInteractive({useHandCursor:true}).setDepth(11).setScrollFactor(0);
    this.startLabel=text(320,590,'START',23).setDepth(12);
    this.startButton.on('pointerdown',()=>{this.startSurfMusic();this.press('start');});
    this.add.image(590,42,'surf-close').setDisplaySize(92,76).setDepth(15).setScrollFactor(0).setInteractive().on('pointerdown',()=>this.leave());
    const clear=()=>{this.drag=null;};
    this.input.on('pointerdown',(p,objects)=>{
      if(p.x<0||p.x>=640||p.y<0||p.y>=640||objects?.length || !['ride','air','dive'].includes(this.phase))return;
      this.drag={id:p.id,x:p.x,y:p.y,targetX:p.x,targetY:p.y,input:0,lastMove:0,tailX:p.x,tailY:p.y,tailTime:this.time.now,tailReadyUntil:0};
    });
    this.input.on('pointermove',p=>{
      const d=this.drag;if(!d||d.id!==p.id||!p.isDown)return;
      if(p.x<0||p.x>=640||p.y<0||p.y>=640){clear();return;}
      d.targetX=p.x;d.targetY=p.y;
      if(this.phase==='ride'||this.phase==='dive'){
        if(this.phase==='ride'){
          const dx=p.x-d.tailX,dy=p.y-d.tailY,age=this.time.now-d.tailTime;
          if(age<=240&&Math.abs(dx)>=55&&Math.abs(dx)>=Math.abs(dy)*2.5){
            d.tailReadyUntil=this.time.now+180;d.tailDirection=Math.sign(dx);
            d.tailX=p.x;d.tailY=p.y;d.tailTime=this.time.now;
          }else if(age>240||Math.abs(dy)>30){d.tailX=p.x;d.tailY=p.y;d.tailTime=this.time.now;}
        }else{d.tailX=p.x;d.tailY=p.y;d.tailTime=this.time.now;d.tailReadyUntil=0;}
        d.x=p.x;d.y=p.y;
      }else if(this.phase==='air'){
        const dx=p.x-d.x,dy=p.y-d.y;
        if(Math.max(Math.abs(dx),Math.abs(dy))>=32){
          const diagonal=Math.min(Math.abs(dx),Math.abs(dy))>=Math.max(Math.abs(dx),Math.abs(dy))*.55;
          if(diagonal)this.press(dy<0?'up':'down',Math.hypot(dx,dy),true);
          else if(Math.abs(dx)>Math.abs(dy))this.press(dx<0?'left':'right',Math.abs(dx));else this.press(dy<0?'up':'down',Math.abs(dy));
          d.hudDirection=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');d.hudTime=this.time.now;
          d.x=p.x;d.y=p.y;
        }
      }
    });
    this.input.on('pointerup',clear);this.input.on('pointerupoutside',clear);this.input.on('gameout',clear);
  }
  press(dir, swipe=32, diagonal=false) {
    if(this.phase==='ready' && dir==='start'){this.phase='takeoff';this.elapsed=0;this.message.setText('CATCH THE WAVE!');this.startLabel.setText('PADDLE');return;}
    if(this.phase==='takeoff' && dir==='start'){if(this.takeoffDelay>0)return;this.takeoff(Math.abs(this.elapsed/1.6-.72));return;}
    if(this.phase!=='air'||this.trick||dir==='start')return;
    const horizontal=dir==='left'||dir==='right';
    const flip=!horizontal&&this.flight-this.airTime>=.40;
    const combined=diagonal&&flip;
    const reverse=horizontal&&(dir==='left'?-1:1)!==this.facing;
    const duration=horizontal?Phaser.Math.Clamp(.52-(swipe-32)*.002,.28,.52):flip?Math.min(.52,this.flight-this.airTime-.06):.32;
    if(this.flight-this.airTime<duration+.04)return;
    this.trick={dir,duration,t:0,kind:combined?'combined':reverse?'reverse':horizontal?'spin':flip?'flip':'tilt'};
    this.message.setText(combined?'SPIN + FLIP!':reverse?'AIR REVERSE!':horizontal?'SPIN!':flip?'FLIP!':'AIR MANEUVER!');
  }
  takeoff(error){
    const scale=[1,.75,.5][this.attempt]||.5;
    const bonus=error<=.055*scale?10:error<=.12*scale?6:error<=.22*scale?3:0;
    this.remaining+=bonus;this.attempt++;this.elapsed=0;
    this.paddlePulse=1;this.takeoffSurge=bonus/10;this.takeoffDelay=.42;
    this.message.setText((bonus===10?'PERFECT!':bonus===6?'GREAT!':bonus===3?'GOOD!':'MISS!')+'  +'+bonus+'s');
    this.renderer.setState(bonus>=6?'happy':bonus===0?'worried':'standing_1');
    this.startLabel.setText(this.attempt===3?'GO!':'PADDLE');
    this.startButton.setFillStyle(bonus>=6?0x35ad75:bonus===0?0xa65c58:0x367b9c);
  }
  beginRide(){
    this.phase='ride';this.rideDuration=this.remaining;this.velocity=0;this.run=0;this.grindHold=0;
    this.startButton.disableInteractive().setVisible(false);this.startLabel.setVisible(false);
    this.message.setText('GO!');this.help.setText('Hold and point to steer');this.renderer.setState('standing_1');
  }
  currentDragInput(){
    if(!this.drag)return 0;
    const dy=this.drag.targetY+this.cameraY-this.y;
    return Math.abs(dy)<=12?0:Math.sign(dy)*Phaser.Math.Clamp((Math.abs(dy)-12)/85,.18,1);
  }
  horizontalInput(){
    if(!this.drag)return 0;
    const dx=Phaser.Math.Clamp(this.drag.targetX,55,585)-this.x;
    return Math.abs(dx)<=12?0:Math.sign(dx)*Phaser.Math.Clamp((Math.abs(dx)-12)/85,.18,1);
  }
  movementAngle(){
    if(Math.hypot(this.vx,this.velocity)<8)return 0;
    const limit=Phaser.Math.DegToRad(80);
    return Phaser.Math.Clamp(Math.atan2(this.velocity,Math.abs(this.vx)),-limit,limit);
  }
  steerHorizontal(dt){
    const input=this.horizontalInput();
    if(input)this.facing=Math.sign(input);
    const target=input*440;
    this.vx=Phaser.Math.Linear(this.vx,target,1-Math.exp(-dt*(input?9:6)));
    this.x=Phaser.Math.Clamp(this.x+this.vx*dt,55,585);
    if((this.x===55&&this.vx<0)||(this.x===585&&this.vx>0))this.vx=0;
  }
  drawInputHud(){
    const g=this.inputHud;g.clear();
    const active=['ride','air','dive'].includes(this.phase);
    this.inputHudLabel.setVisible(active);if(!active)return;
    const d=this.drag,air=this.phase==='air',input=air?0:this.currentDragInput();
    const horizontal=this.horizontalInput();
    const dir=air?(d&&this.time.now-d.hudTime<220?d.hudDirection:null):(Math.abs(horizontal)>Math.abs(input)?(horizontal<0?'left':'right'):input<0?'up':input>0?'down':null);
    const x=552,y=350;
    g.fillStyle(0x123c53,.72).fillRoundedRect(x-48,y-49,96,98,12);
    g.lineStyle(1,0xffffff,.55).strokeRoundedRect(x-48,y-49,96,98,12);
    const arrow=(name,dx,dy)=>{
      const on=dir===name, cx=x+dx*26,cy=y+dy*26;
      const px=-dy,py=dx;
      g.fillStyle(on?0xffdf64:0xffffff,on?1:.30);
      g.fillTriangle(cx+dx*11,cy+dy*11,cx-dx*7+px*10,cy-dy*7+py*10,cx-dx*7-px*10,cy-dy*7-py*10);
    };
    arrow('up',0,-1);arrow('down',0,1);arrow('left',-1,0);arrow('right',1,0);
    g.fillStyle(d?0x9ce7ff:0xffffff,d?1:.35).fillCircle(x,y,5);
    this.inputHudLabel.setText(dir?dir.toUpperCase():d?'HOLD':'RELEASED');
    if(!air){g.fillStyle(0xffffff,.25).fillRect(x-36,y+40,72,4);g.fillStyle(0xffdf64).fillRect(x-36,y+40,72*Math.max(Math.abs(input),Math.abs(horizontal)),4);}
  }
  breakingWidth(){return 28+440*Phaser.Math.Clamp(1-this.remaining/this.rideDuration,0,1);}
  breakingEdge(y,time=0){return this.breakingWidth()-(y-this.crest)*Math.tan(Math.PI/6)+12*Math.sin(y*.045+time*.005)+7*Math.sin(y*.09-time*.008);}
  playManeuverVoice(){
    const voices=this.home?.meguVoiceSounds;
    if(!voices?.length || !this.home.audioUnlocked)return;
    const available=[3,4,6,7,9,10].map(number=>voices[number-1]).filter(sound=>sound && !sound.isPlaying);
    if(!available.length || voices.some(sound=>sound?.isPlaying))return;
    const sound=Phaser.Utils.Array.GetRandom(available);
    sound.setVolume(Number(this.home.sfxVolume ?? .7));
    sound.play();
  }
  surfaceManeuver(name,points){
    this.playManeuverVoice();
    this.score+=points;this.surfaceCooldown=1.1;this.surfaceEffect=.38;this.splashPending=1;
    this.message.setText(name+' +'+points+'!');this.renderer.setState('happy');
  }
  brakeForBottom(bottom,dt){
    if(this.velocity<=0)return;
    const distance=Math.max(0,bottom-this.y);
    const limit=Math.sqrt(100*100+2*2600*distance);
    this.velocity=Math.min(this.velocity,Math.max(limit,this.velocity-5200*dt));
  }
  startRebound(){
    this.velocity=-Math.min(100,this.velocity*.18);
    this.rebound=true;this.run=0;
  }
  update(time,delta){
    if(!this.renderer||this.returned)return;
    const dt=Math.min(delta/1000,.05);
    const oldEffect=this.surfaceEffect;this.surfaceEffect=Math.max(0,this.surfaceEffect-dt);this.surfaceCooldown=Math.max(0,this.surfaceCooldown-dt);if(oldEffect&&!this.surfaceEffect&&this.phase==='ride')this.renderer.setState('standing_1');
    const wasCutback=this.cutback>0;this.cutback=Math.max(0,this.cutback-dt);if(wasCutback&&!this.cutback&&this.phase==='ride')this.renderer.setState('standing_1');this.cutbackCooldown=Math.max(0,this.cutbackCooldown-dt);
    this.paddlePulse=Math.max(0,this.paddlePulse-dt*2.2);
    this.takeoffSurge=Math.max(0,this.takeoffSurge-dt*1.8);
    this.flowSpeed=Phaser.Math.Linear(this.flowSpeed,Math.abs(this.velocity),1-Math.exp(-dt*3));
    this.scroll+=dt*(this.phase==='takeoff'?240+this.attempt*75+this.takeoffSurge*350:300+this.flowSpeed*.85);
    if(this.phase==='takeoff'){
      const progress=Phaser.Math.Clamp((this.attempt+(this.takeoffDelay>0?0:Math.min(1,this.elapsed/1.6)))/3,0,1);
      const target=460-(460-(this.crest+55))*progress;
      this.y=Phaser.Math.Linear(this.y,target,1-Math.exp(-dt*6));
    }
    if(this.phase==='takeoff'&&this.takeoffDelay>0){
      this.takeoffDelay=Math.max(0,this.takeoffDelay-dt);
      if(this.takeoffDelay===0){if(this.attempt===3)this.beginRide();else{this.message.setText('PADDLE '+(this.attempt+1)+'/3');this.startButton.setFillStyle(0x367b9c);this.renderer.setState('standing_1');}}
    }else this.elapsed+=dt;
    const bottom=705;
    // Shrink the playable wave to 45% of its initial height over the ride.

    if (['ride','air','dive','wipe'].includes(this.phase)) {
      this.crest=bottom-485*(.45+.55*Phaser.Math.Clamp(this.remaining/this.rideDuration,0,1));

      if(this.phase==='ride') this.y=Math.max(this.crest,this.y);
    }
    const crest=this.crest;
    if(this.phase!=='ride')this.grindHold=0;
    if(this.phase==='takeoff'&&this.takeoffDelay===0&&this.elapsed>=1.6)this.takeoff(1);
    if(['ride','air','dive','wipe'].includes(this.phase)){
      this.remaining=Math.max(0,this.remaining-dt);
      if(this.phase==='ride'||this.phase==='dive')this.steerHorizontal(dt);
      else if(this.phase==='air'){this.x=Phaser.Math.Clamp(this.x+this.vx*dt,55,585);}
      if(this.phase==='ride'){
        const old=this.y;
        const input=this.currentDragInput();
        if(input<-.45&&this.velocity>150&&bottom-this.y<75&&!this.surfaceCooldown){this.surfaceManeuver('BOTTOM TURN',250);}
        if(input>.25&&this.velocity<-100&&this.run>=15&&this.y-crest<=Math.min(160,(bottom-crest)*.75)&&!this.cutbackCooldown){
          this.cutback=.38;this.splashPending=3;this.cutbackCooldown=1.1;this.velocity=Math.max(260,-this.velocity*.78);this.run=0;const snap=this.y-crest<=110;this.score+=snap?300:750;this.playManeuverVoice();this.message.setText(snap?'SNAP +300!':'CUTBACK +750!');this.renderer.setState('happy');
        }
        if(input){this.rebound=false;const dy=this.drag.targetY+this.cameraY-this.y;const desired=Math.sign(input)*Math.min(760,Math.sqrt(2*3100*Math.max(0,Math.abs(dy)-8)));this.velocity=Phaser.Math.Linear(this.velocity,desired,1-Math.exp(-dt*8));}
        else if(this.rebound){this.velocity=Math.max(-500,this.velocity-1400*dt);if(this.velocity<=-500)this.rebound=false;}
        else this.velocity*=Math.exp(-dt*(this.drag ? 12 : .65));
        if(!input&&!this.rebound&&Math.abs(this.velocity)<8)this.velocity=0;
        this.brakeForBottom(bottom,dt);
        this.y=Phaser.Math.Clamp(this.y+this.velocity*dt,crest,bottom);
        if(this.y===bottom&&this.velocity>0){this.startRebound();}
        const direction=Math.sign(this.y-old);
        if(direction<0)this.run+=old-this.y;else if(direction>0)this.run=0;
        this.angle=Phaser.Math.Linear(this.angle,this.movementAngle(),1-Math.exp(-dt*9));
        // Capture the lip with a relaxed vertical hold or a sideways carve.
        const grindRange=85;
        const inGrindZone=this.y<=crest+grindRange;
        const sideways=Math.abs(this.horizontalInput());
        const holding=!!this.drag&&inGrindZone&&Math.abs(input)<=.35;
        const releaseGrind=input>.45&&input>sideways;
        const capture=!!this.drag&&inGrindZone&&sideways>=.25&&Math.abs(input)<=sideways;
        this.grindHold=(!this.grinding&&holding)?this.grindHold+dt:0;
        const grinding=this.grinding?!releaseGrind:(capture||this.grindHold>=.08);
        if(grinding){
          if(!this.grinding)this.grindOffset=Phaser.Math.Clamp(this.y-crest,0,grindRange);
          this.y=crest+this.grindOffset;this.velocity=0;this.run=0;this.rebound=false;this.grindHold=0;
        }
        if(!grinding&&holding&&this.y<=crest){this.velocity=0;this.run=0;}
        // Tail slides can register anywhere in the upper wave, including foam.
        if(this.drag&&this.drag.tailReadyUntil>time&&this.y-crest<=130&&sideways>=.55&&Math.abs(this.vx)>=150&&Math.sign(this.vx)===this.drag.tailDirection&&Math.abs(input)<=sideways*.65&&!this.surfaceCooldown){this.drag.tailReadyUntil=0;this.surfaceManeuver('TAIL SLIDE',220);}
        if(grinding){
          if(!this.grinding){this.grindPoints=0;this.grindCarry=0;}
          const floater=this.x<=this.breakingEdge(this.y,time)+grindRange;
          if(!this.grinding || floater!==this.floating)this.playManeuverVoice();
          this.renderer.setState('very_happy');
          if(floater&&!this.floating){this.floatPoints=0;this.floatCarry=0;}
          this.floating=floater;
          this.tailMirror=this.surfaceEffect>0? (Math.floor(this.surfaceEffect*24)%2? -1:1):1;
          if(floater){this.floatCarry+=dt*200;const earned=Math.floor(this.floatCarry);this.floatCarry-=earned;this.score+=earned;this.floatPoints+=earned;if(!this.surfaceEffect)this.message.setText('FLOATER +'+this.floatPoints);}
          else {this.grindCarry+=dt*120;const earned=Math.floor(this.grindCarry);this.grindCarry-=earned;this.score+=earned;this.grindPoints+=earned;
          if(!this.surfaceEffect)this.message.setText('GRIND +'+this.grindPoints); }this.help.setText('Grinding • point down to release');
        }else if(this.grinding){this.renderer.setState(this.surfaceEffect||this.cutback?'happy':'standing_1');this.message.setText('GRIND +'+this.grindPoints+'!');this.help.setText('Hold and point to steer');}
        this.grinding=grinding;if(!grinding){this.floating=false;this.tailMirror=this.surfaceEffect>0&&this.y-crest<=130?(Math.floor(this.surfaceEffect*24)%2?-1:1):1;}
        if(!this.grinding&&holding&&this.y<=crest){this.velocity=0;this.run=0;}
        if(!this.grinding&&this.velocity<0&&this.y<=crest){this.grinding=false;this.rebound=false;this.phase='air';this.airTime=0;this.height=30+150*Math.pow(Math.min(1,this.run/(bottom-crest)),1.5);this.flight=4*this.height/Math.max(260,Math.abs(this.velocity));this.flight=Phaser.Math.Clamp(this.flight,.45,1.65);this.velocity=-4*this.height/this.flight;this.combo=0;this.count=0;this.trick=null;this.reverseFacing=0;this.renderer.setState('happy');this.message.setText('TRICKS!');this.help.setText('Side: spin/reverse • vertical: flip • diagonal: both');if(this.drag){const p=this.input.activePointer;this.drag.x=p.x;this.drag.y=p.y;}}
      }else if(this.phase==='air'){
        this.airTime+=dt;const p=Math.min(1,this.airTime/this.flight);this.y=crest-4*this.height*p*(1-p);this.velocity=4*this.height/this.flight*(2*p-1);this.angle=Phaser.Math.Linear(this.angle,this.movementAngle(),1-Math.exp(-dt*8));
        if(this.trick){const t=this.trick;t.t+=dt;const q=Math.min(1,t.t/t.duration);
          if(t.kind==='spin'||t.kind==='combined'){this.spinMirror=Math.floor(q*8)%2===0?1:-1;}
          if(t.kind==='reverse'){this.spinMirror=q<.5?1:-1;}
          if(t.kind==='flip'||t.kind==='combined'){this.flipOffset=(t.dir==='up'?-1:1)*Math.PI*2*q;}
          else if(t.kind==='tilt')this.flipOffset=(t.dir==='up'?-1:1)*.35*Math.sin(Math.PI*q);
          if(q>=1){if(t.kind==='reverse'){this.facing*=-1;this.vx=-this.vx;this.reverseFacing=this.facing;}this.spinMirror=1;this.flipOffset=0;this.count++;this.playManeuverVoice();this.combo+=(t.kind==='combined'?600:t.kind==='reverse'?275:t.kind==='spin'?200:t.kind==='flip'?325:50)*this.count;this.trick=null;}}


        if(p>=1){this.flipOffset=0;this.spinMirror=1;this.y=crest;this.run=0;if(this.drag){const pointer=this.input.activePointer;this.drag.x=pointer.x;this.drag.y=pointer.y;this.drag.input=0;this.drag.lastMove=0;if(this.reverseFacing){this.drag.targetX=this.x;}}if(this.trick){this.phase='wipe';this.elapsed=0;this.remaining=Math.max(0,this.remaining-3);this.message.setText('WIPEOUT!');this.renderer.setState('worried');}else{this.score+=this.combo;this.phase='dive';this.splashPending=2;this.diveTime=0;this.diveStart=this.y;this.diveEnd=bottom-35;this.velocity=Math.max(480,this.velocity);this.message.setText('LANDING +'+this.combo);this.renderer.setState('standing_1');}this.trick=null;this.help.setText('Hold and point to steer');}
      }else if(this.phase==='dive'){
        this.diveTime+=dt;
        // Turn through a smooth U-shaped carve, retaining speed into the next ascent.
        const old=this.y;
        const input=this.currentDragInput();
        if(input<-.45&&this.velocity>150&&bottom-this.y<75&&!this.surfaceCooldown)this.surfaceManeuver('BOTTOM TURN',250);
        this.velocity=Phaser.Math.Clamp(this.velocity+(input?input*3100:1100)*dt,-760,760);
        this.brakeForBottom(bottom,dt);
        this.y=Math.min(bottom,this.y+this.velocity*dt);
        this.angle=Phaser.Math.Linear(this.angle,this.movementAngle(),1-Math.exp(-dt*9));
        if(this.y>=bottom){this.y=bottom;this.startRebound();this.phase='ride';}
        else if(this.velocity<0){this.phase='ride';this.run=Math.max(0,old-this.y);}
      }else if(this.elapsed>=.8){this.phase='ride';this.y=bottom;this.velocity=0;this.renderer.setState('standing_1');}
      if(this.remaining<=0)this.finish();
    }
    const intro=this.phase==='takeoff'||this.phase==='ready';
    // Visual-only bobbing throughout water contact, independent of input and speed.
    const onWater=intro||this.phase==='ride'||this.phase==='dive';
    if(onWater){
      this.idleBobTimer-=dt;
      if(this.idleBobTimer<=0){this.idleBobTarget=Phaser.Math.Between(-5,5);this.idleBobTimer=Phaser.Math.FloatBetween(.22,.55);}
    this.idleBob=Phaser.Math.Linear(this.idleBob,this.idleBobTarget,1-Math.exp(-dt*12));
    }else{this.idleBob=0;this.idleBobTarget=0;this.idleBobTimer=0;}
    // Update the rider transform every game frame, without pixel rounding.
    const bob=this.idleBob+(intro?Math.sin(this.paddlePulse*Math.PI)*20:0);
    const rotation=intro?Math.sin(time/150)*.07-this.paddlePulse*.18:this.angle*this.facing+this.flipOffset;
    this.rider.setPosition(this.x+(intro?this.paddlePulse*32:0),this.y-bob).setRotation(rotation).setScale(this.facing*this.spinMirror*this.tailMirror,1);
    // Follow the rider's logical position, not the wave crest or visual bob.
    // The rider is bottom-anchored: keep its feet slightly below screen center.
    const cameraTarget=intro?0:this.y-350;
    this.cameraY=Phaser.Math.Linear(this.cameraY,cameraTarget,1-Math.exp(-dt*12));
    this.cameras.main.setScroll(0,this.cameraY);
    // Keep each wake segment moving behind the direction in which it was emitted.
    this.wake.clear();
    const wakeActive=this.phase==='ride'||this.phase==='dive'||this.phase==='takeoff';
    const matrix=this.rider.getWorldTransformMatrix();
    const tailX=this.board.x-(this.board.width||105)*.5;
    const tailY=this.board.y+(this.board.height||15)*.5;
    const tail=matrix.transformPoint(tailX,tailY);
    const nose=matrix.transformPoint(tailX+1,tailY);
    const backX=tail.x-nose.x,backY=tail.y-nose.y;
    const boardFacing=Math.sign(this.rider.scaleX)||1;
    for(const p of this.wakePoints){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;}
    this.wakePoints=this.wakePoints.filter(p=>p.age<.9);
    this.wakeClock+=dt;
    if(wakeActive&&(this.wakeClock>=1/60||!this.wakePoints.length||boardFacing!==this.wakeFacing)){
      const speed=260+this.flowSpeed*.6;
      this.wakePoints.push({x:tail.x,y:tail.y,age:0,vx:boardFacing*-speed,vy:backY*55,join:this.wakeWasActive&&boardFacing===this.wakeFacing});
      this.wakeClock=0;
    }
    this.wakeFacing=boardFacing;this.wakeWasActive=wakeActive;
    for(let i=0;i<this.wakePoints.length;i++){
      const b=this.wakePoints[i],a=this.wakePoints[i-1];
      const fade=Math.max(0,1-b.age/.9);
      if(a&&b.join&&Math.hypot(a.x-b.x,a.y-b.y)<110){
        this.wake.lineStyle(30*fade+3,0xa8e9fa,.65*fade).lineBetween(a.x,a.y,b.x,b.y);
        this.wake.lineStyle(17*fade+2,0xffffff,.95*fade).lineBetween(a.x,a.y,b.x,b.y);
      }
      this.wake.fillStyle(0xffffff,.85*fade).fillEllipse(b.x,b.y,12+18*fade,5+10*fade);
      this.wake.fillStyle(0xffffff,.65*fade).fillCircle(b.x+Math.sin(i*2.4)*12,b.y+Math.cos(i*2.4)*14,2+4*fade);
    }
    if((this.grinding&&!this.wasGrinding)||(this.floating&&!this.wasFloating))this.splashPending=Math.max(1,this.splashPending);
    this.wasGrinding=this.grinding;this.wasFloating=this.floating;
    if(this.splashPending){
      const landing=this.splashPending===2;
      const giantSplash=landing||this.splashPending===3;
      for(let i=0;i<(giantSplash?800:32);i++){
        if(giantSplash){
          const angle=Phaser.Math.FloatBetween(.15,1.45);
          const speed=Phaser.Math.Between(210,645);
          this.splashParticles.push({x:tail.x,y:tail.y,vx:-boardFacing*Math.cos(angle)*speed+Phaser.Math.Between(-35,35),vy:-Math.sin(angle)*speed,age:0,life:Phaser.Math.FloatBetween(.5,1),r:Phaser.Math.Between(8,26),bubble:i%4===0});
          continue;
        }
        const speed=Phaser.Math.Between(65,240);
        this.splashParticles.push({x:tail.x,y:tail.y,vx:backX*speed+Phaser.Math.Between(-45,45),vy:backY*speed-Phaser.Math.Between(35,145),age:0,life:Phaser.Math.FloatBetween(.35,.85),r:Phaser.Math.Between(3,8),bubble:i%3===0});
      }
      this.splashPending=0;
      if(this.splashParticles.length>1000)this.splashParticles.splice(0,this.splashParticles.length-1000);
    }
    this.spray.clear();
    if(this.phase==='ride'||this.phase==='dive'||intro){
      const strength=this.cutback>0?1:this.phase==='dive'?1:intro?this.paddlePulse:this.grinding?.85:Math.min(1,Math.abs(this.velocity)/620);
      for(let i=0;i<12;i++){const f=((time*.0018+i/12)%1);const x=this.rider.x-this.facing*(40+f*(65+strength*80));const y=this.rider.y+5+Math.sin(i*2.4)*f*(8+strength*24);this.spray.fillStyle(0xffffff,(1-f)*(.25+strength*.55)).fillCircle(x,y,2+strength*3*(1-f));}
    }
    if(this.surfaceEffect>0){const f=1-this.surfaceEffect/.38;for(let i=0;i<20;i++){const a=i*2.399,r=15+65*f;this.spray.fillStyle(0xffffff,(1-f)*.8).fillCircle(this.x+Math.cos(a)*r,this.y+Math.sin(a)*r*.5,3);}}
    if(this.cutback>0&&this.phase==='ride'){const f=1-this.cutback/.38;for(let i=0;i<18;i++){const a=i*2.399;const r=12+65*f;this.spray.fillStyle(0xffffff,(1-f)*.8).fillCircle(this.x+Math.cos(a)*r,this.y+Math.sin(a)*r*.45,3);}}
    if(this.phase==='dive'){
      const f=Math.min(1,this.diveTime/.58);
      for(let i=0;i<20;i++){const a=i*2.399;const r=(12+65*f)*(0.45+(i%5)/8);this.spray.fillStyle(0xeaffff,(1-f)*.85).fillCircle(this.x+Math.cos(a)*r,this.diveStart+Math.sin(a)*r*.65,3+(i%4));}
    }
    for(const p of this.splashParticles){
      p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=300*dt;
      const fade=Math.max(0,1-p.age/p.life);if(!fade)continue;
      if(p.bubble){this.spray.fillStyle(0xc9f5ff,.45*fade).fillCircle(p.x,p.y,p.r);this.spray.lineStyle(1.5,0xffffff,.95*fade).strokeCircle(p.x,p.y,p.r);this.spray.fillStyle(0xffffff,fade).fillCircle(p.x-p.r*.3,p.y-p.r*.35,Math.max(1,p.r*.22));}
      else {this.spray.fillStyle(0xd8faff,.7*fade).fillEllipse(p.x,p.y,p.r*2.4,p.r*1.5);this.spray.fillStyle(0xffffff,.95*fade).fillCircle(p.x,p.y-p.r*.25,p.r*.75);}
    }
    this.splashParticles=this.splashParticles.filter(p=>p.age<p.life);
    this.renderer.update(time,delta);
    this.home.syncAccessoryForSprite?.(this,this.renderer.sprite,'accessoryMeguSprite',6);
    for(const a of this.accessoryMeguSpriteItems||[])if(a?.active&&a.parentContainer!==this.rider)this.rider.add(a);
    const g=this.water;g.clear();g.fillStyle(0x258fc0);g.fillRect(-100,crest,840,1200);g.lineStyle(7,0xf2ffff);g.beginPath();for(let x=0;x<=640;x+=8){const y=crest+5*Math.sin((x+this.scroll)/45);if(x===0)g.moveTo(x,y);else g.lineTo(x,y);}g.strokePath();g.lineStyle(2,0x000000,1);g.beginPath();for(let x=0;x<=640;x+=8){const y=crest+5*Math.sin((x+this.scroll)/45)-3.5;if(x===0)g.moveTo(x,y);else g.lineTo(x,y);}g.strokePath();g.lineStyle(3,0x000000,1);for(let y=crest+40;y<1100;y+=43){for(let x=-100;x<640;x+=150){const a=x-(this.scroll%150);g.lineBetween(a,y,a+80,y-3);}}
    // Breaking whitewater advances from the left as the ride progresses.
    const breakingWidth=intro?28:this.breakingWidth();
    const edge=y=>Math.max(-100,this.breakingEdge(y,time));
    g.fillStyle(0xe1f6fa,1);g.beginPath();g.moveTo(-100,crest);g.lineTo(edge(crest),crest);
    for(let y=crest+8;y<=1200;y+=8)g.lineTo(edge(y),y);
    g.lineTo(-100,1200);g.closePath();g.fillPath();
    g.fillStyle(0xffffff,1);g.beginPath();g.moveTo(-100,crest-8);
    for(let x=-100;x<=breakingWidth;x+=5)g.lineTo(x,crest-8-12*Math.abs(Math.sin(x*.09+time*.006)));
    for(let y=crest;y<=1200;y+=8)g.lineTo(edge(y),y);
    for(let y=1200;y>=crest;y-=8)g.lineTo(edge(y)-30-10*Math.sin(y*.08),y);
    g.lineTo(-100,crest+16);g.closePath();g.fillPath();
    // Ink the exposed whitewater crest, without outlining the submerged foam.
    g.lineStyle(2,0x000000,1);g.beginPath();
    g.moveTo(-100,crest-8);
    for(let x=-100;x<=breakingWidth;x+=5)g.lineTo(x,crest-8-12*Math.abs(Math.sin(x*.09+time*.006)));
    g.lineTo(edge(crest),crest);g.strokePath();
    // Dense, layered foam across the entire visible breaking section.
    for(let i=0;i<220;i++){
      const f=(i*.618033+time*.00035)%1,y=crest+f*540;
      const width=Math.max(0,edge(y));if(width<1)continue;
      const x=((i*37.71-time*.055)%width+width)%width;
      const r=Math.min(5+i%14,Math.max(1,width-x));
      g.fillStyle(i%5===0?0xa9dce9:0xffffff,i%5===0?.55:.85).fillEllipse(x,y,r*2,4+i%9);
    }
    // Scalloped white lip, aligned with the same diagonal boundary.
    for(let y=crest;y<crest+600;y+=7){
      const x=edge(y);if(x<0)continue;
      const r=7+4*Math.sin(y*.13+time*.009);
      g.fillStyle(0xffffff,.95).fillCircle(x-4,y,r);
      g.fillStyle(0xffffff,.65).fillCircle(x+8+5*Math.sin(y*.2-time*.008),y,2.5);
    }
    if(this.phase==='takeoff'){
      const swell=25+this.attempt*18+this.takeoffSurge*25;
      g.fillStyle(0x197cae,.65);g.beginPath();g.moveTo(0,crest+130);for(let x=0;x<=640;x+=8)g.lineTo(x,crest+100-swell*Math.sin((x+this.scroll*.65)/100));g.lineTo(640,crest+210);g.lineTo(0,crest+210);g.closePath();g.fillPath();
    }
    this.drawInputHud();
    this.hud.setText(`TIME ${this.remaining.toFixed(1)}    SCORE ${this.score}`);
    this.meter.clear();if(this.phase==='takeoff'){
      const timing=this.elapsed/1.6;const half=.12*([1,.75,.5][Math.min(2,this.attempt)]);this.startButton.setScale(1+this.paddlePulse*.12);this.startLabel.setScale(1+this.paddlePulse*.12);if(this.takeoffDelay===0)this.startButton.setFillStyle(Math.abs(timing-.72)<=half?0x35ad75:0x367b9c);
      this.meter.fillStyle(0xffffff).fillRect(80,145,480,22);this.meter.fillStyle(0x56c477).fillRect(80+480*(.72-half),145,480*half*2,22);this.meter.fillStyle(0xff9b32).fillRect(80+480*this.elapsed/1.6,140,5,32);this.help.setText(`Timing ${Math.min(3,this.attempt+1)}/3 • tap PADDLE in green`);}
  }
  finish() {
    if (this.phase === 'result') return;
    this.phase = 'result';
    this.flipOffset = 0;
    this.spinMirror = 1;
    this.grinding = false;
    const baseGold = Math.floor(this.score / 2);
    const surfGoldBonusPct = typeof MeguFoodEffects !== 'undefined' && typeof MeguFoodEffects.buffAmount === 'function'
      ? MeguFoodEffects.buffAmount('surf_gold_bonus') : 0;
    const gold = Math.round(baseGold * (1 + surfGoldBonusPct / 100));
    if (gold > 0) {
      if (typeof this.home.changeGold === 'function') this.home.changeGold(gold);
      else { GAME_ATTRIBUTES.gold = (Number(GAME_ATTRIBUTES.gold) || 0) + gold; }
    }
    if (typeof applyExerciseCost === 'function') {
      applyExerciseCost(0, 0.30, this.home, 0.25);
    }
    save();
    const bonusNote = surfGoldBonusPct > 0 ? ` (+${surfGoldBonusPct}% bonus!)` : '';
    this.message.setText(`FINISHED!\n${this.score} points\n+${gold} GOLD${bonusNote}`);
    this.help.setText('Returning home…');
    this.time.delayedCall(3000, () => this.leave());
  }
  startSurfMusic(){
    if(this.returned || this.music?.isPlaying) return;
    if(!this.cache.audio.exists('surf-bgm')) { console.error('[Surf] Audio not cached: assets/sound/bgm/tunetank_surfrock.mp3'); return; }
    const volume=Number(this.home?.musicVolume ?? .5);
    if(volume===0) console.warn('[Surf] BGM volume is zero; check Options.');
    try {
      if(!this.music) this.music=this.sound.add('surf-bgm',{loop:true,volume});
      this.music.setVolume(volume);
      const context=this.sound.context;
      if(context?.state==='suspended') {
        context.resume().then(()=>{if(!this.returned && this.music && !this.music.isPlaying) this.music.play();}).catch(e=>console.warn('[Surf] Audio unlock failed',e));
      } else if(!this.music.play()) console.warn('[Surf] Playback deferred or rejected; locked:',this.sound.locked);
    } catch(e){console.error('[Surf] Playback failed',e);}
  }
  stopSurfMusic(){
    const music=this.music; this.music=null;
    if(music){try{music.stop();}catch(e){}try{music.destroy();}catch(e){}}
  }
  leave(){if(this.returned)return;this.returned=true;this.stopSurfMusic();this.scene.resume('default');this.scene.bringToTop('default');try{if(this.home?.bgmSound){this.home.bgmSound.setVolume(Number(this.home.musicVolume ?? .5));if(!this.home.bgmSound.isPlaying)this.home.bgmSound.play();}}catch(e){}if(this.phase==='result' && typeof this.home?.completeStressAction==='function' && this.home.time){const home=this.home;home.time.delayedCall(350,()=>home.completeStressAction('surf'));}this.scene.stop();}
};

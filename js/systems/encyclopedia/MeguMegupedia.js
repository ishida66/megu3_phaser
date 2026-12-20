/* Dedicated Main-scene system. */
Object.assign(Main.prototype, {
openMegupedia() {
    if (this.megupedia || !this.studyRoomActive || this.studyRoomClosing) return;
    recordMeguDiscovery(); save();
    const owned = new Set(GAME_ATTRIBUTES.pastPetIds);
    const p = this.megupedia = { rows: (this.characterDefs || []).filter(d => owned.has(d.id)),
      shiny: new Set(GAME_ATTRIBUTES.pastShinyPetIds), offset:0, selected:null, previewShiny:false, objects:[], dynamic:[], keys:new Set(), pending:new Set(), failed:new Set(), pose:0 };
    const add = (o, depth=51000) => { p.objects.push(o); return o.setDepth(depth).setScrollFactor(0); };
    p.add = add;
    // The artwork is 640 x 720, like the standard character picker.
    const blocker = add(this.add.rectangle(320,475,640,950,0x000000,0.001)).setInteractive();
    blocker.on('pointerdown',(a,b,c,e)=>e?.stopPropagation());
    (this.studyRoomObjects || []).forEach(o=>{if(o.input?.enabled){o.input.enabled=false;(p.disabled ||= []).push(o);}});
    const build = () => {
      if (this.megupedia !== p) return;
      if (!this.textures.exists('megupedia-menu')) { this.closeMegupedia(); this.showTopMessage('Megupedia artwork could not be loaded'); return; }
      add(this.add.image(0,0,'megupedia-menu').setOrigin(0).setDisplaySize(640,720),51001);
      const zone = (x,y,w,h,fn) => {
        const z=add(this.add.zone(x,y,w,h),51010).setInteractive({useHandCursor:true});
        z.on('pointerdown',(a,b,c,e)=>{p.gesture=null;e?.stopPropagation();});
        if(fn) z.on('pointerup',(a,b,c,e)=>{e?.stopPropagation();if(p.gesture){p.gesture=null;return;}fn(a);});
        return z;
      };
      // One persistent touch surface covers the list, including the gaps.
      const list=add(this.add.zone(95,360,130,368),51010).setInteractive({useHandCursor:true});
      const scroll = delta => {const next=Phaser.Math.Clamp(p.offset+delta,0,Math.max(0,p.rows.length-3));if(next!==p.offset){p.offset=next;this.renderMegupedia();}};
      const inList=pointer=>pointer.x>=30&&pointer.x<=160&&pointer.y>=176&&pointer.y<=544;
      const move=pointer=>{
        const g=p.gesture;if(!g||g.id!==pointer.id||!pointer.isDown)return;
        const dy=pointer.y-g.startY;
        if(Math.abs(dy)>=10||Math.abs(pointer.x-g.startX)>=10)g.dragged=true;
        if(!g.dragged)return;
        const steps=Math.trunc((g.lastY-pointer.y)/60);
        if(steps){g.lastY-=steps*60;scroll(steps);}
      };
      list.on('pointerdown',(pointer,x,y,event)=>{
        event?.stopPropagation();
        p.gesture={id:pointer.id,startX:pointer.x,startY:pointer.y,lastY:pointer.y,dragged:false};
      });
      list.on('pointerup',(pointer,x,y,event)=>{
        event?.stopPropagation();
        const g=p.gesture;if(!g||g.id!==pointer.id)return;
        p.gesture=null;
        if(g.dragged||Math.abs(pointer.y-g.startY)>=10||Math.abs(pointer.x-g.startX)>=10)return;
        const i=Math.floor((pointer.y-177)/123);
        const row=p.rows[p.offset+i];if(i<0||i>=3||!row)return;
        if(p.selected!==row)p.previewShiny=false;
        p.selected=row;p.pose=0;this.renderMegupedia();
      });
      zone(394,472,140,140,()=>{if(!p.gesture&&p.selected){p.pose=(p.pose+1)%9;this.renderMegupedia();}});
      zone(539,498,90,90,()=>{
        if(p.selected&&p.shiny.has(p.selected.id)){p.previewShiny=!p.previewShiny;this.renderMegupedia();}
      });
      zone(510,656,68,56,()=>{if(!p.gesture)this.closeMegupedia();});
      zone(577,656,62,56,()=>{if(!p.gesture)this.closeMegupedia();});
      p.wheel=(pointer,objects,dx,dy)=>{if(inList(pointer)&&dy)scroll(Math.sign(dy));};
      p.move=move;
      p.up=pointer=>{if(p.gesture?.id===pointer.id)p.gesture=null;};
      // Clear stale gestures even when a release over another zone is consumed.
      p.down=()=>{p.gesture=null;};
      this.input.on('wheel',p.wheel);this.input.on('pointerdown',p.down);this.input.on('pointermove',p.move);this.input.on('pointerup',p.up);this.input.on('pointerupoutside',p.up);
      this.renderMegupedia();
    };
    if(this.textures.exists('megupedia-menu')) build();
    else {this.load.image('megupedia-menu','assets/menus/megupedia_menu@2x.png');this.load.once('complete',build);if(!this.load.isLoading())this.load.start();}
  },
renderMegupedia() {
    const p=this.megupedia;if(!p)return;
    p.preview?.destroy();p.preview=null;
    MeguRoomCommon.destroy(p.dynamic);p.dynamic=[];
    const add=(o,d=51003)=>{p.dynamic.push(o);return o.setDepth(d).setScrollFactor(0);};
    const text=(x,y,value,size,w,h,center=false)=>{
      const t=add(this.add.text(x,y,String(value??''),{fontFamily:'Arial',fontSize:`${size}px`,color:'#000000',wordWrap:{width:w,useAdvancedWrap:true}}),51006).setOrigin(center?0.5:0,0);
      while((t.height>h||t.width>w)&&size>7)t.setFontSize(--size);
      // Clip pathological source strings rather than overlap adjacent fields.
      if(t.height>h){let v=t.text;while(v.length&&t.height>h){v=v.slice(0,-1);t.setText(v+'…');}}
      return t;
    };
    const needed=new Set();
    const atlas=(id,shiny=false)=>{
      const paths=meguAssetPaths(id,shiny), key='pedia-'+paths.key;
      needed.add(key);p.keys.add(key);
      if(!this.textures.exists(key)&&!p.pending.has(key)&&!p.failed.has(key)){
        p.pending.add(key);this.load.atlas(key,paths.image,paths.json);
      }
      return {key,prefix:paths.key};
    };
    const icon=(id,x,bottom,w,h,shiny=false)=>{
      const {key,prefix}=atlas(id,shiny);if(!this.textures.exists(key))return;
      const tex=this.textures.get(key), frame=[`${prefix}_3-2x`,`${prefix}_3`,`${prefix}_3-2`].find(f=>tex.has(f));if(!frame)return;
      const img=add(this.add.image(x,bottom,key,frame).setOrigin(.5,1));img.setScale(Math.min(w/img.width,h/img.height));
    };
    for(let i=0;i<3;i++){
      const row=p.rows[p.offset+i];if(!row)continue;
      if(row===p.selected)add(this.add.rectangle(93,237+i*123,116,116,0xffffff,0.15).setStrokeStyle(3,0x719b45),51002);
      icon(row.id,93,292+i*123,110,110);
    }
    if(p.rows.length>3){const height=365*3/p.rows.length;add(this.add.rectangle(158,177+height/2+(365-height)*p.offset/(p.rows.length-3),4,height,0x668d50),51004);}
    const row=p.selected;
    if(!row){add(this.add.rectangle(386,360,441,365,0xeff5e9),51004);}
    else {
      const strings=this.getLocalizedString(row.strings);
      text(386,182,strings.name||row.name,27,425,30,true);
      text(169,210,strings.family||'',18,430,23);
      text(169,235,strings.detail||'',14,430,39);
      text(245,274,row.min_weight,14,100,17);text(245,291,row.max_weight,14,100,17);
      const valid=id=>id!=null&&/^\d+$/.test(String(id))&&this.characterDefs.some(d=>d.id===meguTextureKey(id));
      if(valid(row.change))icon(row.change,354,397,58,60);
      if(valid(row.degeneration))icon(row.degeneration,434,397,58,60);
      const showShiny=p.previewShiny&&p.shiny.has(row.id);
      const {key,prefix}=atlas(row.id,showShiny);
      if(this.textures.exists(key)){
        try {
          const r=p.preview=new MeguRenderer(this,{atlasKey:key,framePrefix:prefix,x:394,y:540,depth:51005,shadow:false});
          const frames=Object.values(r.frames).filter(Boolean).map(f=>this.textures.get(key).get(f));
          r.setScale(Math.min(136/Math.max(1,...frames.map(f=>f.width)),136/Math.max(1,...frames.map(f=>f.height))));
          if(p.pose===0)r.playAnimation('standing');else if(p.pose===1||p.pose===2)r.playAnimation('walking',{frameDuration:p.pose===1?180:85});
          else if(p.pose===8)r.playAnimation('sleeping');
          else r.setState(['happy','very_happy','sad','very_sad','worried'][p.pose-3]);
        } catch(e){console.warn('[MEGU] Megupedia preview unavailable',e);}
      }
      if(p.shiny.has(row.id))icon(row.id,539,540,84,84,!showShiny);
    }
    // Keep only the currently visible atlas set; do not touch Home textures.
    for(const key of p.keys)if(!needed.has(key)&&!p.pending.has(key)&&this.textures.exists(key))this.textures.remove(key);
    if(p.pending.size&&!p.waiting){
      p.waiting=true;this.load.once('complete',()=>{
        p.waiting=false;for(const key of p.pending)if(!this.textures.exists(key))p.failed.add(key);p.pending.clear();
        if(this.megupedia===p)this.renderMegupedia();else for(const key of p.keys)if(this.textures.exists(key)&&!this.megupedia?.keys.has(key))this.textures.remove(key);
      });if(!this.load.isLoading())this.load.start();
    }
  },
closeMegupedia() {
    const p=this.megupedia;if(!p)return;this.megupedia=null;
    for(const [event,handler] of [['wheel',p.wheel],['pointerdown',p.down],['pointermove',p.move],['pointerup',p.up],['pointerupoutside',p.up]])if(handler)this.input.off(event,handler);
    p.preview?.destroy();MeguRoomCommon.destroy(p.dynamic);MeguRoomCommon.destroy(p.objects);
    for(const key of p.keys)if(this.textures.exists(key))this.textures.remove(key);
    for(const o of p.disabled||[])if(o.active&&o.input)o.input.enabled=true;
  }
});

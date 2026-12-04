/* Shared text-only modal. Callers own selection persistence and preview behavior. */
window.MeguStringPicker = {
  open(scene, { title, entries, selected = -1, board = true, onSelect, onConfirm, onBack }) {
    const scope = scene.createUiResourceScope();
    const add = object => scope.add(object.setScrollFactor(0));
    const d = 110, top = 95, left = 16, width = 608, height = 462;
    const rowTop = top + 99, rowHeight = 33, visible = 9;
    let first = Math.max(0, Math.min(selected - 2, entries.length - visible));
    const text = (x,y,value,style={}) => add(scene.add.text(x,y,value,{fontFamily:'Arial, sans-serif',fontSize:'24px',color:'#ffffff',...style}).setDepth(d+2));
    const stop = (p,x,y,event) => event?.stopPropagation?.();
    add(scene.add.rectangle(320,CANVAS_H/2,640,CANVAS_H,0x000000,.58).setDepth(d-1).setInteractive()).on('pointerdown',stop);
    if (board) add(scene.add.image(320,top+height/2,'message-board-ui-background').setDisplaySize(width,height).setDepth(d));
    else add(scene.add.rectangle(320,top+height/2,width,height,0x26334b).setStrokeStyle(3,0xffffff).setDepth(d));
    text(320,top+25,title,{fontSize:'30px',color:'#ffff00'}).setOrigin(.5);
    const rows = [];
    const line = y => add(scene.add.rectangle(316,y,556,1,0xffffff).setDepth(d+1));
    line(rowTop);
    for(let i=0;i<visible;i++) {
      const y=rowTop+i*rowHeight;
      const bg=add(scene.add.rectangle(316,y+rowHeight/2,556,rowHeight-1,0xffffff,.001).setDepth(d+1).setInteractive({useHandCursor:true}));
      const label=text(49,y+rowHeight/2,'').setOrigin(0,.5);
      const divider=line(y+rowHeight);
      rows.push({bg,label,divider});
      MeguScrollableMenu.bindRow(scene,scope,bg,{getIndex:()=>first+i,getCount:()=>entries.length,getScroll:()=>first,setScroll:setFirst,visible,rowHeight,onSelect:index=>{selected=index;render();onSelect?.(index);}});
    }
    function render(){ rows.forEach(({bg,label,divider},i)=>{
      const index=first+i, entry=entries[index], exists=!!entry;
      bg.setVisible(exists).setAlpha(exists?1:0); if(exists) bg.setInteractive({useHandCursor:true}); else bg.disableInteractive();
      bg.setFillStyle(index===selected?0xffff00:0xffffff,index===selected?.22:.001);
      label.setVisible(exists).setText(exists?String(entry.label):'').setColor(index===selected?'#ffff00':'#ffffff');
      label.setScale(1); if(label.width>535) label.setScale(535/label.width);
      divider.setVisible(exists);
    }); }
    let scrollbar;
    function setFirst(value){first=Math.max(0,Math.min(Math.max(0,entries.length-visible),value));render();scrollbar?.update();}
    scrollbar=MeguScrollableMenu.createScrollbar(scene,{scope,getCount:()=>entries.length,getIndex:()=>first,setIndex:setFirst,visible,x:598,top:rowTop,height:visible*rowHeight,depth:d+3,wheelBounds:{left:38,right:615,top:rowTop,bottom:rowTop+visible*rowHeight}});
    if(entries.length<=visible) [scrollbar.track,scrollbar.hit,scrollbar.thumb].forEach(o=>{o.setVisible(false);o.disableInteractive();});
    if(!entries.length) text(320,rowTop+45,'No entries available',{fontSize:'20px'}).setOrigin(.5);
    const button=(x,key,callback)=>add(scene.add.image(x,top+height+33,key).setDisplaySize(64,52).setDepth(d+5).setInteractive({useHandCursor:true})).on('pointerdown',(p,lx,ly,event)=>{event?.stopPropagation?.();callback();});
    button(514,'message-board-ok',()=>onConfirm?.(selected));
    button(586,'visit-back-button',()=>onBack?.());
    render();
    return scope;
  }
};

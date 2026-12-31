/* Dedicated Main-scene system. */
Object.assign(Main.prototype, {
initializeLoginBonus() {
    const config = this.cache.json.get('login-bonus');
    const allowed = ['gold', ...MEGU_CONSUMABLE_ITEM_KEYS];
    if (!config || typeof config.campaignId !== 'string' || !config.campaignId ||
        !Array.isArray(config.days) || config.days.length !== 30 ||
        !config.days.every((day, i) => day.day === i + 1 && Array.isArray(day.rewards) && day.rewards.length &&
          day.rewards.every(r => allowed.includes(r.item) && Number.isSafeInteger(r.quantity) && r.quantity > 0 && r.quantity <= 1000000))) {
      console.error('[MEGU] Invalid or missing login_bonus.json; login bonus disabled.');
      return;
    }
    const scene = this;
    const fresh = () => ({campaignId:config.campaignId, claimed:0, lastClaimDay:''});
    const real = () => {
      const s = GAME_ATTRIBUTES.loginBonus;
      if (!s || s.campaignId !== config.campaignId) return fresh();
      return {campaignId:config.campaignId, claimed:Math.max(0,Math.min(30,Math.trunc(Number(s.claimed)||0))), lastClaimDay:/^\d{4}-\d{2}-\d{2}$/.test(s.lastClaimDay) ? s.lastClaimDay : ''};
    };
    const tester = () => typeof meguHasRole === 'function' && meguHasRole('tester');
    const ready = () => typeof meguCloudReady !== 'undefined' && meguCloudReady && !!meguAuthUser;
    const home = () => ready() && scene.canShowItemRewards();
    let simulation = false, offset = 0, test = fresh(), dialog = null, owner = null;
    let checkedOwner = null, checkedDay = null;
    const grant = current => {
      const index = current.claimed >= 30 ? 0 : current.claimed;
      const dayEntry = config.days[index];
      if (!dayEntry) return;
      for (const r of dayEntry.rewards) GAME_ATTRIBUTES[r.item] = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES[r.item]) || 0)) + r.quantity;
      GAME_ATTRIBUTES.loginBonus = { ...current, claimed: index + 1, lastClaimDay: localCalendarDay() };
      showReward(dayEntry); scene.updateGoldHud?.(); scene.updateMedicineHud?.();
    };
    const showReward = (day, preview = false) => {
      scene.queueItemRewards(day.rewards.map(r => ({ key:r.item, quantity:r.quantity })),
        { preview, prefix:`${preview?'TEST — ':''}Login Bonus — Day ${day.day}/30` });
    };
    const date = () => { const d = new Date(); if (simulation) d.setDate(d.getDate()+offset); return localCalendarDay(d); };
    const state = () => simulation ? test : real();
    const eligible = s => !s.lastClaimDay || date() > s.lastClaimDay;
    const button = this.add.text(20, 80, 'LOGIN BONUS', {fontFamily:'Arial',fontSize:'13px',fontStyle:'bold',color:'#ffffff',backgroundColor:'#76506e',padding:{x:8,y:6}}).setDepth(30.2).setInteractive({useHandCursor:true});
    const close = () => { if (dialog) { dialog.close(); dialog.remove(); dialog = null; } };
    const make = (tag, text, parent) => { const e = document.createElement(tag); if (text) e.textContent=text; parent?.appendChild(e); return e; };
    const render = () => {
      if (!dialog) return;
      dialog.replaceChildren();
      const s = state();
      make('h2','30-Day Login Bonus',dialog).style.margin='0 0 8px';
      make('div',`${simulation?'TEST MODE — no real rewards':'Daily rewards'} | ${date()} | ${s.claimed}/30 claimed`,dialog);
      const grid = make('div','',dialog); grid.style.cssText='display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin:12px 0';
      const displayClaimed = s.claimed >= 30 && eligible(s) ? 0 : s.claimed;
      config.days.forEach(day => {
        const claimed = day.day <= displayClaimed, next = day.day === displayClaimed + 1;
        const cell=make('div','',grid); cell.style.cssText=`padding:6px 3px;border:1px solid #bda9b5;border-radius:6px;text-align:center;min-height:60px;background:${claimed?'#d8ead9':next?'#ffe5a5':'#f3edf1'};font-size:11px;overflow-wrap:anywhere`;
        make('strong',`Day ${day.day}`,cell);
        day.rewards.forEach(r=>make('div',`${scene.specialRewardName(r.item)} ×${r.quantity.toLocaleString()}`,cell));
        make('div',claimed?'Claimed':next?(eligible(s)?'Available':'Tomorrow'):'Locked',cell);
      });
      const controls=make('div','',dialog); controls.style.cssText='display:flex;flex-wrap:wrap;gap:6px;justify-content:center';
      const action=(label,fn,disabled=false)=>{const b=make('button',label,controls); b.type='button'; b.disabled=disabled; b.style.cssText='padding:8px;border:1px solid #9b8394;border-radius:6px;cursor:pointer'; b.onclick=fn; return b;};
      action(eligible(s)?'Claim reward':(s.claimed>=30?'Completed':'Already claimed'),()=>{
        if (!ready() || meguAuthUser.id!==owner || (simulation&&!tester())) return close();
        const current=state(); if (!eligible(current)) return render();
        const index = current.claimed >= 30 ? 0 : current.claimed;
        const next={...current,claimed:index+1,lastClaimDay:date()};
        if (!simulation) return;
        test=next; const day=config.days[index]; close(); showReward(day,true);
      },!eligible(s));
      action('Close',close);
      if(tester()) {
        
        if(simulation) {
          action('−1 day',()=>{if(tester()){offset--;render();}});
          action('+1 day',()=>{if(tester()){offset++;render();}});
          action('Reset daily login bonus',()=>{if(tester()){test=fresh();offset=0;render();}});
        }
      }
    };
    button.on('pointerdown',(p,x,y,event)=>{
      event?.stopPropagation?.(); if(!home()||dialog)return;
      if(!tester())return; owner=meguAuthUser.id; if(!simulation || owner!==meguAuthUser.id){offset=0;test=real();} simulation=true;
      dialog=make('dialog','',document.body); dialog.style.cssText='width:min(570px,92vw);max-height:90vh;overflow:auto;box-sizing:border-box;padding:16px;border:2px solid #76506e;border-radius:12px;background:#fffafc;color:#392b36;font:14px Arial,sans-serif;z-index:99999';
      dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
      render(); dialog.showModal();
    });
    const timer=this.time.addEvent({delay:250,loop:true,callback:()=>{
      const available=home(); const visible=available && tester(); button.setVisible(visible); if(button.input)button.input.enabled=visible;
      if(available && !dialog) {
        const today=localCalendarDay(); const uid=meguAuthUser.id;
        if(checkedOwner!==uid || checkedDay!==today) {
          checkedOwner=uid; checkedDay=today; const current=real();
          if(current.claimed<30 && (!current.lastClaimDay || today>current.lastClaimDay)) { grant(current); }
        }
      }
      if(dialog&&(!ready()||meguAuthUser.id!==owner||!visible))close();
      if(visible)button.setText('LOGIN BONUS TEST');
    }});
    this.resetLoginBonusCheck = () => {
      checkedOwner = null;
      checkedDay = null;
    };
    this.events.on('sleep',close); this.events.on('pause',close);
    this.events.once('shutdown',()=>{close();timer.remove();this.events.off('sleep',close);this.events.off('pause',close);});
  }
});

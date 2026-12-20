// Dormant disease engine. No gameplay hooks until hospital/treatment is ready.
// All state is scoped to the supplied pet save, never to a scene or guest.
const MeguDiseases = (() => {
  let config = { enabled: false, max_active: 3, diseases: [] };
  const definitions = () => config.diseases;
  const enabled = () => config.enabled === true;
  const active = save => Array.isArray(save?.diseases) ? save.diseases : [];
  const probability = p => Math.max(0, Math.min(1, Number(p) || 0));
  function configure(data) {
    if (!data || !Array.isArray(data.diseases)) throw new Error('Invalid disease configuration');
    config = data;
  }
  function infect(save, id, now = Date.now()) {
    if (!enabled() || !save || !definitions().some(d => d.id === id)) return false;
    if (Number(save.foodDiseaseProtectionUntil) > now) return false;
    const list = active(save);
    if (list.some(d => d.id === id) || list.length >= config.max_active) return false;
    save.diseases = [...list, { id, infectedAt: now, diagnosed: false }];
    return true;
  }
  function diagnose(save, id) {
    const disease = active(save).find(d => d.id === id);
    if (!enabled() || !disease) return false;
    disease.diagnosed = true;
    return true;
  }
  function cure(save, id) {
    if (!enabled() || !active(save).some(d => d.id === id)) return false;
    save.diseases = active(save).filter(d => d.id !== id);
    return true;
  }
  function roll(save, trigger, context = {}, random = Math.random, now = Date.now()) {
    if (!enabled() || !save) return [];
    const acquired = [];
    for (const d of definitions()) {
      const activity = Object.prototype.hasOwnProperty.call(d.activity_probability || {}, trigger);
      if ((!activity && d.trigger !== trigger) || active(save).some(a => a.id === d.id)) continue;
      if (context.inDaycare && (trigger !== 'hour' || d.daycare_probability == null)) continue;
      let p = d.probability;
      if (!activity && d.hygiene_risk) p = d.hygiene_risk.find(r => Number(context.hygiene) < r.below)?.probability ?? 0;
      if (!activity && d.min_satiety_after != null && !(context.satietyFraction >= d.min_satiety_after)) continue;
      if (!activity && d.min_daily_sessions != null && !(context.dailySessions >= d.min_daily_sessions)) continue;
      if (activity) p = d.activity_probability[trigger];
      if (context.inDaycare) p = d.daycare_probability;
      if (random() < probability(p) && infect(save, d.id, now)) acquired.push(d.id);
    }
    return acquired;
  }
  // Call once per completed match with a stable unique match ID.
  function rollActivity(save, activity, matchId, random = Math.random, now = Date.now()) {
    if (!enabled() || !save || !['sumo', 'jockey'].includes(activity) || typeof matchId !== 'string' || !matchId) return [];
    const previous = save.diseaseActivityRolls || {};
    const key = `${activity}:${matchId}`;
    if (Object.prototype.hasOwnProperty.call(previous, key)) return [];
    save.diseaseActivityRolls = { ...previous, [key]: true };
    return roll(save, activity, {}, random, now);
  }
  // Process each completed hour of a continuous stay once, including offline time.
  // Caller must supply actual enrollment and end time (clamped to pass-out/exit).
  function recoverOnsen(save, enteredAt, now = Date.now(), random = Math.random) {
    if (!enabled() || !save || !Number.isFinite(enteredAt) || enteredAt <= 0 || !Number.isFinite(now) || now < enteredAt) return [];
    const hourMs = 3600000;
    const hours = Math.floor((now - enteredAt) / hourMs);
    const progress = save.diseaseOnsenRecovery;
    if (progress && progress.enteredAt > enteredAt) return [];
    const done = progress?.enteredAt === enteredAt ? progress.hours : 0;
    if (hours <= done) return [];
    const cured = [];
    for (const d of definitions()) {
      const infection = active(save).find(a => a.id === d.id);
      const r = d.onsen_recovery;
      if (!infection || !r) continue;
      const first = Math.max(done + 1, 1, Math.floor((infection.infectedAt - enteredAt) / hourMs) + 1);
      for (let h = first; h <= hours; h++) {
        const p = Math.min(r.hourly_cap, r.hourly_start + (h - 1) * r.hourly_increment);
        if (random() < probability(p) && cure(save, d.id)) { cured.push(d.id); break; }
      }
    }
    save.diseaseOnsenRecovery = { enteredAt, hours };
    return cured;
  }
  // Resolve only ordinary idle poses; explicit actions and emotions remain intact.
  function resolvePose(save, pose) {
    return enabled() && pose === 'idle' && active(save).some(a => definitions().some(d => d.id === a.id))
      ? 'sad' : pose;
  }
  function effects(save) {
    const result = { movement_speed: 1, food_friendship: 1, satiety_decay: 1, hygiene_decay: 1, athletic_stats: 1, block_gym: false };
    if (!enabled()) return result;
    for (const d of definitions()) {
      if (!active(save).some(a => a.id === d.id)) continue;
      for (const [key, value] of Object.entries(d.effects || {})) {
        if (!(key in result)) continue;
        if (typeof result[key] === 'boolean') result[key] ||= value === true;
        else if (Number.isFinite(value) && value >= 0) result[key] *= value;
      }
    }
    return result;
  }
  return Object.freeze({ configure, enabled, active, infect, diagnose, cure, roll, rollActivity, recoverOnsen, effects, resolvePose });
})();

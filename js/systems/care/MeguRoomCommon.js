/* Shared room primitives; room-specific state and gameplay remain with their owners. */
window.MeguRoomCommon = {
  track(objects) { return object => { objects.push(object); return object; }; },
  destroy(objects) { (objects || []).forEach(object => { if (object?.active) object.destroy(); }); },
  navigation(scene, enabled, includeOptions = false) {
    const buttons = [scene.careMenuButton, scene.outingMenuButton, scene.storeMenuButton, scene.meguMenuButton];
    if (includeOptions) buttons.push(scene.optionsMenuButton);
    buttons.forEach(button => { if (button?.input) button.input.enabled = enabled; });
  },
  silence(scene) {
    if (scene.meguMessageTimer) { scene.meguMessageTimer.remove(false); scene.meguMessageTimer = null; }
    if (scene.meguMessageContainer?.active) scene.meguMessageContainer.destroy(true);
    scene.meguMessageContainer = null;
    (scene.meguVoiceSounds || []).forEach(sound => { if (sound?.isPlaying) sound.stop(); });
    scene.currentMeguVoiceKey = '';
  },
  background(scene, key, color, depth = 50000) {
    const object = scene.textures.exists(key)
      ? scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(640, 640)
      : scene.add.rectangle(320, 320, 640, 640, color);
    object.setDepth(depth).setScrollFactor(0).setInteractive({useHandCursor:false});
    object.on('pointerdown', (p,x,y,event) => event?.stopPropagation?.());
    return object;
  },
  idle(renderer, x, y, flip, depth, shadowDepth) {
    renderer.setState(MeguRenderer.STATES.STANDING_1);
    renderer.setPosition(x,y);
    renderer.setFlipX(flip);
    renderer.setRotation(0);
    renderer.setVisible(true);
    renderer.setDepth(depth, shadowDepth);
  },
  fadeOut(camera, duration, callback) {
    if (!camera) { callback(); return; }
    camera.once('camerafadeoutcomplete', callback);
    camera.fadeOut(duration,0,0,0);
  },
  openProfile() {
    const screen = document.getElementById('megu-namechange-screen');
    const owner = document.getElementById('megu-new-username');
    const pet = document.getElementById('megu-new-petname');
    const personal = document.getElementById('megu-new-personal-message');
    const message = document.getElementById('megu-namechange-message');
    if (!screen || !owner || !pet || !personal || !message) return;
    owner.value = String(GAME_ATTRIBUTES.userName || '');
    pet.value = String(GAME_ATTRIBUTES.petName || '');
    personal.value = String(GAME_ATTRIBUTES.personalMessage || '');
    message.textContent = ''; screen.hidden = false; owner.focus();
  }
};

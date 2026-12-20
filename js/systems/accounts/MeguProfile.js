/* Profile editor and persistence. */
Object.assign(Main.prototype, {
openNameChangeUi() {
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
});
function closeMeguNameChangeUi() {
  const screen = document.getElementById('megu-namechange-screen');
  if (screen) screen.hidden = true;
}
async function confirmMeguNameChange() {
  const userInput = document.getElementById('megu-new-username');
  const petInput = document.getElementById('megu-new-petname');
  const personalMessageInput = document.getElementById('megu-new-personal-message');
  const message = document.getElementById('megu-namechange-message');
  const confirm = document.getElementById('megu-namechange-confirm');
  const username = String(userInput?.value || '').trim();
  const petName = String(petInput?.value || '').trim();
  const personalMessage = String(personalMessageInput?.value || '').trim();
  if (!username || !petName) { message.textContent = 'Please enter both names.'; return; }
  if (username.length > 24 || petName.length > 32 || personalMessage.length > 120) { message.textContent = 'One or more entries are too long.'; return; }
  if (!meguAuthUser || !meguCloudReady) { message.textContent = 'Please log in first.'; return; }
  confirm.disabled = true;
  message.style.color = '#667085';
  message.textContent = 'Saving…';
  const oldUsername = GAME_ATTRIBUTES.userName;
  const oldPetName = GAME_ATTRIBUTES.petName;
  const oldPersonalMessage = GAME_ATTRIBUTES.personalMessage;
  try {
    // Display names are game profile data. The Supabase auth user ID and
    // username-derived login email are deliberately never changed here.
    GAME_ATTRIBUTES.userName = username;
    GAME_ATTRIBUTES.petName = petName;
    GAME_ATTRIBUTES.personalMessage = personalMessage;
    persistGameAttributes();
    const scene = window.game?.scene?.getScene('Main');
    if (scene && scene.scene.isActive()) {
      scene.updateGameAttributeDisplay?.();
      scene.fitFooterNameText?.(scene.ownerNameText, username);
      scene.fitFooterNameText?.(scene.petNameText, petName);
    }
    const accountLabel = document.getElementById('megu-account-label');
    if (accountLabel) accountLabel.textContent = `Owner: ${username}`;
    // Persist editable display names in the game profile only. The login name,
    // auth email, and Supabase user ID remain unchanged.
    await saveMeguCloudData();
    message.style.color = '#34734a';
    message.textContent = 'Names updated.';
    closeMeguNameChangeUi();
  } catch (error) {
    GAME_ATTRIBUTES.userName = oldUsername;
    GAME_ATTRIBUTES.petName = oldPetName;
    GAME_ATTRIBUTES.personalMessage = oldPersonalMessage;
    persistGameAttributes();
    const scene = window.game?.scene?.getScene('Main');
    if (scene && scene.scene.isActive()) {
      scene.updateGameAttributeDisplay?.();
      scene.fitFooterNameText?.(scene.ownerNameText, String(oldUsername || ''));
      scene.fitFooterNameText?.(scene.petNameText, String(oldPetName || ''));
    }
    const accountLabel = document.getElementById('megu-account-label');
    if (accountLabel) accountLabel.textContent = `Owner: ${oldUsername || ''}`;
    message.style.color = '#a13b32';
    message.textContent = `Could not save names: ${error.message || error}`;
  } finally {
    confirm.disabled = false;
  }
}
document.getElementById('megu-namechange-cancel')?.addEventListener('click', closeMeguNameChangeUi);
document.getElementById('megu-namechange-confirm')?.addEventListener('click', confirmMeguNameChange);
document.getElementById('megu-namechange-screen')?.addEventListener('click', event => {
  if (event.target?.id === 'megu-namechange-screen') closeMeguNameChangeUi();
});


/* Dedicated Main-scene system. */
Object.assign(Main.prototype, {
toggleSpecialStore() {
      this.toggleFurn(true, false, false, true);
    },
purchaseSelectedSpecialItem() {
      const item = (this.furnitureMenuDefs || [])[this.fSel];
      if (!item || !this.specialStoreMode) return;
      const price = Math.max(0, Math.trunc(Number(item.price) || 0));
      const gold = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES.gold) || 0));
      if (gold < price) {
        if (this.fNoResultsLabel) this.fNoResultsLabel.setText('Not enough gold.').setVisible(true);
        return;
      }
      const inventoryKey = String(item.itemName || '');
      if (!inventoryKey) return;
      GAME_ATTRIBUTES[inventoryKey] = Math.max(0, Math.trunc(Number(GAME_ATTRIBUTES[inventoryKey]) || 0)) + 1;
      this.changeGold(-price);
      save();
      this.toggleFurn(false);
      this.closeFooterMenu();
    },
requestSpecialStoreIcons(items) {
      const pending = (items || []).filter(item => item && !this.textures.exists(item.iconKey) && !this.specialStoreIconPending.has(item.iconKey));
      if (!pending.length) return;
      pending.forEach(item => {
        this.specialStoreIconPending.add(item.iconKey);
        this.load.image(item.iconKey, item.iconPath);
        this.load.once(`filecomplete-image-${item.iconKey}`, () => {
          this.load.off('loaderror', onIconError);
          this.specialStoreIconPending.delete(item.iconKey);
          if (this.fOpen && this.specialStoreMode) this.updateFurnitureMenu();
        });
        const onIconError = file => {
          if (!file || file.key !== item.iconKey) return;
          this.load.off('loaderror', onIconError);
          this.specialStoreIconPending.delete(item.iconKey);
          console.error(`[MEGU] Failed to load special-store icon: ${item.iconPath}`);
        };
        this.load.on('loaderror', onIconError);
      });
      if (!this.load.isLoading()) this.load.start();
    }
});

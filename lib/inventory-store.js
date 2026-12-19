const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

class InventoryStore {
  constructor(filePath = path.join(__dirname, '..', 'data', 'items.json')) {
    this.filePath = filePath;
    this.mutationQueue = Promise.resolve();
  }

  async list() {
    return this.readItems();
  }

  async find(id) {
    const items = await this.readItems();
    return items.find((item) => item.id === id) || null;
  }

  create(attributes) {
    return this.mutate(async () => {
      const items = await this.readItems();
      const item = { id: randomUUID(), ...attributes };
      items.push(item);
      await this.writeItems(items);
      return item;
    });
  }

  update(id, attributes) {
    return this.mutate(async () => {
      const items = await this.readItems();
      const index = items.findIndex((item) => item.id === id);
      if (index === -1) return null;

      items[index] = { id, ...attributes };
      await this.writeItems(items);
      return items[index];
    });
  }

  remove(id) {
    return this.mutate(async () => {
      const items = await this.readItems();
      const index = items.findIndex((item) => item.id === id);
      if (index === -1) return null;

      const [removed] = items.splice(index, 1);
      await this.writeItems(items);
      return removed;
    });
  }

  async readItems() {
    try {
      const contents = await fs.readFile(this.filePath, 'utf8');
      const items = JSON.parse(contents);
      if (!Array.isArray(items)) {
        throw new Error('Inventory data must contain a JSON array.');
      }
      return items;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;

      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      try {
        await fs.writeFile(this.filePath, '[]\n', { flag: 'wx' });
      } catch (createError) {
        if (createError.code !== 'EEXIST') throw createError;
      }
      return [];
    }
  }

  async writeItems(items) {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const temporaryPath = `${this.filePath}.${randomUUID()}.tmp`;
    await fs.writeFile(temporaryPath, `${JSON.stringify(items, null, 2)}\n`, { flag: 'wx' });
    await fs.rename(temporaryPath, this.filePath);
  }

  mutate(operation) {
    const result = this.mutationQueue.then(operation);
    this.mutationQueue = result.then(() => undefined, () => undefined);
    return result;
  }
}

module.exports = InventoryStore;

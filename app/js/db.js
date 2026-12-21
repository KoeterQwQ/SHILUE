const DB_NAME = 'shilue-local-library';
const DB_VERSION = 1;
const STORES = ['books', 'images', 'originals'];

let dbPromise = null;

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('books')) {
        db.createObjectStore('books', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('images')) {
        const images = db.createObjectStore('images', { keyPath: 'id' });
        images.createIndex('bookId', 'bookId', { unique: false });
        images.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('originals')) {
        db.createObjectStore('originals');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error('无法打开本地数据库'));
    request.onblocked = () => reject(new Error('本地数据库被占用，请关闭其他拾略页面后重试'));
  });
  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('读取本地数据失败'));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('写入本地数据失败'));
    tx.onabort = () => reject(tx.error || new Error('写入本地数据已取消'));
  });
}

async function withTransaction(storeNames, mode, work) {
  const db = await openDatabase();
  const tx = db.transaction(storeNames, mode);
  const done = transactionDone(tx);
  const result = await work(tx);
  await done;
  return result;
}

export async function getAllBooks() {
  return withTransaction(['books'], 'readonly', (tx) => requestResult(tx.objectStore('books').getAll()));
}

export async function getAllImages() {
  return withTransaction(['images'], 'readonly', (tx) => requestResult(tx.objectStore('images').getAll()));
}

export async function putBook(book) {
  return withTransaction(['books'], 'readwrite', (tx) => {
    tx.objectStore('books').put(book);
    return book;
  });
}

export async function putBookPatch(id, patch) {
  return withTransaction(['books'], 'readwrite', async (tx) => {
    const store = tx.objectStore('books');
    const current = await requestResult(store.get(id));
    if (!current) throw new Error('攻略册不存在');
    const next = { ...current, ...patch };
    store.put(next);
    return next;
  });
}

export async function saveImages(images, originals) {
  return withTransaction(['images', 'originals'], 'readwrite', (tx) => {
    const imageStore = tx.objectStore('images');
    const originalStore = tx.objectStore('originals');
    images.forEach((image) => imageStore.put(image));
    originals.forEach(({ id, blob }) => originalStore.put(blob, id));
  });
}

export async function putOriginal(id, blob) {
  return withTransaction(['originals'], 'readwrite', (tx) => {
    tx.objectStore('originals').put(blob, id);
  });
}

export async function deleteOriginals(ids) {
  if (!ids.length) return;
  return withTransaction(['originals'], 'readwrite', (tx) => {
    const store = tx.objectStore('originals');
    ids.forEach((id) => store.delete(id));
  });
}

export async function patchImages(patches) {
  return withTransaction(['images'], 'readwrite', async (tx) => {
    const store = tx.objectStore('images');
    for (const patch of patches) {
      const current = await requestResult(store.get(patch.id));
      if (current) store.put({ ...current, ...patch });
    }
  });
}

export async function getImagesWithOriginals(ids) {
  if (!ids.length) return { images: [], originals: [] };
  return withTransaction(['images', 'originals'], 'readonly', async (tx) => {
    const imageStore = tx.objectStore('images');
    const originalStore = tx.objectStore('originals');
    const entries = await Promise.all(ids.map(async (id) => {
      const [image, blob] = await Promise.all([
        requestResult(imageStore.get(id)),
        requestResult(originalStore.get(id)),
      ]);
      return { image, blob };
    }));
    return {
      images: entries.filter((entry) => entry.image).map((entry) => entry.image),
      originals: entries.filter((entry) => entry.blob).map((entry) => ({ id: entry.image.id, blob: entry.blob })),
    };
  });
}

export async function getOriginal(id) {
  return withTransaction(['originals'], 'readonly', (tx) => requestResult(tx.objectStore('originals').get(id)));
}

export async function deleteImageRecords(ids) {
  if (!ids.length) return;
  return withTransaction(['images', 'originals'], 'readwrite', (tx) => {
    const imageStore = tx.objectStore('images');
    const originalStore = tx.objectStore('originals');
    ids.forEach((id) => {
      imageStore.delete(id);
      originalStore.delete(id);
    });
  });
}

export async function putImageRecord(image, blob) {
  return saveImages([image], [{ id: image.id, blob }]);
}

export async function deleteImagesByBook(bookId) {
  return withTransaction(['images', 'originals'], 'readwrite', async (tx) => {
    const imageStore = tx.objectStore('images');
    const originalStore = tx.objectStore('originals');
    const images = await requestResult(imageStore.index('bookId').getAll(bookId));
    images.forEach((image) => {
      imageStore.delete(image.id);
      originalStore.delete(image.id);
    });
    return images;
  });
}

export async function deleteBooksCascade(bookIds) {
  const ids = Array.from(new Set(bookIds || [])).filter(Boolean);
  if (!ids.length) return { images: [] };
  return withTransaction(['books', 'images', 'originals'], 'readwrite', async (tx) => {
    const bookStore = tx.objectStore('books');
    const imageStore = tx.objectStore('images');
    const originalStore = tx.objectStore('originals');
    const removedImages = [];
    for (const bookId of ids) {
      const images = await requestResult(imageStore.index('bookId').getAll(bookId));
      images.forEach((image) => {
        removedImages.push(image);
        imageStore.delete(image.id);
        originalStore.delete(image.id);
      });
      bookStore.delete(bookId);
    }
    return { images: removedImages };
  });
}

export async function replaceImageOrders(bookId, orderedIds, updatedAt) {
  return withTransaction(['images', 'books'], 'readwrite', async (tx) => {
    const imageStore = tx.objectStore('images');
    const bookStore = tx.objectStore('books');
    for (let index = 0; index < orderedIds.length; index += 1) {
      const image = await requestResult(imageStore.get(orderedIds[index]));
      if (image && image.bookId === bookId) {
        imageStore.put({ ...image, order: index });
      }
    }
    const book = await requestResult(bookStore.get(bookId));
    if (book) bookStore.put({ ...book, updatedAt });
  });
}

export async function clearAllData() {
  return withTransaction(STORES, 'readwrite', (tx) => {
    STORES.forEach((name) => tx.objectStore(name).clear());
  });
}

export async function getStorageEstimate() {
  try {
    if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate();
  } catch (error) {
    // A storage estimate is a nice-to-have; the metadata total remains authoritative.
  }
  return null;
}

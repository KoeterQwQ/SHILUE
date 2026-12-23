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

async function withTransaction(storeNames, mode, work, options) {
  const db = await openDatabase();
  const tx = db.transaction(storeNames, mode, options);
  const done = transactionDone(tx);
  try {
    const result = await work(tx);
    await done;
    return result;
  } catch (error) {
    // An exception in JS does not automatically roll back queued IDB writes.
    try { tx.abort(); } catch { /* already aborted or complete */ }
    await done.catch(() => {});
    throw error;
  }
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

// Commit original bytes, thumbnails and covers together. Imports call this once
// per file so memory usage doesn't grow with the total size of the selection.
export async function addImages(images, originals, { newBooks = [], covers = new Map() } = {}) {
  return withTransaction(STORES, 'readwrite', async (tx) => {
    const books = tx.objectStore('books');
    newBooks.forEach((book) => books.add(book));
    images.forEach((image) => tx.objectStore('images').add(image));
    originals.forEach(({ id, blob }) => tx.objectStore('originals').add(blob, id));
    const updated = new Map();
    for (const bookId of new Set(images.map((image) => image.bookId))) {
      const book = await requestResult(books.get(bookId));
      if (!book) throw new Error('攻略册不存在');
      if (covers.has(bookId)) {
        book.coverId = covers.get(bookId);
        book.updatedAt = Date.now();
        books.put(book);
      }
      updated.set(bookId, book);
    }
    return updated;
  }, { durability: 'strict' });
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

export async function removeImages(ids) {
  return withTransaction(STORES, 'readwrite', async (tx) => {
    const books = tx.objectStore('books');
    const images = tx.objectStore('images');
    const originals = tx.objectStore('originals');
    const entries = await Promise.all([...new Set(ids)].map(async (id) => {
      const [image, blob] = await Promise.all([requestResult(images.get(id)), requestResult(originals.get(id))]);
      return { image, blob };
    }));
    const removed = entries.filter(({ image }) => image);
    for (const { image } of removed) {
      images.delete(image.id);
      originals.delete(image.id);
    }
    const booksBefore = new Map();
    const updated = new Map();
    for (const bookId of new Set(removed.map(({ image }) => image.bookId))) {
      const book = await requestResult(books.get(bookId));
      if (!book) throw new Error('攻略册不存在');
      booksBefore.set(bookId, book);
      const remaining = await requestResult(images.index('bookId').getAll(bookId));
      const cover = remaining.find((item) => item.id === book.coverId)
        || remaining.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)[0];
      const next = { ...book, coverId: cover?.id || null, updatedAt: Date.now() };
      books.put(next);
      updated.set(bookId, next);
    }
    return {
      images: removed.map(({ image }) => image),
      originals: removed.filter(({ blob }) => blob).map(({ image, blob }) => ({ id: image.id, blob })),
      booksBefore, updated,
    };
  });
}

export async function getOriginal(id) {
  return withTransaction(['originals'], 'readonly', (tx) => requestResult(tx.objectStore('originals').get(id)));
}

// A demo book may also contain user imports. Keep those records and their
// originals, and free the sample book ID for future demo installations.
export async function removeDemoBooks(replacements) {
  return withTransaction(STORES, 'readwrite', async (tx) => {
    const books = tx.objectStore('books');
    const images = tx.objectStore('images');
    const originals = tx.objectStore('originals');
    const savedBooks = [];
    const savedImages = [];
    for (const [bookId, newId] of replacements) {
      const book = await requestResult(books.get(bookId));
      if (!book?.isDemo) throw new Error('示例攻略册已变更');
      const entries = await requestResult(images.index('bookId').getAll(bookId));
      const personal = entries.filter((image) => !image.isDemo);
      for (const image of entries) {
        if (image.isDemo) {
          images.delete(image.id);
          originals.delete(image.id);
        } else {
          const next = { ...image, bookId: newId };
          images.put(next);
          savedImages.push(next);
        }
      }
      if (personal.length) {
        const cover = personal.find((image) => image.id === book.coverId)
          || personal.sort((a, b) => a.order - b.order)[0];
        const next = { ...book, id: newId, isDemo: false, coverId: cover.id };
        books.add(next);
        savedBooks.push(next);
      }
      books.delete(bookId);
    }
    return { savedBooks, savedImages };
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

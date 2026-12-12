const databaseName = "upa-central-indicators";
const storeName = "workbooks";
let databasePromise;

function openDatabase() {
  if (!("indexedDB" in window)) {
    return Promise.reject(
      new Error("Este navegador não oferece armazenamento local de planilhas."),
    );
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(databaseName, 1);

      request.onupgradeneeded = () => {
        request.result.createObjectStore(storeName, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error || new Error("Não foi possível abrir o armazenamento."));
      };
      request.onblocked = () => {
        databasePromise = undefined;
        reject(new Error("Feche outras abas do portal e tente novamente."));
      };
    });
  }

  return databasePromise;
}

function runTransaction(mode, operation) {
  return openDatabase().then(
    (database) =>
      new Promise((resolve, reject) => {
        const transaction = database.transaction(storeName, mode);
        const request = operation(transaction.objectStore(storeName));
        let result;

        request.onsuccess = () => {
          result = request.result;
        };
        request.onerror = () =>
          reject(request.error || new Error("Falha ao acessar as planilhas."));
        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => {
          reject(transaction.error || new Error("Falha ao gravar as planilhas."));
        };
        transaction.onabort = () => {
          reject(transaction.error || new Error("A operação foi cancelada."));
        };
      }),
  );
}

export function getIndicatorWorkbooks() {
  return runTransaction("readonly", (store) => store.getAll());
}

export function saveIndicatorWorkbook(workbook) {
  return runTransaction("readwrite", (store) => store.put(workbook));
}

export function deleteIndicatorWorkbook(id) {
  return runTransaction("readwrite", (store) => store.delete(id));
}

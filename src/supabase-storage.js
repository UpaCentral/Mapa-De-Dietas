import { supabase, systemTables } from "./supabase";

const storagePrefix = (systemId) => `upa:${systemId}:`;

const previousStorageKeys = {
  cabecalho: ["cabPacienteMaoAmigaFinal"],
  dietas: [],
  processo: ["saeConfig", "saeEdicoes", "saeOcultos", "saeCampos"],
  sae: ["saeConfig", "saeEdicoes", "saeOcultos", "saeCampos"],
};
const settingsSystems = new Set(["processo", "sae"]);
const settingsKeys = ["saeConfig", "saeEdicoes", "saeOcultos", "saeCampos"];

function clinicalSettingsError(error) {
  const message = typeof error?.message === "string" ? error.message : "";
  if (
    error?.code === "PGRST205" ||
    (/upa_clinical_settings/i.test(message) &&
      /(schema cache|could not find the table|does not exist)/i.test(message))
  ) {
    return new Error(
      "A tabela de configurações clínicas ainda não está disponível no Supabase. " +
        "No SQL Editor do projeto, execute supabase/clinical-settings.sql depois " +
        "de schema.sql e profile-management.sql. Se já executou o script, " +
        "confirme que terminou sem erro e atualize o cache da API com " +
        "NOTIFY pgrst, 'reload schema';",
    );
  }
  return error;
}

function splitClinicalState(systemId, state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    throw new Error("Os dados recebidos do Supabase têm um formato inválido.");
  }

  if (!settingsSystems.has(systemId)) {
    return { sharedState: state, settingsState: null };
  }

  const sharedState = {};
  const settingsState = {};
  Object.entries(state).forEach(([key, value]) => {
    if (settingsKeys.includes(key)) settingsState[key] = value;
    else sharedState[key] = value;
  });
  return { sharedState, settingsState };
}

function validateSettingsPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("As configurações recebidas do Supabase têm um formato inválido.");
  }
  const entries = Object.entries(payload);
  if (
    entries.some(
      ([key, value]) => !settingsKeys.includes(key) || typeof value !== "string",
    )
  ) {
    throw new Error("As configurações recebidas do Supabase são inválidas.");
  }
  return payload;
}

function readLocalState(systemId) {
  const prefix = storagePrefix(systemId);
  const state = {};

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(prefix)) {
      state[key.slice(prefix.length)] = localStorage.getItem(key);
    }
  }

  return state;
}

function applyLocalState(systemId, state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    throw new Error("Os dados recebidos do Supabase têm um formato inválido.");
  }

  const entries = Object.entries(state);
  if (entries.some(([, value]) => typeof value !== "string")) {
    throw new Error("Os dados do sistema estão inválidos no Supabase.");
  }

  const prefix = storagePrefix(systemId);
  const existingKeys = [];

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(prefix)) existingKeys.push(key);
  }

  existingKeys.forEach((key) => localStorage.removeItem(key));

  entries.forEach(([key, value]) => {
    localStorage.setItem(`${prefix}${key}`, value);
  });
}

async function saveSystemState(
  systemId,
  userId,
  isPrimaryAdmin,
  state = readLocalState(systemId),
) {
  const table = systemTables[systemId];
  if (!table || !supabase) {
    throw new Error("A integração com o Supabase não está configurada.");
  }
  const { sharedState, settingsState } = splitClinicalState(systemId, state);

  const { error } = await supabase.from(table).upsert(
    {
      id: "shared",
      payload: sharedState,
      updated_at: new Date().toISOString(),
      updated_by: userId,
    },
    { onConflict: "id" },
  );

  if (error) throw error;

  if (settingsState && isPrimaryAdmin) {
    const { error: settingsError } = await supabase
      .from("upa_clinical_settings")
      .upsert(
        {
          system_id: systemId,
          payload: settingsState,
          updated_at: new Date().toISOString(),
          updated_by: userId,
        },
        { onConflict: "system_id" },
      );
    if (settingsError) throw clinicalSettingsError(settingsError);
  }
}

export async function loadSystemState(systemId, userId, isPrimaryAdmin = false) {
  const table = systemTables[systemId];
  if (!table || !supabase) {
    throw new Error("A integração com o Supabase não está configurada.");
  }

  const { data, error } = await supabase
    .from(table)
    .select("payload")
    .eq("id", "shared")
    .maybeSingle();

  if (error) throw error;

  let state = {};
  if (data) {
    state = splitClinicalState(systemId, data.payload).sharedState;
  } else {
    const oldKeys = previousStorageKeys[systemId] || [];
    const previousState = Object.fromEntries(
      oldKeys
        .map((key) => [key, localStorage.getItem(key)])
        .filter(([, value]) => value !== null),
    );
    const stateToMigrate = { ...readLocalState(systemId), ...previousState };
    if (Object.keys(stateToMigrate).length > 0) {
      state = splitClinicalState(systemId, stateToMigrate).sharedState;
      await saveSystemState(systemId, userId, isPrimaryAdmin, stateToMigrate);
    }
  }

  if (settingsSystems.has(systemId)) {
    const { data: settingsData, error: settingsError } = await supabase
      .from("upa_clinical_settings")
      .select("payload")
      .eq("system_id", systemId)
      .maybeSingle();
    if (settingsError) throw clinicalSettingsError(settingsError);
    if (settingsData) {
      Object.assign(state, validateSettingsPayload(settingsData.payload));
    }
  }

  applyLocalState(systemId, state);
}

export function saveLoadedSystemState(systemId, userId, isPrimaryAdmin = false) {
  return saveSystemState(systemId, userId, isPrimaryAdmin);
}

export function getSystemStoragePrefix(systemId) {
  return storagePrefix(systemId);
}

export function clearSystemStorageCache() {
  const prefixes = Object.keys(systemTables).map(storagePrefix);
  const keysToRemove = [];

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach((key) => localStorage.removeItem(key));
}

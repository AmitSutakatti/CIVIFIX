import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'civicfix.complaintDraft.v1';

const emptyDraft = {
  categoryId: '',
  categoryName: '',
  group: '',
  routingType: '',
  title: '',
  description: '',
  additionalInfo: '',
  latitude: null,
  longitude: null,
  address: null,
  images: [],
};

let draft = { ...emptyDraft };
const listeners = new Set();
let hydrationPromise;
let storageQueue = Promise.resolve();

function emit() {
  listeners.forEach((listener) => listener());
}

export function getComplaintDraft() {
  return draft;
}

export function hydrateComplaintDraft() {
  if (!hydrationPromise) {
    hydrationPromise = AsyncStorage.getItem(STORAGE_KEY)
      .then((serialized) => {
        if (!serialized) return;

        const saved = JSON.parse(serialized);
        if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
          throw new Error('Saved complaint draft has an invalid format.');
        }

        draft = {
          ...emptyDraft,
          ...saved,
          images: Array.isArray(saved.images) ? saved.images : [],
        };
        emit();
      })
      .finally(() => {
        emit();
      });
  }

  return hydrationPromise.then(() => draft);
}

function enqueueStorageOperation(operation, errorMessage) {
  storageQueue = storageQueue
    .catch(() => {})
    .then(operation)
    .catch((error) => {
      console.error(errorMessage, error);
    });
}

export function updateComplaintDraft(partial) {
  draft = { ...draft, ...partial };
  emit();
  enqueueStorageOperation(
    () => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(draft)),
    '[Complaint draft] Could not save the local draft'
  );
  return draft;
}

export function resetComplaintDraft() {
  draft = { ...emptyDraft, images: [] };
  emit();
  enqueueStorageOperation(
    () => AsyncStorage.removeItem(STORAGE_KEY),
    '[Complaint draft] Could not clear the local draft'
  );
  return draft;
}

export function useComplaintDraft() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getComplaintDraft,
    getComplaintDraft
  );
}

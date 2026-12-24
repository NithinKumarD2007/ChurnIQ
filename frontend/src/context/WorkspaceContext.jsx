import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getBulkUploadResults, listBulkUploads } from '../services/predictionService';
import { useAuth } from './AuthContext';

const WorkspaceContext = createContext(null);

const STORAGE_SOURCE_KEY = 'churniq_workspace_source';
const STORAGE_UPLOAD_ID_KEY = 'churniq_workspace_upload_id';
const STORAGE_BULK_RESULTS_KEY = 'churniq_latest_bulk_results';

function readStorage(key, fallback = null) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null || value === undefined) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const [source, setSourceState] = useState(() => readStorage(STORAGE_SOURCE_KEY, 'latest'));
  const [uploadId, setUploadIdState] = useState(() => readStorage(STORAGE_UPLOAD_ID_KEY, null));
  const [batches, setBatches] = useState([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [bulkResults, setBulkResultsState] = useState(() => readStorage(STORAGE_BULK_RESULTS_KEY, null));

  const setWorkspaceSelection = useCallback((nextSource, nextUploadId = null) => {
    setSourceState(nextSource);
    setUploadIdState(nextUploadId);
    writeStorage(STORAGE_SOURCE_KEY, nextSource);
    writeStorage(STORAGE_UPLOAD_ID_KEY, nextUploadId);
  }, []);

  const setBulkResults = useCallback((nextResults) => {
    setBulkResultsState(nextResults);
    writeStorage(STORAGE_BULK_RESULTS_KEY, nextResults);
  }, []);

  const refreshBatches = useCallback(async () => {
    setBatchesLoading(true);
    try {
      const list = await listBulkUploads();
      const items = Array.isArray(list) ? list : [];
      setBatches(items);
      return items;
    } catch {
      setBatches([]);
      return [];
    } finally {
      setBatchesLoading(false);
    }
  }, []);

  const registerBulkUploadResult = useCallback(
    async (response) => {
      setBulkResults(response);
      const newId = response?.bulk_upload_id || null;
      if (newId) {
        setWorkspaceSelection('batch', String(newId));
      } else {
        setWorkspaceSelection('latest', null);
      }
      await refreshBatches();
    },
    [refreshBatches, setBulkResults, setWorkspaceSelection]
  );

  const restoreLatestBatch = useCallback(async () => {
    if (bulkResults) return bulkResults;
    const list = await refreshBatches();
    if (!list.length) return null;
    try {
      const latest = await getBulkUploadResults(list[0].id);
      setBulkResults(latest);
      return latest;
    } catch {
      return null;
    }
  }, [bulkResults, refreshBatches, setBulkResults]);

  useEffect(() => {
    refreshBatches();
  }, [refreshBatches, user?.id]);

  const queryParams = useMemo(() => {
    if (source === 'batch' && uploadId) {
      return { source: 'batch', upload_id: uploadId };
    }
    return { source: source || 'latest' };
  }, [source, uploadId]);

  const value = useMemo(
    () => ({
      source,
      uploadId,
      batches,
      batchesLoading,
      bulkResults,
      queryParams,
      setWorkspaceSelection,
      setBulkResults,
      refreshBatches,
      registerBulkUploadResult,
      restoreLatestBatch,
    }),
    [
      source,
      uploadId,
      batches,
      batchesLoading,
      bulkResults,
      queryParams,
      setWorkspaceSelection,
      setBulkResults,
      refreshBatches,
      registerBulkUploadResult,
      restoreLatestBatch,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return ctx;
}

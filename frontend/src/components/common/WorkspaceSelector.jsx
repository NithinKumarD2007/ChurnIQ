import { useWorkspace } from '../../context/WorkspaceContext';

export default function WorkspaceSelector() {
  const { source, uploadId, batches, setWorkspaceSelection } = useWorkspace();

  const selectValue =
    source === 'batch' && uploadId ? `batch:${uploadId}` : source || 'latest';

  function handleChange(event) {
    const val = event.target.value;
    if (val.startsWith('batch:')) {
      setWorkspaceSelection('batch', val.slice('batch:'.length));
    } else {
      setWorkspaceSelection(val, null);
    }
  }

  return (
    <select
      className="form-select"
      style={{ minWidth: 210, maxWidth: 280 }}
      aria-label="Select workspace dataset"
      value={selectValue}
      onChange={handleChange}
    >
      <option value="latest">Latest Upload</option>
      {batches.map((b) => (
        <option key={b.id} value={`batch:${b.id}`}>
          {b.file_name || 'Batch'} ({b.total_records ?? 0} rows)
        </option>
      ))}
      <option value="all">All Uploaded Data</option>
      <option value="demo">Demo Dataset (IBM Telco)</option>
    </select>
  );
}

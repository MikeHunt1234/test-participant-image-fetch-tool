// Helper functions
export function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

export function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function getFolderNameFromFiles(files) {
    if (files.length > 0) {
        const path = files[0].webkitRelativePath || files[0].relativePath;
        if (path) {
            return path.split('/')[0];
        }
    }
    return `Folder ${Date.now()}`;
}

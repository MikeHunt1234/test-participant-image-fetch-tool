import { showNotification } from './notifications.js';
import { getFolderNameFromFiles } from '../utils/helpers.js';

export function initFolderUpload(elements, callbacks, state) {
    const { uploadArea, folderInput, modeRadios } = elements;

    if (modeRadios && modeRadios.length >= 1) {
        modeRadios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                state.currentMode = e.target.value;
                showNotification('Mode Changed', state.currentMode === 'image' ? 
                    'Image embedding mode' : 'Account ID embedding mode', 'info', 2000);
            });
        });
    }
    
    // Click handler
    if (uploadArea) {
        uploadArea.addEventListener('click', (e) => {
            e.stopPropagation();
            if (folderInput) folderInput.click();
        });
        uploadArea.style.cursor = 'pointer';
    }
    
    // File change handler
    if (folderInput) {
        folderInput.addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            if (files.length > 0) callbacks.onFolderUpload(files);
            folderInput.value = '';
        });
    }
    
    // Drag and drop handlers
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('drag-over');
    });
    
    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('drag-over');
    });
    
    uploadArea.addEventListener('drop', async (e) => {
        e.preventDefault();
        uploadArea.classList.remove('drag-over');
        
        const items = e.dataTransfer.items;
        const files = [];
        
        for (const item of items) {
            const entry = item.webkitGetAsEntry();
            if (entry) await traverseFileTree(entry, files);
        }
        
        if (files.length > 0) callbacks.onFolderUpload(files);
    });
}

async function traverseFileTree(entry, files, path = '') {
    if (entry.isFile) {
        return new Promise((resolve) => {
            entry.file((file) => {
                file.relativePath = path + file.name;
                files.push(file);
                resolve();
            });
        });
    } else if (entry.isDirectory) {
        const reader = entry.createReader();
        const entries = await new Promise((resolve) => {
            const allEntries = [];
            const readBatch = () => {
                reader.readEntries((batch) => {
                    if (batch.length === 0) resolve(allEntries);
                    else {
                        allEntries.push(...batch);
                        readBatch();
                    }
                });
            };
            readBatch();
        });
        
        for (const childEntry of entries) {
            await traverseFileTree(childEntry, files, path + entry.name + '/');
        }
    }
}

export async function uploadAndMerge(files, state, elements, callbacks) {
    if (!state.currentExcelBlob) {
        showNotification('Error', 'Please load a master Excel file first', 'error', 3000);
        return;
    }
    
    elements.loadingDiv.style.display = 'block';
    
    try {
        const folderFormData = new FormData();
        files.forEach(file => {
            const relativePath = file.relativePath || file.webkitRelativePath || file.name;
            folderFormData.append('files', file, relativePath);
        });
        
        const folderResponse = await fetch('/api/upload-folder', {
            method: 'POST',
            body: folderFormData
        });
        
        const folderData = await folderResponse.json();
        
        if (!folderResponse.ok) {
            throw new Error(folderData.error || 'Folder upload failed');
        }
        
        // Store folder info
        const folderName = getFolderNameFromFiles(files);
        const newFolder = {
            id: folderData.folderId,
            name: folderName,
            summary: folderData.summary
        };
        
        const mergeFormData = new FormData();
        mergeFormData.append('excelFile', state.currentExcelBlob);
        mergeFormData.append('folderId', folderData.folderId);
        mergeFormData.append('mode', state.currentMode);
        
        const mergeResponse = await fetch('/api/merge-excel', {
            method: 'POST',
            body: mergeFormData
        });
        
        if (!mergeResponse.ok) {
            const error = await mergeResponse.json();
            throw new Error(error.error || 'Merge failed');
        }
        
        const blob = await mergeResponse.blob();
        const newMatches = folderData.summary?.participantsWithImages || 0;
        
        callbacks.onMergeComplete(blob, newFolder, newMatches);
        
        showNotification(
            'Folder Uploaded', 
            `"${folderName}" added: ${newMatches} new images matched. Total: ${state.matchedCount + newMatches}/${state.totalParticipants}`,
            'success',
            4000
        );
        
    } catch (error) {
        console.error('Upload error:', error);
        showNotification('Upload Failed', error.message, 'error', 5000);
        callbacks.onUploadError(error);
    } finally {
        elements.loadingDiv.style.display = 'none';
    }
}

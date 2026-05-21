import { showNotification } from './notifications.js';
import { getFolderNameFromFiles } from '../utils/helpers.js';

export function initFolderUpload(elements, callbacks) {
    const { uploadArea, folderInput, loadingDiv } = elements;
    
    // Click handler
    if (uploadArea) {
        uploadArea.addEventListener('click', (e) => {
            e.stopPropagation();
            if (folderInput) folderInput.click();
        });
        uploadArea.style.cursor = 'pointer';
    }
    
    // File change handler (for folder selection via click)
    if (folderInput) {
        folderInput.addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            if (files.length > 0) {
                // Group files by folder
                const folders = groupFilesByFolder(files);
                callbacks.onMultipleFoldersUpload(folders);
            }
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
        const folderEntries = [];

        console.log('All dropped items:');
        for (let i = 0; i < items.length; i++) {
            const entry = items[i].webkitGetAsEntry();
            console.log(`  ${i}: ${entry?.name} (${entry?.isDirectory ? 'folder' : 'file'})`);
            if (entry && entry.isDirectory) {
                folderEntries.push(entry);
            }
        }
        
        console.log(`Found ${folderEntries.length} folder entries to process`);
        
        if (folderEntries.length === 0) {
            showNotification('No Folders', 'No valid folders found in drop', 'error', 3000);
            return;
        }
        
        // Show loading notification
        showNotification('Processing Folders', `Processing ${folderEntries.length} folders...`, 'info', 3000);
        
        // Process folders one by one, collecting files
        const folders = [];
        // Inside the loop, add try-catch
        for (let i = 0; i < folderEntries.length; i++) {
            const entry = folderEntries[i];
            console.log(`Processing folder ${i + 1}/${folderEntries.length}: ${entry.name}`);
            
            try {
                const folderFiles = await traverseFolder(entry);
                console.log(`  Success: ${entry.name} (${folderFiles.length} files)`);
                folders.push({
                    name: entry.name,
                    files: folderFiles
                });
            } catch (error) {
                console.error(`  Failed to process ${entry.name}:`, error);
                showNotification('Folder Error', `Failed to process ${entry.name}: ${error.message}`, 'error', 3000);
            }
        }
        
        console.log(`All ${folders.length} folders processed, sending to upload`);
        callbacks.onMultipleFoldersUpload(folders);
    });
}

/**
 * Group files by their root folder name
 */
function groupFilesByFolder(files) {
    const folderMap = new Map();
    
    files.forEach(file => {
        // Get the root folder name from webkitRelativePath
        const relativePath = file.webkitRelativePath || file.relativePath;
        if (!relativePath) return;
        
        const folderName = relativePath.split('/')[0];
        
        if (!folderMap.has(folderName)) {
            folderMap.set(folderName, []);
        }
        folderMap.get(folderName).push(file);
    });
    
    const folders = [];
    for (const [name, files] of folderMap) {
        folders.push({ name, files });
    }
    
    return folders;
}

/**
 * Traverse a single folder and collect all files
 */
async function traverseFolder(entry, path = '') {
    const files = [];
    const queue = [{ entry, path }];
    
    while (queue.length > 0) {
        const { entry: current, path: currentPath } = queue.shift();
        
        if (current.isFile) {
            const file = await new Promise((resolve) => {
                current.file(resolve);
            });
            file.relativePath = currentPath + file.name;
            files.push(file);
        } else if (current.isDirectory) {
            const reader = current.createReader();
            const entries = await readAllEntries(reader);
            for (const childEntry of entries) {
                queue.push({ 
                    entry: childEntry, 
                    path: currentPath + current.name + '/' 
                });
            }
        }
    }
    
    return files;
}

/**
 * Read all entries from a directory reader (handles batched reads)
 */
function readAllEntries(reader) {
    return new Promise((resolve, reject) => {
        const entries = [];
        
        const readBatch = () => {
            reader.readEntries((batch) => {
                if (batch.length === 0) {
                    resolve(entries);
                } else {
                    entries.push(...batch);
                    readBatch();
                }
            }, reject);
        };
        
        readBatch();
    });
}

/**
 * Process a single folder upload (internal function)
 */
async function processSingleFolder(folder, state, elements, callbacks) {
    const { name, files } = folder;
    
    console.log(`Processing folder: ${name}, files: ${files.length}`);
    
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
        throw new Error(folderData.error || `Folder "${name}" upload failed`);
    }
    
    // Merge into Excel
    const mergeFormData = new FormData();
    mergeFormData.append('excelFile', state.currentExcelBlob);
    mergeFormData.append('folderId', folderData.folderId);
    mergeFormData.append('mode', state.currentMode || 'image');
    
    const mergeResponse = await fetch('/api/merge-excel', {
        method: 'POST',
        body: mergeFormData
    });
    
    if (!mergeResponse.ok) {
        const error = await mergeResponse.json();
        throw new Error(error.error || `Merge failed for "${name}"`);
    }
    
    const blob = await mergeResponse.blob();
    
    // Return the matched SBDs from this folder (if backend returns them)
    // For now, just return the count
    return {
        folderData,
        blob,
        newMatches: folderData.summary?.participantsWithImages || 0,
        matchedSBDs: folderData.matchedSBDs || []  // We'll need to add this to backend
    };
}

/**
 * Upload multiple folders sequentially
 */
export async function uploadMultipleFolders(folders, state, elements, callbacks) {
    if (!state.currentExcelBlob) {
        showNotification('Error', 'Please load a master Excel file first', 'error', 3000);
        return;
    }
    
    elements.loadingDiv.style.display = 'block';
    const loadingText = document.querySelector('#loading p');
    
    let totalNewMatches = 0;
    const processedFolders = [];
    
    try {
        for (let i = 0; i < folders.length; i++) {
            const folder = folders[i];
            
            if (loadingText) {
                loadingText.textContent = `Processing folder ${i + 1}/${folders.length}: "${folder.name}"...`;
            }
            
            console.log(`Processing folder ${i + 1}/${folders.length}: ${folder.name}`);
            
            const result = await processSingleFolder(folder, state, elements, callbacks);
            
            // Update state with the latest Excel blob for next folder
            state.currentExcelBlob = result.blob;
            state.pendingExcelUpdate = result.blob;
            
            totalNewMatches += result.newMatches;
            processedFolders.push({
                id: result.folderData.folderId,
                name: folder.name,
                summary: result.folderData.summary
            });
            
            showNotification(
                'Folder Processed', 
                `"${folder.name}": Added ${result.newMatches} images. (${i + 1}/${folders.length})`,
                'success',
                3000
            );
        }
        
        // Update final state
        state.matchedCount += totalNewMatches;
        state.uploadedFolders.push(...processedFolders);
        
        // Update UI
        if (callbacks.onProgress) {
            callbacks.onProgress(state.matchedCount, state.totalParticipants);
        }
        if (callbacks.onFoldersUpdated) {
            callbacks.onFoldersUpdated(state.uploadedFolders);
        }
        
        showNotification(
            'All Folders Processed', 
            `Added ${totalNewMatches} total images. Total matched: ${state.matchedCount}/${state.totalParticipants}`,
            'success',
            5000
        );
        
    } catch (error) {
        console.error('Batch upload error:', error);
        showNotification('Upload Failed', error.message, 'error', 5000);
        throw error;
    } finally {
        elements.loadingDiv.style.display = 'none';
        if (loadingText) {
            loadingText.textContent = 'Processing...';
        }
    }
}
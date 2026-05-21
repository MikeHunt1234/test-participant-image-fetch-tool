import { initNotifications, showNotification } from './modules/notifications.js';
import { initUI, updateStatusBar, updateExportButton, displayFoldersList } from './modules/ui.js';
import { initExcelUpload, loadMasterExcel } from './modules/excelUpload.js';
import { uploadMultipleFolders, initFolderUpload } from './modules/folderUpload.js';

// DOM Elements
const elements = {
    folderInput: document.getElementById('folderInput'),
    uploadArea: document.getElementById('uploadArea'),
    excelInput: document.getElementById('excelInput'),
    excelUploadArea: document.getElementById('excelUploadArea'),
    loadingDiv: document.getElementById('loading'),
    exportBtn: document.getElementById('exportBtn'),
    foldersListDiv: document.getElementById('foldersList'),
    excelNameSpan: document.getElementById('excelName'),
    totalCountSpan: document.getElementById('totalCount'),
    matchedCountSpan: document.getElementById('matchedCount'),
    missingCountSpan: document.getElementById('missingCount'),
    progressFill: document.getElementById('progressFill'),
    progressPercent: document.getElementById('progressPercent'),
    modeRadios: document.querySelectorAll('input[name="mode"]'),
};

// State
const state = {
    currentExcelBlob: null,
    currentExcelName: null,
    matchedCount: 0,
    totalParticipants: 0,
    pendingExcelUpdate: null,
    uploadedFolders: [],
    matchedSBDs: new Set(),
    currentMode: 'account',
};

// Initialize modules
initNotifications('notificationContainer');
initUI({
    excelNameSpan: elements.excelNameSpan,
    totalCountSpan: elements.totalCountSpan,
    matchedCountSpan: elements.matchedCountSpan,
    missingCountSpan: elements.missingCountSpan,
    progressFill: elements.progressFill,
    progressPercent: elements.progressPercent
});

// Callback functions
const callbacks = {
    // Excel callbacks
    onExcelLoad: (file) => {
        loadMasterExcel(file, elements.loadingDiv, {
            onExcelLoaded: (file, data) => {
                state.currentExcelBlob = file;
                state.currentExcelName = file.name;
                state.totalParticipants = data.rowCount;
                state.matchedCount = 0;
                
                updateStatusBar(state);
                updateExportButton(state, elements.exportBtn);
            },
            onExcelError: (error) => {
                console.error('Excel load error:', error);
            }
        });
    },
    
    // Folder callbacks
    onFolderUpload: (files) => {
        uploadAndMerge(files, state, elements, {
            onMergeComplete: (blob, newFolder, matchedSBDs = []) => {
                state.pendingExcelUpdate = blob;
                state.currentExcelBlob = blob;
                state.uploadedFolders.push(newFolder);
                
                // Add only NEW unique matches
                let uniqueNewMatches = 0;
                matchedSBDs.forEach(sbd => {
                    if (!state.matchedSBDs.has(sbd)) {
                        state.matchedSBDs.add(sbd);
                        uniqueNewMatches++;
                    }
                });
                
                state.matchedCount = state.matchedSBDs.size;  // Use Set size, not accumulated count
                
                updateStatusBar(state);
                updateExportButton(state, elements.exportBtn);
                displayFoldersList(elements.foldersListDiv, state.uploadedFolders);
            }
        });
    },

    onMultipleFoldersUpload: async (folders) => {
        console.log(`Processing ${folders.length} folders`);
        
        // Show which folders are being processed
        const folderNames = folders.map(f => f.name).join(', ');
        showNotification('Processing Folders', `Processing ${folders.length} folders: ${folderNames}`, 'info', 3000);
        
        try {
            await uploadMultipleFolders(folders, state, elements, {
                onProgress: (matchedCount, totalParticipants) => {
                    updateStatusBar(state);
                    updateExportButton(state, elements.exportBtn);
                },
                onFoldersUpdated: (uploadedFolders) => {
                    displayFoldersList(elements.foldersListDiv, uploadedFolders);
                    updateExportButton(state, elements.exportBtn);
                }
            });
            
            updateStatusBar(state);
            updateExportButton(state, elements.exportBtn);
            
        } catch (error) {
            console.error('Batch upload failed:', error);
        }
    }
};

// Initialize upload handlers
initExcelUpload(elements, callbacks);
initFolderUpload(elements, callbacks, state);

// Export button handler
if (elements.exportBtn) {
    elements.exportBtn.addEventListener('click', () => {
        if (!state.pendingExcelUpdate) {
            showNotification('Error', 'No updated Excel file available', 'error', 3000);
            return;
        }
        
        const url = URL.createObjectURL(state.pendingExcelUpdate);
        const a = document.createElement('a');
        a.href = url;
        a.download = `updated_${state.currentExcelName || 'participants'}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        showNotification('Download Started', 'Your Excel file is being downloaded', 'success', 3000);
    });
}

// Initial status update
updateStatusBar(state);
updateExportButton(state, elements.exportBtn);
displayFoldersList(elements.foldersListDiv, state.uploadedFolders);

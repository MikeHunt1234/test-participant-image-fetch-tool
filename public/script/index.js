import { initNotifications, showNotification } from './modules/notifications.js';
import { initUI, updateStatusBar, updateExportButton, displayFoldersList } from './modules/ui.js';
import { initExcelUpload, loadMasterExcel } from './modules/excelUpload.js';
import { initFolderUpload, uploadAndMerge } from './modules/folderUpload.js';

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
    currentMode: 'image',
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
            onMergeComplete: (blob, newFolder, newMatches) => {
                state.pendingExcelUpdate = blob;
                state.currentExcelBlob = blob;
                state.uploadedFolders.push(newFolder);
                state.matchedCount += newMatches;
                
                updateStatusBar(state);
                updateExportButton(state, elements.exportBtn);
                displayFoldersList(elements.foldersListDiv, state.uploadedFolders);
            },
            onUploadError: (error) => {
                console.error('Upload error:', error);
            }
        });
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

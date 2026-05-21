import { escapeHtml } from '../utils/helpers.js';

// DOM Elements - will be set by main
let elements = {};

export function initUI(elementsObj) {
    elements = elementsObj;
}

export function updateStatusBar(state) {
    let displayMatchedCount = Math.min(state.matchedCount, state.totalParticipants);
    let percentage = state.totalParticipants > 0 
        ? Math.round((state.matchedCount / state.totalParticipants) * 100) 
        : 0;

    // Cap at 100%
    percentage = Math.min(percentage, 100);
    
    if (elements.excelNameSpan) {
        elements.excelNameSpan.textContent = state.currentExcelName || 'Not loaded';
    }
    if (elements.totalCountSpan) {
        elements.totalCountSpan.textContent = state.totalParticipants;
    }
    if (elements.matchedCountSpan) {
        elements.matchedCountSpan.textContent = displayMatchedCount;
    }
    if (elements.missingCountSpan) {
        elements.missingCountSpan.textContent = state.totalParticipants - displayMatchedCount;
    }
    if (elements.progressFill) {
        elements.progressFill.style.width = `${percentage}%`;
    }
    if (elements.progressPercent) {
        elements.progressPercent.textContent = `${percentage}%`;
    }
    
    if (percentage === 100 && state.totalParticipants > 0) {
        if (elements.progressFill) {
            elements.progressFill.style.background = 'linear-gradient(90deg, #4CAF50, #45a049)';
        }
    }
}

export function updateExportButton(state, exportBtn) {
    if (exportBtn) {
        exportBtn.disabled = !(state.pendingExcelUpdate && state.uploadedFolders.length > 0);
    }
}

export function displayFoldersList(foldersListDiv, uploadedFolders) {
    if (!foldersListDiv) return;
    
    if (uploadedFolders.length === 0) {
        foldersListDiv.innerHTML = '<p class="small-text" style="color:#999; text-align:center;">No folders uploaded yet</p>';
        return;
    }
    
    foldersListDiv.innerHTML = `
        <h4>Uploaded Folders (${uploadedFolders.length})</h4>
        ${uploadedFolders.map(folder => `
            <div class="folder-item">
                <div>
                    <div class="folder-name">📁 ${escapeHtml(folder.name)}</div>
                    <div class="folder-stats">
                        <span class="matched">✅ ${folder.summary.participantsWithImages} matched</span>
                        <span class="missing">❌ ${folder.summary.participantsWithoutImages} missing</span>
                    </div>
                </div>
            </div>
        `).join('')}
    `;
}
const folderInput = document.getElementById('folderInput');
const uploadArea = document.getElementById('uploadArea');
const loadingDiv = document.getElementById('loading');
const errorDiv = document.getElementById('error');
const resultsDiv = document.getElementById('results');

// Auto-upload when folder is selected
folderInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
        uploadFolder(files);
    }
});

// Also support drag and drop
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
        if (entry) {
            await traverseFileTree(entry, files);
        }
    }
    
    if (files.length > 0) {
        uploadFolder(files);
    }
});

// Make click on upload area trigger file selection
uploadArea.addEventListener('click', () => {
    folderInput.click();
});

// Recursively traverse folder structure for drag and drop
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
        return new Promise((resolve) => {
            reader.readEntries(async (entries) => {
                for (const childEntry of entries) {
                    await traverseFileTree(childEntry, files, path + entry.name + '/');
                }
                resolve();
            });
        });
    }
}

async function uploadFolder(files) {
    const formData = new FormData();
    files.forEach(file => {
        const relativePath = file.relativePath || file.webkitRelativePath || file.name;
        formData.append('files', file, relativePath);
    });
    
    // Show loading and disable upload area
    loadingDiv.style.display = 'block';
    errorDiv.style.display = 'none';
    resultsDiv.style.display = 'none';
    uploadArea.classList.add('processing');
    
    try {
        const response = await fetch('/api/upload-folder', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (!response.ok) throw new Error(data.error);
        
        displayResults(data);
        
    } catch (error) {
        errorDiv.textContent = error.message;
        errorDiv.style.display = 'block';
    } finally {
        loadingDiv.style.display = 'none';
        uploadArea.classList.remove('processing');
        // Reset file input so the same folder can be selected again
        folderInput.value = '';
    }
}

function displayResults(data) {
    resultsDiv.innerHTML = `
        <div class="summary">
            <h3>📊 Summary</h3>
            <div class="summary-stats">
                <div class="stat">
                    <div class="stat-label">Total Participants</div>
                    <div class="stat-value">${data.summary.totalParticipants}</div>
                </div>
                <div class="stat">
                    <div class="stat-label">✅ With Images</div>
                    <div class="stat-value stat-success">${data.summary.participantsWithImages}</div>
                </div>
                <div class="stat">
                    <div class="stat-label">❌ Missing Images</div>
                    <div class="stat-value stat-error">${data.summary.participantsWithoutImages}</div>
                </div>
            </div>
        </div>
        <h3>👥 Participants (${data.participants.length})</h3>
        <div class="participants-grid">
            ${data.participants.map(p => `
                <div class="participant-card ${p.hasImage ? 'has-image' : 'no-image'}">
                    ${p.hasImage ? 
                        `<img src="${p.imageData}" alt="${escapeHtml(p['Họ tên'])}">` :
                        `<div class="no-image-placeholder">📷</div>`
                    }
                    <div class="participant-info">
                        <p><strong>SBD:</strong> ${escapeHtml(p.SBD)}</p>
                        <p><strong>Name:</strong> ${escapeHtml(p['Họ tên'])}</p>
                        <p><strong>Account:</strong> ${escapeHtml(p['Tài khoản'])}</p>
                        <span class="status-badge ${p.hasImage ? 'status-success' : 'status-error'}">
                            ${p.hasImage ? '✓ Has image' : '✗ No image'}
                        </span>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    resultsDiv.style.display = 'block';
    
    // Scroll to results
    resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Helper function to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
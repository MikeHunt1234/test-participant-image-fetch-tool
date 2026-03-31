const folderInput = document.getElementById('folderInput');
const uploadArea = document.getElementById('uploadArea');
const loadingDiv = document.getElementById('loading');
const errorDiv = document.getElementById('error');
const resultsDiv = document.getElementById('results');

let totalFilesFound = 0;

// Auto-upload when folder is selected (click method)
folderInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 0) {
        uploadFolder(files);
    }
});

// Drag and drop handler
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
    
    totalFilesFound = 0; // Reset counter
    
    const items = e.dataTransfer.items;
    const files = [];
    
    // Show loading message early
    loadingDiv.style.display = 'block';
    const loadingText = document.querySelector('#loading p');
    if (loadingText) {
        loadingText.textContent = 'Scanning folder structure...';
    }
    
    // Process all dropped items
    for (let i = 0; i < items.length; i++) {
        const entry = items[i].webkitGetAsEntry();
        if (entry) {
            await traverseFileTree(entry, files);
        }
    }
    
    if (files.length > 0) {
        await uploadFolder(files);
    } else {
        loadingDiv.style.display = 'none';
        errorDiv.textContent = 'No files found in the dropped folder';
        errorDiv.style.display = 'block';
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
                file.webkitRelativePath = path + file.name;
                files.push(file);
                totalFilesFound++;
                
                // Update progress every 50 files
                if (totalFilesFound % 50 === 0) {
                    const loadingText = document.querySelector('#loading p');
                    if (loadingText) {
                        loadingText.textContent = `Processing folder... Found ${totalFilesFound} files so far`;
                    }
                }
                
                resolve();
            });
        });
    } else if (entry.isDirectory) {
        const reader = entry.createReader();
        
        // Read all entries - need to handle batches
        const readAllEntries = () => {
            return new Promise((resolve, reject) => {
                const entries = [];
                
                const readBatch = () => {
                    reader.readEntries(async (batch) => {
                        if (batch.length === 0) {
                            // No more entries, resolve with all entries collected
                            resolve(entries);
                        } else {
                            // Add this batch to our collection
                            entries.push(...batch);
                            // Read the next batch
                            readBatch();
                        }
                    }, reject);
                };
                
                readBatch();
            });
        };
        
        const entries = await readAllEntries();
        
        for (const childEntry of entries) {
            await traverseFileTree(childEntry, files, path + entry.name + '/');
        }
    }
}

async function uploadFolder(files) {
    const formData = new FormData();
    
    files.forEach(file => {
        // Use the same logic for both upload methods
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
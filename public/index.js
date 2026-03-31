const folderInput = document.getElementById('folderInput');
const uploadBtn = document.getElementById('uploadBtn');
const loadingDiv = document.getElementById('loading');
const errorDiv = document.getElementById('error');
const resultsDiv = document.getElementById('results');

uploadBtn.addEventListener('click', () => {
    const files = Array.from(folderInput.files);
    if (files.length === 0) {
        alert('Please select a folder first');
        return;
    }
    uploadFolder(files);
});

async function uploadFolder(files) {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    
    loadingDiv.style.display = 'block';
    errorDiv.style.display = 'none';
    resultsDiv.style.display = 'none';
    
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
}

// Helper function to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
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
            <h3>Summary</h3>
            <p>Total: ${data.summary.totalParticipants}</p>
            <p>✅ With images: ${data.summary.participantsWithImages}</p>
            <p>❌ Missing: ${data.summary.participantsWithoutImages}</p>
        </div>
        <h3>Participants</h3>
        ${data.participants.map(p => `
            <div class="participant-card">
                ${p.hasImage ? 
                    `<img src="${p.imageData}" alt="${p['Họ tên']}">` :
                    `<div style="width:100px;height:100px;background:#f0f0f0;display:flex;align-items:center;justify-content:center">📷</div>`
                }
                <div>
                    <p><strong>SBD:</strong> ${p.SBD}</p>
                    <p><strong>Name:</strong> ${p['Họ tên']}</p>
                    <p><strong>Account:</strong> ${p['Tài khoản']}</p>
                    <p>${p.hasImage ? '✅ Has image' : '❌ No image'}</p>
                </div>
            </div>
        `).join('')}
    `;
    resultsDiv.style.display = 'block';
}
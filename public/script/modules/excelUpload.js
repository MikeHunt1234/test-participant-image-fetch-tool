import { showNotification } from './notifications.js';

export function initExcelUpload(elements, callbacks) {
    const { excelUploadArea, excelInput, loadingDiv } = elements;
    
    // Click handler
    if (excelUploadArea) {
        excelUploadArea.addEventListener('click', (e) => {
            e.stopPropagation();
            if (excelInput) excelInput.click();
        });
        excelUploadArea.style.cursor = 'pointer';
    }
    
    // File change handler
    if (excelInput) {
        excelInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) callbacks.onExcelLoad(file);
            excelInput.value = '';
        });
    }
    
    // Drag and drop handlers
    excelUploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        excelUploadArea.classList.add('drag-over');
    });
    
    excelUploadArea.addEventListener('dragleave', () => {
        excelUploadArea.classList.remove('drag-over');
    });
    
    excelUploadArea.addEventListener('drop', async (e) => {
        e.preventDefault();
        excelUploadArea.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
            callbacks.onExcelLoad(file);
        } else if (file) {
            showNotification('Invalid File', 'Please drop an Excel file (.xlsx or .xls)', 'error', 3000);
        }
    });
}

export async function loadMasterExcel(file, loadingDiv, callbacks) {
    loadingDiv.style.display = 'block';
    
    try {
        const formData = new FormData();
        formData.append('excelFile', file);
        
        const response = await fetch('/api/read-excel', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        
        callbacks.onExcelLoaded(file, data);
        
        showNotification('Excel Loaded', `Loaded "${file.name}" with ${data.rowCount} participants`, 'success', 3000);
        
    } catch (error) {
        console.error('Load Excel error:', error);
        showNotification('Error', 'Error loading Excel: ' + error.message, 'error', 5000);
        callbacks.onExcelError(error);
    } finally {
        loadingDiv.style.display = 'none';
    }
}

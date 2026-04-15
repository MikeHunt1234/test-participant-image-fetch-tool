const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

// ============ HELPER FUNCTIONS ============

/**
 * Load and parse Excel file, return workbook and worksheet
 */
async function loadExcelFile(filePath) {
    console.log('Loading Excel file with ExcelJS...');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    
    const worksheet = workbook.getWorksheet(1);
    if (!worksheet) {
        throw new Error('No worksheet found in Excel file');
    }
    
    // Get all rows as array for easier processing
    const rows = [];
    worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
        const rowValues = [];
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            let value = cell.value;
            // Handle different cell types
            if (value && typeof value === 'object') {
                if (value.richText) {
                    value = value.richText.map(rt => rt.text).join('');
                } else if (value.text) {
                    value = value.text;
                } else if (value.result) {
                    value = value.result;
                }
            }
            rowValues.push(value || '');
        });
        rows.push(rowValues);
    });
    
    console.log(`Loaded: ${rows.length} rows, ${rows[0]?.length || 0} columns`);
    
    return { workbook, worksheet, rows };
}

/**
 * Find the SBD column index and data start row
 */
function findSBDColumn(rows) {
    for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const row = rows[i];
        if (!row) continue;
        
        for (let j = 0; j < row.length; j++) {
            const cell = row[j];
            if (cell && String(cell).toUpperCase().trim() === 'SBD') {
                console.log(`Found SBD at column ${j}, data starts at row ${i + 1}`);
                return { sbdColumnIndex: j, dataStartRow: i + 1 };
            }
        }
    }
    
    console.log('SBD not found, using defaults');
    return { sbdColumnIndex: 1, dataStartRow: 1 };
}

/**
 * Load folder metadata from server storage
 */
function loadFolderMetadata(folderId) {
    const folderPath = path.join(__dirname, '../../uploads', folderId);
    const metadataPath = path.join(folderPath, 'metadata.json');
    
    if (!fs.existsSync(metadataPath)) {
        throw new Error('Folder metadata not found');
    }
    
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
    return { metadata, folderPath };
}

/**
 * Create SBD → Account ID mapping from HTML data
 */
function createSBDToAccountMap(participants) {
    const map = new Map();
    participants.forEach(participant => {
        const sbd = participant.SBD;
        const accountId = participant['Tài khoản'];
        if (sbd && accountId) {
            map.set(String(sbd).trim(), String(accountId).trim());
        }
    });
    console.log(`Created ${map.size} SBD → Account ID mappings`);
    return map;
}

/**
 * Load images from folder and create Account ID → Image Buffer mapping
 */
function loadImageBuffers(folderPath) {
    const imageBuffers = new Map();
    const imagesPath = path.join(folderPath, 'images');
    
    if (!fs.existsSync(imagesPath)) {
        console.log('No images folder found');
        return imageBuffers;
    }
    
    const imageFiles = fs.readdirSync(imagesPath);
    console.log(`Found ${imageFiles.length} images`);
    
    for (const imageFile of imageFiles) {
        const accountId = path.parse(imageFile).name;
        const imagePath = path.join(imagesPath, imageFile);
        const imageBuffer = fs.readFileSync(imagePath);
        const extension = path.extname(imageFile).substring(1);
        imageBuffers.set(String(accountId).trim(), { buffer: imageBuffer, extension });
    }
    
    return imageBuffers;
}

/**
 * Add image to a specific cell in the worksheet
 */
async function addImageToCell(worksheet, workbook, imageBuffer, extension, rowNumber, columnNumber) {
    try {
        // Add image to workbook
        const imageId = workbook.addImage({
            buffer: imageBuffer,
            extension: extension
        });
        
        // Calculate row height and column width based on image
        // Get image dimensions using sharp (optional, for better sizing)
        let imageHeight = 100; // default height in pixels
        let imageWidth = 120;  // default width in pixels
        
        // Add image to worksheet
        worksheet.addImage(imageId, {
            tl: { col: columnNumber - 1, row: rowNumber - 1, colOff: 5, rowOff: 5 },
            ext: { width: imageWidth, height: imageHeight },
            editAs: 'oneCell'
        });
        
        return true;
    } catch (error) {
        console.error('Error adding image:', error.message);
        return false;
    }
}

/**
 * Process a single row and add data to the output column
 */
async function processRow(worksheet, workbook, rowNumber, sbdValue, sbdToAccountMap, imageBuffers, mode, outputColumnNumber) {
    if (!sbdValue) return false;
    
    const excelSBD = String(sbdValue).trim();
    const accountId = sbdToAccountMap.get(excelSBD);
    
    if (!accountId) return false;
    
    const row = worksheet.getRow(rowNumber);
    
    if (mode === 'image') {
        const imageData = imageBuffers.get(accountId);
        if (imageData) {
            // Add image to the cell
            const success = await addImageToCell(
                worksheet, workbook, 
                imageData.buffer, imageData.extension,
                rowNumber, outputColumnNumber
            );
            
            if (success) {
                // Clear any text in the cell
                const cell = row.getCell(outputColumnNumber);
                cell.value = '';
                return true;
            }
        }
    } else {
        // mode === 'account' - just set the cell value
        const cell = row.getCell(outputColumnNumber);
        cell.value = accountId;
        return true;
    }
    
    return false;
}

/**
 * Process all rows and add data where matches are found
 */
async function processAllRows(worksheet, workbook, rows, dataStartRow, sbdColumnNumber, sbdToAccountMap, imageBuffers, mode, outputColumnNumber) {
    let matchCount = 0;
    
    for (let i = dataStartRow; i <= worksheet.rowCount; i++) {
        const row = worksheet.getRow(i);
        const sbdCell = row.getCell(sbdColumnNumber);
        const sbdValue = sbdCell.value ? String(sbdCell.value).trim() : null;
        
        const success = await processRow(
            worksheet, workbook, i, sbdValue,
            sbdToAccountMap, imageBuffers, mode, outputColumnNumber
        );
        
        if (success) {
            matchCount++;
            // Set row height to accommodate image
            if (mode === 'image') {
                row.height = 100;
            }
        }
    }
    
    return matchCount;
}

/**
 * Save workbook and send response
 */
async function saveAndSendWorkbook(workbook, originalExcelPath, mode, res) {
    const tempFilePath = path.join(__dirname, '../../uploads', `merged_${Date.now()}.xlsx`);
    await workbook.xlsx.writeFile(tempFilePath);
    
    // Clean up original uploaded file
    fs.unlink(originalExcelPath, () => {});
    
    // Send file
    const filename = mode === 'image' ? 'updated_with_images.xlsx' : 'updated_with_account_ids.xlsx';
    res.download(tempFilePath, filename, (err) => {
        if (err) console.error('Error sending file:', err);
        setTimeout(() => {
            if (fs.existsSync(tempFilePath)) fs.unlink(tempFilePath, () => {});
        }, 5000);
    });
}

// ============ MAIN MERGE FUNCTION ============

async function mergeExcel(req, res) {
    try {
        // 1. Validate request
        if (!req.files || !req.files['excelFile']) {
            return res.status(400).json({ error: 'No Excel file provided' });
        }
        
        if (!req.body.folderId) {
            return res.status(400).json({ error: 'No folder ID provided' });
        }
        
        const mode = req.body.mode || 'image';
        const outputColumnNumber = 4; // Column D (1-indexed for ExcelJS)
        console.log(`Merge mode: ${mode}, output column: ${outputColumnNumber}`);
        
        // 2. Load Excel file
        const excelPath = req.files['excelFile'][0].path;
        const { workbook, worksheet, rows } = await loadExcelFile(excelPath);
        
        // 3. Find SBD column (convert 0-index to 1-index for ExcelJS)
        const { sbdColumnIndex, dataStartRow } = findSBDColumn(rows);
        const sbdColumnNumber = sbdColumnIndex + 1; // Convert to 1-indexed
        
        // 4. Load folder data
        const folderId = req.body.folderId;
        const { metadata, folderPath } = loadFolderMetadata(folderId);
        
        // 5. Create SBD → Account ID mapping
        const sbdToAccountMap = createSBDToAccountMap(metadata.participants);
        
        // 6. Load images (only needed for image mode)
        const imageBuffers = mode === 'image' ? loadImageBuffers(folderPath) : new Map();
        
        // 7. Process all rows
        const matchCount = await processAllRows(
            worksheet, workbook, rows, dataStartRow, sbdColumnNumber,
            sbdToAccountMap, imageBuffers, mode, outputColumnNumber
        );
        
        console.log(`Added ${matchCount} ${mode === 'image' ? 'images' : 'account IDs'} to Excel`);
        
        // 8. Save and send response
        await saveAndSendWorkbook(workbook, excelPath, mode, res);
        
    } catch (error) {
        console.error('Error merging Excel:', error);
        res.status(500).json({ error: 'Error merging Excel: ' + error.message });
    }
}

// ============ READ EXCEL FUNCTION ============

async function readExcel(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No Excel file uploaded' });
        }
        
        const { rows } = await loadExcelFile(req.file.path);
        const { sbdColumnIndex, dataStartRow } = findSBDColumn(rows);
        
        // Extract header rows and data rows
        const headerRows = rows.slice(0, dataStartRow);
        const dataRows = rows.slice(dataStartRow).filter(row => row && row.length > 0 && row[sbdColumnIndex]);
        
        const data = dataRows.map(row => ({
            STT: row[0] || '',
            SBD: row[sbdColumnIndex] ? String(row[sbdColumnIndex]).trim() : '',
            'Họ tên': row[sbdColumnIndex + 1] || '',
            'Hình ảnh': '',
            fullRow: row
        }));
        
        console.log(`Found ${data.length} participants in Excel`);
        
        res.json({
            success: true,
            data: data,
            rowCount: data.length,
            columns: ['STT', 'SBD', 'Họ tên', 'Hình ảnh'],
            headerRows: headerRows
        });
        
        fs.unlink(req.file.path, () => {});
        
    } catch (error) {
        console.error('Error reading Excel:', error);
        res.status(500).json({ error: 'Error reading Excel file: ' + error.message });
    }
}

module.exports = {
    mergeExcel,
    readExcel
};